# Tycoo AI Restaurant OS — Functional & Technical Specification

## 1. Product Overview
Tycoo AI Restaurant OS is a multi-tenant, software-only QR dine-in platform hosted on **one web domain**, **one application deployment**, and **one PostgreSQL database**.
- **Platform owner (Tycoo)** onboards and manages restaurants (tenants), maintains the South Indian dish library, controls QR lifecycle, and operates the all-in-one Tycoo control centre.
- **Restaurants** operate independently with isolated data, staff logins, menus, tables, orders, kitchen queues, waiter calls, and GST-compliant bills.
- **Customers** scan a table QR code in their mobile browser (no app install, no account/signup), browse Tamil/English menus, place orders, call waiters, and request their bill.
- **Software-only**: No thermal printers, POS hardware drivers, or physical integrations.

---

## 2. Roles & Capabilities Matrix

| Role | Scope | Key Capabilities | Restrictions |
| :--- | :--- | :--- | :--- |
| **Tycoo Owner** (`TYCOO_OWNER`) | Platform-wide | Full control: create/suspend restaurants, manage Tycoo Support accounts, edit any setting/permission, dish library, QR codes, plan/features, view-as-restaurant, export data, read all audit logs. | All view-as actions and setting edits are audit-logged. |
| **Tycoo Support** (`TYCOO_SUPPORT`) | Platform-wide | Create restaurants & initial admin, enter table count, edit restaurant legal name/logo/GSTIN/tax/bill/ordering/plan/features, dish library, regenerate/revoke QR codes, view-as-restaurant, read audit logs. | Cannot delete platform owner or alter platform-owner-only locks (defined in `SETTINGS.md`). |
| **Restaurant Admin** (`RESTAURANT_ADMIN`) | Single Tenant | By default: manage staff (`KITCHEN`, `CASHIER`, `WAITER`), dishes, prices, photos, meal timings, sold-out status; regenerate daily counter code; view tables/orders/bills/reports; read own audit logs. Customizable per restaurant by Tycoo via permission setting. | Cannot edit legal name, logo, GSTIN, tax/bill settings, ordering rules, QR codes, or plan/features (unless explicitly granted by Tycoo); cannot access other tenants. |
| **Kitchen** (`KITCHEN`) | Single Tenant | View live KOT/order queue, advance order/item statuses (`PENDING` -> `PREPARING` -> `READY`), mark dishes sold out / back in stock. | No billing, staff, or settings access. |
| **Cashier** (`CASHIER`) | Single Tenant | View open visits/groups/bills, generate/finalize GST bills, record payment (`CASH`, `UPI`, `CARD`, `OTHER`), close group bills, mark dishes sold out, view & regenerate daily counter code. | Cannot regenerate QRs or manage staff. |
| **Waiter** (`WAITER`) | Single Tenant | View table statuses, view/acknowledge/resolve customer waiter calls and bill requests, mark orders `SERVED`, view daily counter code. | Cannot close bills/record payments (unless permitted by setting) or edit menus. |
| **Customer** (`CUSTOMER`) | Single Table/Group (Anonymous) | Scan QR, start/join group, browse active meal menu (TA/EN), manage private cart, place orders (with location/counter code), view group orders, call waiter, request bill. | No account; session terminates immediately when group bill closes. |

---

## 3. Module Specifications

### 3.1 `auth`
- **Staff & Tycoo Authentication**: Email/username + password (Argon2id/bcrypt) with HTTP-only, `Secure`, `SameSite=Lax` signed session cookies.
- **Tenant Binding**: Staff sessions bind to `(user_id, restaurant_id, role)`. Tycoo sessions bind to `(user_id, role)` with `restaurant_id = NULL`.
- **View-As-Restaurant**: Tycoo Owner/Support can start an audit-logged impersonation session scoped to a target `restaurant_id`, clearly badged in the UI, with a one-click exit.
- **Customer Guest Session**: Anonymous opaque signed token stored in an HTTP-only cookie (`tycoo_guest`) mapped to `(restaurant_id, table_id, visit_id, dining_group_id, guest_session_id)`.
- **Rate Limiting**: Brute-force protection on staff login, 4-digit group join code attempts, and daily counter code attempts.

### 3.2 `tenants`
- Restaurants are created by Tycoo with: name (EN/TA), slug, address, GSTIN, geo-coordinates (lat/lng), initial table count, and initial `RESTAURANT_ADMIN` credentials.
- **Lifecycle**: `ACTIVE`, `SUSPENDED`. Suspended restaurants block customer QR scans/orders and staff logins (showing a maintenance/unavailable notice), while preserving data for Tycoo inspection/export.
- **Strict Isolation**: Every restaurant-owned table has `restaurant_id`, composite FKs `(restaurant_id, id)`, and PostgreSQL RLS (`ENABLE` + `FORCE`) written in raw SQL migrations, with a non-superuser DB role (`tycoo_app`). Every request executes inside a transaction via the mandatory `withTenantContext()` wrapper; a lint rule/test fails if any module touches restaurant-owned tables outside it. Tests run through a pooled connection.

