# Tycoo AI Restaurant OS — `/api/v1` API Contracts

Shared contract for **Thahir (Backend)**, **James (Admin & QR UI)**, and **Akka (Customer Mobile Web)**.

## Standard Response Envelope
- **Success**: `{ "success": true, "data": { ... }, "meta": { "requestId": "..." } }`
- **Error**: `{ "success": false, "error": { "code": "...", "message": "...", "details": ... }, "meta": { "requestId": "..." } }`

## Stable Error Codes
`UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `TENANT_ISOLATION_VIOLATION`, `QR_INVALID`, `QR_REVOKED`, `RESTAURANT_SUSPENDED`, `SESSION_CLOSED`, `SESSION_EXPIRED`, `JOIN_CODE_INVALID`, `JOIN_CODE_LOCKED`, `PRESENCE_REQUIRED`, `COUNTER_CODE_INVALID`, `COUNTER_CODE_LOCKED`, `ITEM_SOLD_OUT`, `PRICE_CHANGED`, `OUT_OF_MEAL_WINDOW`, `IDEMPOTENCY_CONFLICT`, `ORDER_ALREADY_SUBMITTED`, `PAYMENT_INVALID`.

## 1. Health
- `GET /api/v1/health` — Returns service status, runtime mode (`memory` | `postgres`), timestamp.

## 2. Public Customer APIs (Akka)
- `GET /api/v1/public/qr/[token]` — Resolve opaque QR token -> restaurant info, table info, active meal window, open visit status, and whether caller's `tycoo_guest` cookie already matches an open group.
- `POST /api/v1/public/visits/start` — Empty table: starts `Visit (OPEN)` + `DiningGroup #1` + `GuestSession`, sets HTTP-only `tycoo_guest` cookie.
- `POST /api/v1/public/visits/join` — Occupied table: `{ qrToken, joinCode }` (rate-limited). Joins existing `DiningGroup` and sets `tycoo_guest` cookie.
- `POST /api/v1/public/visits/new-group` — Occupied table: `{ qrToken }`. Creates separate `DiningGroup` + separate `Bill` under same `Visit`.
- `GET /api/v1/public/menu?token=...` — Active categories, dishes (EN/TA, `VEG`/`EGG`/`NON_VEG`, dietary tags, integer paise price, sold-out flag, meal availability), `gstMode`, `gstRateBps`.
- `GET /api/v1/public/cart` — Current guest's private cart with server-computed integer-paise subtotal, GST estimate, and `gstExclusive`.
- `PUT /api/v1/public/cart/items` — Upsert/remove item `{ menuItemId, quantity, notes }`. Rejects sold-out/closed session.
- `POST /api/v1/public/presence/verify` — Presence check **only on Place Order**: `{ method: "GEOFENCE", lat, lng }` or `{ method: "COUNTER_CODE", code }`.
- `POST /api/v1/public/orders` — `{ idempotencyKey }` -> Server validates presence, session, sold-out, snapshots exact paise & GST, commits `Order` + `OrderItem[]` + `OutboxEvent`.
- `GET /api/v1/public/orders` — All orders & current bill preview for the caller's `DiningGroup` (incl. `joinCode`).
- `POST /api/v1/public/waiter-calls` — `{ callType: "CALL_WAITER" | "REQUEST_BILL" | "WATER" | "OTHER" }`.

## 3. Staff & Kitchen / Waiter / Cashier APIs
- `POST /api/v1/auth/login` — `{ email, password }` -> Sets signed HTTP-only `tycoo_staff` cookie.
- `POST /api/v1/auth/logout` — Clears staff session cookie.
- `GET /api/v1/auth/me` — Returns authenticated staff/Tycoo user.
- `GET /api/v1/kitchen/orders` — Live active orders queue (`PLACED`, `PREPARING`, `READY`).
- `PATCH /api/v1/kitchen/orders/[id]/status` — `{ status: "PREPARING" | "READY" | "SERVED" }`.
- `PATCH /api/v1/menu/[id]/sold-out` — `{ isSoldOut: boolean }` (Kitchen / Cashier / Admin / Tycoo).
- `GET /api/v1/waiter/overview` — Tables occupancy, open waiter calls, and `READY` orders.
- `PATCH /api/v1/waiter/calls/[id]` — `{ status: "ACKNOWLEDGED" | "RESOLVED" }`.
- `GET /api/v1/billing/open` — Open `DiningGroup`s with computed GST bill (`subtotalPaise`, `cgstPaise`, `sgstPaise`, `serviceChargePaise`, `roundOffPaise`, `grandTotalPaise`).
- `POST /api/v1/billing/close` — `{ diningGroupId, paymentMethod, amountPaise, idempotencyKey, reference? }` -> Records payment, issues gap-free sequential `invoiceNumber`, closes group, invalidates all guest sessions, frees table if last open group.
- `POST /api/v1/counter-code/regenerate` — Regenerates daily counter code immediately (Cashier / Admin / Tycoo), invalidating old code and writing an `AuditLog` entry.

## 4. Admin & Tycoo Control Centre APIs (James)
- `GET /api/v1/admin/overview` — Dashboard KPIs, active tables/groups, today's counter code, sales totals.
- `GET /api/v1/admin/tables` — Tables + occupancy + active QR token + SVG QR data.
- `POST /api/v1/admin/tables` — Create table (auto-generates QR).
- `POST /api/v1/admin/qr/regenerate` — **Tycoo-only** (`TYCOO_OWNER` / `TYCOO_SUPPORT`). Revokes old QR token and issues a new 128-bit opaque token (audit-logged).
- `POST /api/v1/admin/qr/revoke` — **Tycoo-only**. Revokes QR token immediately (audit-logged).
- `GET /api/v1/admin/menu` / `POST /api/v1/admin/menu` / `PATCH /api/v1/admin/menu/[id]` — Manage menu items (EN/TA, integer paise, dietary mark, meal tags, sold-out).
- `GET /api/v1/admin/audit` — Immutable audit log viewer (tenant-scoped for `RESTAURANT_ADMIN`, global for Tycoo).
- `GET /api/v1/admin/settings` / `PATCH /api/v1/admin/settings` — Read/update validated settings with edit-permission enforcement + audit logging.
- `GET /api/v1/events/poll?scope=kitchen|waiter|menu&since=...` — Polling-first event feed backed by transactional outbox.
- `GET /api/v1/events/stream?scope=kitchen|waiter|menu` — SSE stream with heartbeat and polling fallback header.
