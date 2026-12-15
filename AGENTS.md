# AGENTS.md — Tycoo AI Restaurant OS

Project rules for **Tycoo AI Restaurant OS** (multi-restaurant QR dine-in platform). Read and follow every rule before writing code or tests.

## 1. Architecture & Stack
- Build one modular Next.js (App Router) + React + TypeScript (`strict: true`) monolith on one domain, one hosting, and one PostgreSQL database via Prisma and Tailwind CSS.
- Organize server and domain code into explicit modules: `auth`, `tenants`, `settings`, `tables`, `qr`, `menu`, `visits`, `orders`, `kitchen`, `waiter`, `billing`, `audit`, `reports`.
- Keep dependencies minimal; always commit a lockfile (`package-lock.json` or `pnpm-lock.yaml`).
- Never store secrets, API keys, or credentials in code or git; load via environment variables only.
- Tycoo supplies software only: do not integrate or require physical printers, POS hardware, or native mobile apps.

## 2. Tenant Isolation (Mandatory)
- Include `restaurant_id` on every restaurant-owned table.
- Enforce composite foreign keys (`(restaurant_id, id)`) so rows from two different restaurants can never link.
- Enable and **FORCE** PostgreSQL Row-Level Security (`ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`) on every restaurant-owned table.
- Connect the application with a **non-superuser** database role (no `BYPASSRLS`).
- Set the tenant context (`SELECT set_config('app.current_restaurant_id', ..., true)`) inside every database transaction via a mandatory `withTenantContext()` wrapper. Write `FORCE ROW LEVEL SECURITY`, composite foreign keys, and partial unique indexes in raw SQL migrations (Prisma cannot manage them). Enforce via lint rule or test that no module queries restaurant-owned tables outside `withTenantContext()`, and run tests through a pooled connection.

