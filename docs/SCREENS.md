# Tycoo AI Restaurant OS — Screens, States & Design System

## 1. Visual Design System (Strict)
- **Palette**:
  - Black `#000000`
  - Yellow `#FACC15`
  - White `#FFFFFF`
  - **Strict Colour Rules**:
    - **Customer Screens**: White (`#FFFFFF`) background, Black (`#000000`) primary text, Yellow (`#FACC15`) primary buttons with Black text. **Never** use yellow text on a white background.
    - **Staff & Tycoo Screens**: Black (`#000000`) background, White (`#FFFFFF`) text, Yellow (`#FACC15`) primary actions/highlights.
    - **Semantic Accents**: Green and Red are used **exclusively** for dietary marks and error states/banners. Dietary mark has three values: `VEG` (green mark), `NON_VEG` (red mark), and `EGG` (red non-veg mark + small `"Egg"` text tag).
- **Motion & Performance**:
  - Transitions: `150ms–300ms` ease-out for bottom sheets, drawers, and tabs.
  - **Kitchen Screen**: Minimal/no motion so tickets remain readable at a glance.
  - Mobile-first layout optimized for budget Android devices over 3G/4G: skeleton loaders, lazy-loaded WebP food photos, sticky bottom cart bar.
- **Bilingual**: Every customer screen supports instant English (`EN`) / Tamil (`தமிழ்`) toggle.

---

## 2. Customer Screens (Mobile-First, White Background)

### C1. QR Entry & Table Join (`/t/[token]`)
- **Purpose**: Validates QR, detects existing session, or prompts occupied-table choice ("Join people at this table" with 4-digit code vs "I am a new customer").
- **Loading**: Branded skeleton card while verifying QR token and visit state.
- **Empty / First Visit**: Automatically creates Visit + Group #1 and transitions smoothly to C2.
- **Error**:
  - Revoked/invalid QR -> Full-screen notice ("This QR code is no longer active. Please ask staff for assistance.").
  - Restaurant suspended -> Maintenance/unavailable notice.
  - Lockout on 4-digit join code -> Clear countdown error banner (red).

