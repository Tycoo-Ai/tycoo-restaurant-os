# Tycoo AI Restaurant OS — Phased Build Plan

Execute one prompt at a time. After each step: report what was built, which tests passed, and show screenshots (for UI steps), then wait for the next prompt.

---

### Prompt 1: Project Scaffold, Tooling & Design System (Completed in Part B)
- **Goal**: Initialize Next.js (App Router) + TypeScript (`strict: true`) + Tailwind CSS + ESLint + Prettier + Vitest + Playwright + 13 empty module folders (`src/modules/*`), configure Tycoo design tokens (`#000000`, `#FACC15`, `#FFFFFF`), build all 14 base components and `/design` showcase page, and update `AGENTS.md` with exact working commands.
- **Done when**: `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build` all pass, and `/design` screenshots are verified at phone and desktop widths.

### Prompt 2: PostgreSQL Schema, Raw SQL RLS, Composite FKs & `withTenantContext()`
- **Goal**: Implement Prisma schema and raw SQL migration blocks for all tables in `DATA_MODEL.md` (`FORCE ROW LEVEL SECURITY`, composite FKs, partial unique index on `visits`), create the non-superuser `tycoo_app` role, build the mandatory `withTenantContext(restaurantId, fn)` wrapper, and add a lint rule/test that fails if any module queries restaurant-owned tables outside it.
- **Done when**: Migrations apply cleanly and isolation tests `T1.1`, `T1.2`, `T1.3`, `T1.6`, and `T2.1` pass through a pooled PostgreSQL connection.

### Prompt 3: Auth, Tenants, Settings, Permissions & Audit Modules
- **Goal**: Implement `auth` (Tycoo + Staff login, Argon2id, signed HTTP-only cookies, rate limiting, audit-logged View-As-Restaurant), `tenants` (create/suspend/activate), `settings` (platform defaults + restaurant overrides + `permissions.restaurant_admin_editable_fields` + validation), and `audit` (immutable `audit_logs`).
- **Done when**: Unit and integration tests pass for role guards, cross-tenant API rejection (`T1.4`), edit permission boundaries (`T1.7`), settings inheritance, and audit log creation (`T5.5`).

### Prompt 4: Tycoo Control Centre UI, Storage Interface & South Indian Dish Library
- **Goal**: Build Tycoo screens (`/tycoo/login`, `/tycoo/restaurants`, `/tycoo/restaurants/[id]`, `/tycoo/library`, `/tycoo/settings`, `/tycoo/audit`) in Tycoo black/yellow/white theme, implement the object storage interface (local disk in dev), and seed the 100–150 South Indian dishes from a seed manifest (`library_dishes` with EN/TA names, `VEG`/`EGG`/`NON_VEG` marks, meal tags, photo keys).
- **Done when**: Tycoo can create a restaurant, generate initial tables + admin, edit settings/permissions, browse/edit the dish library, and View-As-Restaurant; UI screenshots verified and tests pass.

### Prompt 5: Tables, QR Lifecycle & Printable QR Cards
- **Goal**: Implement `tables` and `qr` modules with Tycoo-only generate/regenerate/revoke endpoints, opaque QR tokens (`/t/[token]`), and printable QR card generator displaying the table number in the centre using `qr.*` settings.
- **Done when**: Role boundary test `T1.5` and revoked QR test `T6.2` pass, and QR cards render cleanly in screenshots.

### Prompt 6: Restaurant Admin Console & Menu Management
- **Goal**: Build `/staff/login` and `/admin/*` screens (staff CRUD, menu builder picking from `library_dishes` + custom dishes, meal timings, sold-out toggle, audit log viewer).
- **Done when**: Restaurant Admin can manage staff and menu, meal timing filtering works (`T4.4`), and all tests pass.

### Prompt 7: Customer QR Scan, Visits, Dining Groups & Private Cart
- **Goal**: Implement `visits` module and customer entry/menu UI (`/t/[token]`, `/t/[token]/menu`) with EN/TA toggle, skeleton loaders, bottom sheets, sticky cart bar, recognized-phone return, 4-digit join code (rate-limited), "I am a new customer" split group, and private per-guest cart.
- **Done when**: Tests `T2.2`–`T2.7` pass and mobile-viewport screenshots of Customer Menu + Join/New Customer sheets are verified.

### Prompt 8: Presence Verification, Idempotent Orders & Live SSE (Mobile Network Test)
- **Goal**: Implement `orders` module (200 m geofence + 4:00 AM rollover daily counter code fallback on Place Order only, `idempotency_key`, integer paise + GST/price snapshots, server-first confirmation) and `/api/events/stream` SSE with exponential backoff reconnect + `/api/events/poll` fallback for live sold-out and order status updates.
- **Done when**: Tests `T3.1`–`T3.4`, `T4.1`–`T4.3`, and `T6.1` (including simulated mobile-network SSE disconnect/polling fallback) pass.

### Prompt 9: Kitchen Display (KDS), Waiter Screen & Cashier GST Billing
- **Goal**: Implement `kitchen`, `waiter`, and `billing` modules and their black-theme screens (`/kitchen`, `/waiter`, `/cashier`), including minimal-motion KDS, waiter calls, sequential GST invoices (5% default / 18% configurable, tax-exclusive with `"GST extra"`, nearest-rupee `round_off_paise` line, 0 service charge by default), counter-code regeneration, idempotent payment recording, and group/visit closing.
- **Done when**: Tests `T5.1`–`T5.4` pass and screenshots of Kitchen, Waiter, and Cashier screens are verified.

### Prompt 10: Reports, Data Export, Hardening & Full E2E Release Gate
- **Goal**: Implement `reports` module (restaurant sales/GST/CSV export + Tycoo platform export), run full Playwright E2E suite (`T6.3`) and all `[BLOCKER]` tests from `TEST_PLAN.md`, and verify production build.
- **Done when**: Every `[BLOCKER]` test and `T6.3` E2E suite pass with zero skipped tests and clean `npm run build`.