## 3. Tables, Visits, Groups & Scan Flow
- Enforce **at most one open visit per table** using a database partial unique index (`WHERE status = 'OPEN'`).
- Model hierarchy strictly: `Table` -> `Visit` (1 open per table) -> `DiningGroup` (1+ per visit) -> `GuestSession` -> private `Cart` per guest.
- Attach `Order` rows to a `DiningGroup` (submitted from a guest's private cart) and issue **one `Bill` per `DiningGroup`**.
- Mark a `Table` free only when **every** `DiningGroup` in its open `Visit` is closed (which closes the `Visit`).
- On QR scan:
  - Return a recognized phone (valid guest session cookie/token for an open group on that table) directly to its own group.
  - On an empty table (no open visit), start a new `Visit` and first `DiningGroup` automatically.
  - On an occupied table, prompt: **"Join people at this table"** (requires the 4-digit join code shown on an existing group member's phone, rate-limited to limited tries) or **"I am a new customer"** (creates a separate `DiningGroup` and separate `Bill` under the same `Visit`).

## 4. Fake-Order Protection & Session Lifecycle
- Treat the QR code solely as an entry link (opaque token mapped to restaurant + table); never trust QR possession alone as proof of presence.
- Require location verification near the restaurant (geofence check against restaurant coordinates + configurable radius, default **200 m**) OR today's rotating daily counter code (when browser geolocation is unavailable/denied) **only when placing an order** — never at QR scan. Fallback to counter code must be clear and friendly.
- Rotate the daily counter code automatically at the restaurant's day rollover time (setting, default **4:00 AM** local time). Allow `CASHIER` or `RESTAURANT_ADMIN` (and Tycoo) to regenerate it any time; log each regeneration and invalidate the old code immediately.
- Terminate the guest's ordering session immediately when their `DiningGroup`'s `Bill` closes; reject any order/cart mutation from stale pages and require a fresh QR rescan.

## 5. Orders, Idempotency & Money
- Require client-generated `idempotency_key` on every order submission, payment recording, and bill-close mutation; return the existing result on replay without duplicating side effects.
- Show "Order Confirmed" on the customer UI **only after** the server has persisted the order and returned `200`/`201`.
- Store all money values as **integer paise** (INR * 100); never use floating-point arithmetic for currency.
- Snapshot exact paise values (dish name, unit price, tax rate, tax amount) onto `OrderItem` at order time so later menu or tax changes never mutate historical orders or bills.
- Menu prices are **tax-exclusive by default** (per-restaurant setting; tax-inclusive allowed). Clearly display **"GST extra"** on customer screens when exclusive. Round the final bill total to the nearest rupee as a separate round-off line (setting, on by default).

## 6. Sold-Out & Menu Rules
- Allow `kitchen`, `cashier`, or `restaurant_admin` (and Tycoo support/owner) to toggle a dish's sold-out state.
- Propagate sold-out changes immediately via SSE (with polling fallback) to all open customer menus: grey out the item and disable adding it.
- Validate dish availability on the server at order submission and reject sold-out items even if submitted from a stale page.
- Tag every dish with meal availability (`BREAKFAST`, `LUNCH`, `DINNER`, `ALL_DAY`) using timings configured per restaurant.
- Maintain a Tycoo platform dish library (~100–150 South Indian dishes with Tamil & English names, dietary mark, and sample photos) that restaurants can pick from, edit, and extend. Store dish photos in object storage behind a storage interface (local disk in development), never in the repository; keep only a seed manifest in git.

## 7. Settings, Audit & Tax
- Hard-code nothing configurable: restaurant names, logos, addresses, GSTIN, tax rates, service charge, bill footer text, meal timings, ordering rules, screen labels (Tamil & English), and feature switches live in the database as **platform defaults + per-restaurant overrides**, validated on write.
- Edit permissions: `RESTAURANT_ADMIN` may edit dishes, prices, photos, meal timings, sold-out status, and staff logins. **Tycoo-only** (`TYCOO_OWNER` / `TYCOO_SUPPORT`): restaurant legal name, logo, GSTIN, tax and bill settings, ordering rules, QR codes, plan and features. Tycoo can edit everything and can customize per restaurant which fields `RESTAURANT_ADMIN` may edit (via a permission setting). Every edit writes an immutable `AuditLog` entry.
- Write an immutable `AuditLog` entry (actor, role, timestamp, action, target, old value, new value) on every settings change, QR regeneration/revocation, restaurant suspension, and "view as restaurant" impersonation.
- Apply price and tax setting changes to **new orders only**.
- Default tax for a standalone restaurant: **5% GST without input tax credit** (configurable, e.g., **18%** for specified premises). Require GST invoice fields on bills. Keep **service charge OFF by default** and never add it automatically.

## 8. Roles & Tycoo Control Centre
- Roles: `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN`, `KITCHEN`, `CASHIER`, `WAITER`, `CUSTOMER` (anonymous guest).
- Only Tycoo (`TYCOO_OWNER` / `TYCOO_SUPPORT`) creates restaurants, creates initial `RESTAURANT_ADMIN` logins, enters initial table count, and regenerates or revokes QR codes (1 QR per table with table number in the centre).
- `RESTAURANT_ADMIN` creates and manages its own staff logins (`KITCHEN`, `CASHIER`, `WAITER`).
- Build the Tycoo panel as the all-in-one control centre: create/suspend restaurants, edit any restaurant setting, manage dish library & restaurant menus, manage tables & QR card design, manage staff, "view as restaurant" (strictly audit-logged), export data, and read audit logs.

## 9. Live Updates & UI/Design
- Use Server-Sent Events (SSE) for real-time updates (kitchen queue, waiter calls, sold-out status, bill status) with automatic polling fallback.
- Use Tycoo brand colours **only**: Black (`#000000`), Yellow (`#FACC15`), White (`#FFFFFF`).
  - Customer menu: white background, black text, yellow primary buttons.
  - Staff & Tycoo screens: black background, high-contrast white/yellow text and controls.
  - **Never** place yellow text on a white background.
  - Reserve green and red **strictly** for dietary marks and error states. Dietary mark has three values: `VEG` (green mark), `NON_VEG` (red mark), and `EGG` (red non-veg mark + small `"Egg"` text tag).
- Design mobile-first for fast performance on budget Android phones over mobile data: large food photos, sticky cart bar, bottom sheets, skeleton loaders, 150–300 ms transitions, minimal motion on the kitchen screen, and full Tamil + English support.

## 10. Working Method & Verification
- Work in small, verifiable steps. After each task: state what was built, which tests passed, and show screenshots (for UI work), then wait for the user's next prompt.
- Never skip tests. If requirements are unclear, ask instead of guessing.

## 11. Commands (Placeholders — update once scaffolded)
```bash
# Install dependencies
npm ci

# Generate Prisma client & run migrations
npx prisma generate
npx prisma migrate deploy

# Typecheck & lint
npm run typecheck
npm run lint

# Unit & integration tests (incl. RLS & isolation tests)
npm test

# End-to-end tests
npm run test:e2e

# Production build
npm run build
```

## 12. Never-Do List
- **NEVER** connect the app to PostgreSQL as a superuser or `BYPASSRLS` role.
- **NEVER** query or mutate restaurant-owned tables without setting `app.current_restaurant_id` inside the transaction.
- **NEVER** use floating-point numbers (`float`, `number` rupees) for money; always use integer paise.
- **NEVER** auto-enable or auto-apply a service charge.
- **NEVER** allow `RESTAURANT_ADMIN` or staff to regenerate or revoke QR codes (Tycoo-only).
- **NEVER** put yellow text on a white background, or use green/red outside dietary marks (`VEG`/`EGG`/`NON_VEG`) and errors.
- **NEVER** confirm an order in the UI before the server persists it and responds with success.
- **NEVER** skip or weaken tests, or commit `.env` / secrets.