### 3.3 `settings`
- Two-tier configuration: **Platform Defaults** (`platform_settings`) + **Per-Restaurant Overrides** (`restaurant_settings`).
- Effective value = restaurant override if present, else platform default.
- Typed & schema-validated on write (boolean, integer, string, json/enum, coordinates).
- Every write creates an immutable `AuditLog` entry with `old_value`, `new_value`, `actor_id`, `actor_role`, and `timestamp`.
- Tax and price changes apply **only to new orders**; existing orders/bills retain their snapshots.

### 3.4 `tables`
- Table entities belong to a restaurant (`table_number`, `label`, `capacity`, `is_active`).
- Initial tables (`1..N`) are auto-created when Tycoo enters the table count.
- Tables can be added or deactivated by Tycoo (and optionally by Restaurant Admin if enabled by setting), but QR generation/revocation remains Tycoo-only.
- Table occupancy state (`FREE` vs `OCCUPIED`) is derived from whether an `OPEN` `Visit` exists for that table.

### 3.5 `qr`
- Each active table has at most one active `QrCode` record containing an opaque, unguessable `token` (e.g., 128-bit random URL-safe token).
- QR URL format: `https://<domain>/t/<token>` (no guessable table/restaurant IDs in the URL).
- Rendered QR card displays the QR matrix with the **table number in the centre** and customizable restaurant branding/card design from `settings`.
- **Tycoo-only control**: Only `TYCOO_OWNER` / `TYCOO_SUPPORT` can generate, regenerate (revokes previous token immediately), or revoke QR codes. Revoked/old QR tokens return an explicit "QR code expired/invalid" screen.

### 3.6 `menu`
- **Platform Dish Library (`library_dishes`)**: Maintained by Tycoo (~100–150 South Indian dishes) with English name, Tamil name, description (EN/TA), category, dietary mark (`VEG`, `NON_VEG`, `EGG`), default meal tags, and sample photo filenames.
- **Photo Storage**: Dish photos are stored in object storage behind a storage interface (local disk in development), never committed into the repository. The repo keeps only a seed manifest listing dishes and photo file names.
- **Restaurant Menu (`menu_categories`, `menu_items`)**: Restaurants pick dishes from the library (linked via `library_dish_id` or cloned) and/or create custom dishes, edit prices (integer paise, tax-exclusive by default with `"GST extra"` shown on customer screens, or tax-inclusive per setting), names (EN/TA), photos, descriptions, and meal tags (`BREAKFAST`, `LUNCH`, `DINNER`, `ALL_DAY`).
- **Meal Timings**: Configured per restaurant in `settings` (e.g., Breakfast 07:00–11:00, Lunch 11:30–15:30, Dinner 18:30–23:00). Dishes outside the active meal window are hidden or marked unavailable per setting.
- **Sold-Out Toggle**: `KITCHEN`, `CASHIER`, `RESTAURANT_ADMIN`, or Tycoo can toggle `is_sold_out` on any `menu_item`. Broadcasts immediately via SSE to all active customer menus and staff screens.