### C2. Menu & Browse (`/t/[token]/menu`)
- **Layout**: Top sticky bar (Restaurant name, Table #, Group # + 4-digit Join Code pill, EN/TA toggle, Call Waiter button); horizontal category pills; large photo dish cards with `DietMark` (`VEG` / `NON_VEG` / `EGG`), Tamil/English name, price (with clear **"GST extra"** / **"GST கூடுதல்"** indicator when tax-exclusive), and `+ Add` yellow button; sticky bottom cart bar.
- **Bottom Sheets**: Dish detail/notes sheet; Cart & Checkout sheet (showing `"GST extra"` note when exclusive); Presence Verification sheet (triggered **only on Place Order**, never at scan — GPS prompt within 200 m or clear, friendly Daily Counter Code fallback); Waiter Call sheet; Group Orders & Bill status sheet.
- **Loading**: Skeleton dish cards (photo box + 2 text lines) and skeleton category pills.
- **Empty**: "No dishes available for this meal timing" with current meal window info.
- **Error**:
  - Sold-out item (live via SSE) -> Card greys out, `+ Add` disabled with "Sold Out / தீர்ந்துவிட்டது" badge.
  - Location denied -> Smoothly switches bottom sheet to Daily Counter Code entry.
  - Closed session (bill paid) -> Blocking modal: "Your bill is closed. Scan the table QR again to start a new order."

### C3. Order Confirmation & Group Status (Sheet / `/t/[token]/orders`)
- **Purpose**: Shows server-confirmed orders for the dining group (`PLACED` -> `PREPARING` -> `READY` -> `SERVED`) and "Request Bill" button.
- **Loading**: Spinner on "Place Order" button until server `201` response; never shows confirmed optimistically.
- **Empty**: "No orders placed yet. Add dishes from the menu."
- **Error**: Network failure or sold-out rejection displays actionable red error banner with retry (preserving idempotency key) or remove-sold-out-item button.

---

## 3. Staff Screens (Black Background)

### S1. Staff Login (`/staff/login`)
- **Purpose**: Email + password login for `RESTAURANT_ADMIN`, `KITCHEN`, `CASHIER`, `WAITER`. Redirects to role-appropriate home screen.
- **Loading**: Disabled yellow submit button with spinner.
- **Error**: Invalid credentials, deactivated account, or suspended restaurant error banner (red).

### S2. Kitchen Display System (`/kitchen`) — `KITCHEN`
- **Layout**: High-contrast black background, card grid of active orders (`PLACED`, `PREPARING`, `READY`) sorted oldest-first, elapsed timer, table & group badge, item list with dietary mark (`VEG`/`EGG`/`NON_VEG`) and notes. Top bar has "Sold Out Manager" drawer toggle and SSE connection status dot. **Minimal motion.**
- **Loading**: Skeleton ticket grid on initial load.
- **Empty**: "All caught up — no active kitchen orders."
- **Error**: SSE disconnect banner ("Live updates paused — using polling fallback") with manual refresh.

### S3. Waiter Screen (`/waiter`) — `WAITER`
- **Layout**: Two tabs: **Waiter Calls** (live queue of `CALL_WAITER`, `REQUEST_BILL`, `WATER` with Acknowledge/Resolve yellow buttons) and **Tables & Ready Orders** (table grid + `READY` orders to mark `SERVED` + Today's Daily Counter Code banner).
- **Loading**: Skeleton list/grid.
- **Empty**: "No pending waiter calls" / "No active tables."
- **Error**: Action failure toast (red) with retry.

### S4. Cashier & Billing Screen (`/cashier`) — `CASHIER`
- **Layout**: Open tables & dining groups list on left/top; selected group's itemized GST bill preview on right/bottom (subtotal, CGST, SGST, separate round-off line when enabled, grand total, optional service charge if enabled = 0 by default). Yellow "Record Payment & Close Bill" button (method selector: Cash/UPI/Card/Other), Sold-Out quick toggle, and Today's Daily Counter Code with **"Regenerate Code"** action.
- **Loading**: Skeleton bill summary.
- **Empty**: "No open bills right now."
- **Error**: Idempotent payment conflict or validation error banner (red).

### S5. Restaurant Admin Console (`/admin`) — `RESTAURANT_ADMIN`
- **Sub-screens**:
  - `/admin/staff`: Create/deactivate `KITCHEN`, `CASHIER`, `WAITER` accounts.
  - `/admin/menu`: Pick from Tycoo South Indian Dish Library, add custom dishes, edit prices/timings, toggle sold-out.
  - `/admin/tables`: View tables & active status (read-only QR preview; no QR regenerate/revoke).
  - `/admin/reports`: Date-range sales, GST summary, top dishes, CSV export.
  - `/admin/audit`: Read-only audit log for own restaurant.
- **Loading / Empty / Error**: Standard black-theme skeletons, empty-state CTAs, and inline validation errors.

---

## 4. Tycoo Control Centre (Black Background) — `TYCOO_OWNER` & `TYCOO_SUPPORT`

### T1. Tycoo Login (`/tycoo/login`)
- Dedicated platform login with rate limiting.

### T2. Restaurants Directory & Onboarding (`/tycoo/restaurants`)
- List all restaurants (`ACTIVE` / `SUSPENDED`), search/filter, "Create Restaurant" modal (name, slug, address, GSTIN, coordinates, table count, initial admin login), "Suspend / Activate", and **"View as Restaurant"** button (triggers audit-logged impersonation banner).
- **Loading / Empty / Error**: Skeleton table, "No restaurants yet — Create your first restaurant", inline errors.

### T3. Restaurant Detail & Control (`/tycoo/restaurants/[id]`)
- Tabs for:
  - **Settings**: Edit any restaurant setting (`SETTINGS.md`) with old/new diff preview.
  - **Tables & QRs**: Add/deactivate tables, **Generate / Regenerate / Revoke QR**, customize QR card design, download/print QR cards (table number in centre).
  - **Menu**: Manage restaurant menu & assign from dish library.
  - **Staff**: View/reset/manage restaurant staff.
  - **Data Export**: Export restaurant orders, bills, and menu (JSON/CSV).

### T4. Platform Dish Library (`/tycoo/library`)
- CRUD for the 100–150 South Indian dishes (EN/TA names, dietary mark `VEG`/`EGG`/`NON_VEG`, meal tags, photo keys).

### T5. Platform Settings & Global Audit Logs (`/tycoo/settings`, `/tycoo/audit`)
- Edit platform-wide defaults; filterable immutable audit log across all restaurants and Tycoo staff.
