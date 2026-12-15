# Tycoo AI Restaurant OS — Test Plan & Release Blockers

Every test marked **`[BLOCKER]`** must pass before any release or deployment. Tests must never be skipped or relaxed.

---

## 1. Tenant Isolation & Database Security (`[BLOCKER]`)
- **T1.1 Non-Superuser DB Role `[BLOCKER]`**: Verify the app DB connection role (`tycoo_app`) has `rolsuper = false` and `rolbypassrls = false`.
- **T1.2 RLS Enforcement `[BLOCKER]`**: Query every restaurant-owned table (`tables`, `qr_codes`, `menu_categories`, `menu_items`, `visits`, `dining_groups`, `guest_sessions`, `cart_items`, `orders`, `order_items`, `bills`, `payments`, `waiter_calls`, `restaurant_settings`) with `app.current_restaurant_id` unset or set to Tenant A -> assert zero rows from Tenant B are returned, and `INSERT`/`UPDATE`/`DELETE` targeting Tenant B fails.
- **T1.3 Composite FK Cross-Tenant Rejection `[BLOCKER]`**: Attempt at SQL level (even with RLS bypassed in test setup) to insert an `order` for Tenant A referencing a `dining_group` or `menu_item` belonging to Tenant B -> assert PostgreSQL raises foreign key violation.
- **T1.4 API & SSE Cross-Tenant Isolation `[BLOCKER]`**: Authenticated staff/admin of Tenant A requests Tenant B's orders, bills, settings, or SSE stream -> assert `403`/`404` and zero leaked events.
- **T1.5 QR Role Boundary `[BLOCKER]`**: `RESTAURANT_ADMIN`, `CASHIER`, `WAITER`, `KITCHEN` attempt to call QR generate/regenerate/revoke endpoints -> assert `403 Forbidden`. Only `TYCOO_OWNER` / `TYCOO_SUPPORT` succeed.
- **T1.6 Mandatory `withTenantContext()` & Pooled Connection `[BLOCKER]`**: Static/lint check fails if any module queries restaurant-owned tables outside `withTenantContext()`. Integration tests run through a pooled PostgreSQL connection and verify `SET LOCAL` does not leak tenant context across pooled queries.
- **T1.7 Edit Permission Boundaries `[BLOCKER]`**: `RESTAURANT_ADMIN` can edit dishes, prices, photos, meal timings, sold-out, and staff logins, but receives `403` on legal name, logo, GSTIN, tax/bill settings, ordering rules, QR codes, and plan/features unless explicitly granted via `permissions.restaurant_admin_editable_fields`.

---

## 2. Visits, Dining Groups & Scan Flow
- **T2.1 Single Open Visit Constraint `[BLOCKER]`**: Concurrent requests to open two `OPEN` visits on the same `(restaurant_id, table_id)` -> assert PostgreSQL partial unique index allows exactly one `OPEN` visit.
- **T2.2 Empty Table Scan**: Scanning an unoccupied table creates `Visit (OPEN)` + `DiningGroup #1 (OPEN)` + `GuestSession` and sets `tycoo_guest` cookie.
- **T2.3 Recognized Phone Return**: Rescanning the same table QR with an active `tycoo_guest` cookie returns directly to the same `DiningGroup` without prompting.
- **T2.4 Occupied Table — Join Group**: Entering the valid 4-digit `join_code` adds the second phone as a `GuestSession` in `DiningGroup #1` with its own private `Cart` and shared group orders/bill.
- **T2.5 Occupied Table — Join Code Rate Limit `[BLOCKER]`**: Submitting invalid 4-digit codes > `join_code_max_attempts` locks out further attempts for `join_code_lockout_minutes`.
- **T2.6 Occupied Table — New Customer**: Choosing "I am a new customer" creates `DiningGroup #2` with its own `join_code` and separate `Bill` under the same `Visit`.
- **T2.7 Table Freeing Rule `[BLOCKER]`**: Closing Group #1's bill while Group #2 is still `OPEN` keeps the `Visit` `OPEN` and table `OCCUPIED`. Closing Group #2's bill automatically closes the `Visit` and marks the table `FREE`.

---