### 3.7 `visits` (Visits, Dining Groups & Scan Flow)
- **One Open Visit per Table**: Enforced in PostgreSQL via partial unique index on `visits(restaurant_id, table_id) WHERE status = 'OPEN'`.
- **Scan Flow**:
  1. Customer scans `/t/<token>`. Server validates token and restaurant `ACTIVE` status.
  2. **Recognized Phone**: If the browser has a valid `tycoo_guest` cookie for an `OPEN` `DiningGroup` in the current `OPEN` `Visit` on this table, redirect/resume directly into that group.
  3. **Empty Table** (no `OPEN` visit): Atomically create `Visit (OPEN)` -> `DiningGroup (OPEN, Group #1, 4-digit join_code)` -> `GuestSession` -> set cookie.
  4. **Occupied Table** (`OPEN` visit exists): Prompt customer:
     - **"Join people at this table"**: Customer enters the 4-digit `join_code` displayed on an existing group member's phone. Rate-limited (e.g., max 5 attempts per 10 minutes per IP/device). On match, create `GuestSession` in that `DiningGroup`.
     - **"I am a new customer"**: Creates a new `DiningGroup` (e.g., Group #2, new 4-digit `join_code`, separate `Bill`) under the same `Visit` and a `GuestSession` in it.
- **Private Cart**: Each `GuestSession` has its own private `Cart` (`cart_items`) before submission.
- **Closing**: When a `DiningGroup`'s `Bill` is closed, that `DiningGroup` transitions to `CLOSED` and all its `GuestSession`s are immediately invalidated. When **all** `DiningGroup`s in a `Visit` are `CLOSED`, the `Visit` transitions to `CLOSED` and the table becomes free.

### 3.8 `orders`
- **Fake-Order Protection**:
  - Presence verification is checked **only when placing an order**, never at QR scan:
    - **Primary**: Browser Geolocation (`lat`, `lng`) within `geofence_radius_meters` (default **200 m**) of the restaurant's coordinates.
    - **Fallback** (if location denied/unavailable/inaccurate): Enter today's rotating **Daily Counter Code** with a clear, friendly fallback screen. The counter code rotates automatically at the restaurant's day rollover time (setting, default **04:00 AM** local time) and can be regenerated any time by `CASHIER`, `RESTAURANT_ADMIN`, or Tycoo (audit-logged; old code stops working immediately).
  - Verified presence is cached on the `GuestSession` for the session's lifetime (or configurable window).
- **Idempotency**: Every order submission requires a client-generated `idempotency_key` (UUID). Duplicate requests with the same key return the existing `Order` without creating duplicates.
- **Server-Side Validation**:
  - Verify `GuestSession` and `DiningGroup` are `OPEN` (reject stale/closed sessions with `401/409` requiring rescan).
  - Verify every `menu_item_id` belongs to the `restaurant_id`, is `is_active = true`, `is_sold_out = false`, and matches current meal timing (unless overridden).
  - Compute line totals, tax rate (from current restaurant GST setting), and tax amount in **integer paise**, and snapshot `dish_name_en`, `dish_name_ta`, `unit_price_paise`, `tax_rate_bps`, `tax_amount_paise` onto `OrderItem`.
- **Confirmation**: Customer UI transitions to "Order Confirmed" **only** after HTTP `201`/`200` from the server.

### 3.9 `kitchen`
- Real-time Kitchen Display System (KDS) receiving `order.created` and `order.updated` via SSE (with polling fallback).
- Displays orders grouped by ticket/table/group, elapsed time, item quantities, notes, and dietary marks (`VEG`/`EGG`/`NON_VEG`).
- Minimal motion/animations for legibility and zero distraction.
- Kitchen staff can advance order status (`PLACED` -> `PREPARING` -> `READY`) and toggle `menu_item.is_sold_out`.

### 3.10 `waiter`
- Waiter screen shows:
  - Table grid (`FREE` / `OCCUPIED`, number of active groups).
  - Active **Waiter Calls** (`CALL_WAITER`, `REQUEST_BILL`, `WATER`, etc. — configurable labels) triggered by customers, with acknowledge (`ACKNOWLEDGED`) and resolve (`RESOLVED`) actions.
  - `READY` orders from kitchen to mark `SERVED`.
  - Today's Daily Counter Code for helping customers without GPS.

### 3.11 `billing`
- **One Bill per DiningGroup**: Created automatically on first order or on bill request, updated as orders are placed.
- **Tax Calculation**:
  - Menu prices are **tax-exclusive by default** (per-restaurant setting; tax-inclusive allowed).
  - Default GST: **5% GST without input tax credit** (`500` bps, split 2.5% CGST + 2.5% SGST on invoice).
  - Configurable per restaurant (e.g., **18% GST** = `1800` bps for specified premises).
  - **Service Charge**: **OFF by default (`0` bps)** and never added automatically.
  - **Rounding**: Final bill total rounds to the nearest rupee (`100` paise) by default (configurable), shown as a separate `round_off_paise` line on the bill. Order/item snapshots store exact paise values.
  - **GST Invoice Fields**: Restaurant legal name, address, GSTIN, invoice number (sequential per restaurant/FY), invoice date/time, HSN/SAC (if configured), itemised subtotal, CGST, SGST, round-off, grand total in integer paise.
- **Bill Lifecycle**: `OPEN` -> `BILL_REQUESTED` -> `PAID_CLOSED` (or `VOID` by Admin/Tycoo with audit log).
- Closing a bill requires `idempotency_key`, records payment method (`CASH`, `UPI`, `CARD`, `SPLIT`), marks `DiningGroup` as `CLOSED`, invalidates all `GuestSession`s in that group, and closes the `Visit` if no other `OPEN` groups remain on the table.

### 3.12 `audit`
- Immutable append-only `audit_logs` table.
- Records: `restaurant_id` (nullable for platform-level events), `actor_user_id`, `actor_role`, `action`, `entity_type`, `entity_id`, `old_value` (JSONB), `new_value` (JSONB), `ip_address`, `created_at`.
- Mandatory logging for: all `settings` changes, restaurant create/suspend/activate, QR generate/regenerate/revoke, "view as restaurant" start/end, bill voiding, and staff role changes.

### 3.13 `reports`
- **Restaurant Admin Reports**: Daily/date-range sales summary (gross, GST collected, net, by payment method), top-selling dishes, sold-out frequency, average table turnaround time, and CSV export.
- **Tycoo Platform Reports**: Cross-tenant summary (active restaurants, total orders, GMV, system health) and per-restaurant data export (JSON/CSV) from the Tycoo control centre.

---

## 4. Non-Functional Requirements
- **Live Updates**: Server-Sent Events (`/api/events/stream`) scoped by role/tenant/group, with automatic exponential-backoff reconnect and polling fallback (`/api/events/poll`) for restrictive mobile networks.
- **Performance**: Mobile-first customer menu, < 100 KB initial JS target where practical, optimized food images (WebP/responsive), skeleton loading, 150–300 ms UI transitions.
- **Localization**: Full Tamil (`ta`) and English (`en`) support for all customer-facing labels, dish names, and configurable screen strings.
- **Security**: Strict TypeScript, parameterized Prisma queries + RLS, CSRF protection, rate limiting, no secrets in repo.