## 3. Fake-Order Protection & Closed Sessions
- **T3.1 Presence Verification Required on Order Only `[BLOCKER]`**: QR scan succeeds without location; attempting to place an order without geofence verification or daily counter code returns `403 PRESENCE_REQUIRED`.
- **T3.2 Geofence Check (200 m Default)**: Coordinates within `geofence_radius_meters` (default `200` m) pass; coordinates outside or denied GPS fall back cleanly to the Daily Counter Code screen.
- **T3.3 Daily Counter Code Rollover & Regeneration**: Valid current counter code passes; code rotates at `ordering.counter_code_rollover_time` (default `04:00` local); Cashier or Admin regenerating the code immediately invalidates the old code and writes an `audit_logs` entry.
- **T3.4 Closed Session Rejection `[BLOCKER]`**: After Cashier closes `DiningGroup`'s bill, any stale browser tab attempting to add to cart, place an order, or call waiter receives `401/409 SESSION_CLOSED` and forces QR rescan.

---

## 4. Orders, Idempotency & Sold-Out
- **T4.1 Order Idempotency `[BLOCKER]`**: Submitting `POST /api/orders` twice with the same `idempotency_key` creates exactly one `Order` and one set of `OrderItem`s, returning the same order payload.
- **T4.2 Server-First Confirmation**: Simulate network/500 error on order submit -> customer UI does NOT show "Order Confirmed" and keeps cart intact for retry.
- **T4.3 Sold-Out Live Sync & Server Rejection `[BLOCKER]`**: Kitchen marks Dish X sold out -> open customer menu receives SSE update and disables Dish X. A stale client submitting Dish X receives `409 ITEM_SOLD_OUT` and the order is rejected atomically.
- **T4.4 Meal Timing Enforcement**: Dishes tagged `BREAKFAST` cannot be ordered during `LUNCH` window (unless `ALL_DAY` or configured otherwise).

---

## 5. Billing, GST, Money & Settings Audit
- **T5.1 Integer Paise Precision `[BLOCKER]`**: Verify all subtotal, CGST, SGST, and grand total calculations use integer paise with zero floating-point drift.
- **T5.2 GST, Rounding & No Auto Service Charge `[BLOCKER]`**: New restaurant defaults to `500` bps (5% GST, split 2.5% CGST + 2.5% SGST, tax-exclusive), `service_charge_enabled = false`, `service_charge_bps = 0`. Assert **no bill ever gets an automatic service charge**. Assert final bill rounds to nearest rupee via a separate `round_off_paise` line while `order_items` retain exact paise snapshots.
- **T5.3 Snapshot Immutability `[BLOCKER]`**: Place Order 1 at ₹100 / 5% GST. Admin changes price to ₹150 and Tycoo changes GST to 18%. Place Order 2. Verify Order 1 and its bill lines retain ₹100 / 5%, while Order 2 uses ₹150 / 18%.
- **T5.4 Payment & Bill Close Idempotency `[BLOCKER]`**: Double-submitting payment/close with the same `idempotency_key` records exactly one payment and one sequential `invoice_number`.
- **T5.5 Settings & View-As Audit Log `[BLOCKER]`**: Every settings edit, QR regeneration/revocation, restaurant suspension, and "view as restaurant" session writes an `audit_logs` row with actor, role, old value, and new value.

---

## 6. Failure & Resilience Tests
- **T6.1 SSE Backoff Reconnect & Polling Fallback (Mobile Network)**: Block/abort `/api/events/stream` or throttle to mobile 3G -> Kitchen, Waiter, and Customer clients reconnect with exponential backoff and fall back to `/api/events/poll`, continuing to receive live updates (planned for early testing in Prompt 8).
- **T6.2 Revoked QR & Suspended Restaurant**: Scanning a revoked QR or a suspended restaurant's QR shows the appropriate error screen and blocks ordering.
- **T6.3 Playwright E2E Smoke (Mobile + Desktop)**: Full end-to-end flow on mobile viewport (360×800): scan QR -> verify location/code -> add Tamil/English dish -> place order -> Kitchen marks `READY` -> Waiter marks `SERVED` -> Cashier closes GST bill -> stale customer tab rejected.
