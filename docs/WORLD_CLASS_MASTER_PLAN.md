# Tycoo AI Restaurant OS — World-Class Master Plan & ADRs

Reconciled blueprint combining Tycoo's core rules (`AGENTS.md`), Claude's competitive architecture critique (vs Toast, Square, Petpooja, DotPe, LimeTray), and ChatGPT's production stress-test.

---

## 1. Architecture Decision Records (ADRs)

| ADR | Decision | Rationale |
| :--- | :--- | :--- |
| **ADR-001** | **Modular Monolith** (Next.js App Router + TypeScript strict + PostgreSQL + Prisma + Zod) | Fastest reliable path for a 3-person team (Thahir, James, Akka). No microservices overhead in MVP. |
| **ADR-002** | **Hierarchy: `Organization` → `Outlet` → `Table`** | Multi-branch ready from day one with per-outlet timezone, GSTIN/tax profile, and business-day close rollover time (default `04:00` local). `restaurant_id` maps to `Outlet` in single-outlet tenants. |
| **ADR-003** | **Strict Multi-Tenant Isolation** | `restaurant_id` on every tenant table, composite FKs `(restaurant_id, id)`, `ENABLE` + `FORCE ROW LEVEL SECURITY`, non-superuser `tycoo_app` DB role (not table owner, `NOBYPASSRLS`), and mandatory `withTenantContext()` wrapper. |
| **ADR-004** | **Integer Paise & Immutable Snapshots** | All currency stored in integer paise (`BIGINT`/`INTEGER`). Zero floats. `OrderItem` snapshots exact dish name (EN/TA), unit price, tax rate (bps), and tax-inclusive flag. |
| **ADR-005** | **Tax, Rounding & Service Charge** | Default **5% GST** (2.5% CGST + 2.5% SGST, tax-exclusive with `"GST extra"` shown once in header & cart bar; `18%` configurable). Nearest-rupee `round_off_paise` line ON by default. **Service charge OFF by default (`0` bps)** and never auto-applied. `Invoice` (gap-free sequential FY number) separated from `Bill` for future split/partial payments. |
| **ADR-006** | **Table Session Model (Option B+)** | `Table` → `Visit` (1 `OPEN` per table via partial unique index) → `DiningGroup` (1+ per visit) → `GuestSession` (random opaque cookie, never phone number without OTP) → private `Cart` → `Order` on group → `Bill` per group. Table frees only when ALL groups close. |
| **ADR-007** | **Fake-Order & Staff-Fraud Protection** | Geofence (`200 m` default) is a soft signal checked **only on Place Order**; rotating **daily counter code** (auto-rotates at outlet rollover, regenerable by Cashier/Admin) is the reliable fallback. High-risk staff actions (voids, post-cash cancellations, overrides) require explicit audit trail + reason. |
| **ADR-008** | **Realtime: Polling First + Transactional Outbox → SSE** | Persistent outbox events guarantee zero lost kitchen tickets. Polling works reliably on all networks/serverless; SSE with exponential backoff upgrades live UX where persistent connections are supported. |
| **ADR-009** | **Offline Drafts Only** | Customer mobile app may draft cart locally when offline, but **never** fakes order confirmation. Server commit (`201`) is required for "Order Confirmed". |
| **ADR-010** | **DPDP Act 2023 Readiness** | Anonymous guest sessions by default (no unnecessary phone collection). Consent hooks and per-outlet retention policies designed in schema. |
| **ADR-011** | **Dish Library via CSV Manifest** | Dish library (~100–150 South Indian dishes) lives in a seed manifest/CSV import-export template; photos live behind a storage interface (never committed as binaries in git). |
| **ADR-012** | **Printers Behind Adapter Interface** | Software-only MVP: digital KDS + browser/PDF printable GST bill. ESC/POS thermal agent is deferred behind an adapter interface if a pilot restaurant mandates it. |

---

## 2. Competitive Differentiators (Why Tycoo Beats Existing Solutions)
1. **Zero-commission direct QR + UPI** (vs 18–30% aggregator cut).
2. **South Indian native intelligence**: Tamil + English one-language-at-a-time UX, `VEG`/`EGG`/`NON_VEG` dietary marks, plus extensible tags (`JAIN`, `SATTVIC`, `NO_ONION_GARLIC`, `NO_COCONUT`).
3. **Dine-together split groups** on one table (separate carts & separate bills with 4-digit join code).
4. **Live 86 / sold-out sync** with server-side stale-submission rejection.
5. **Manager exception & staff-fraud log** (voids, regenerations, overrides).
6. **Phase 3 AI Layer** (decoupled from transactions): Tamil OCR menu digitization, upsell co-occurrence→ML, demand/prep forecasting, cashier anomaly alerts, Tamil/English NL owner analytics.

---

## 3. Team Ownership (1 Shared Repo, 1 DB, 1 Backend)
- **Thahir (Argam)**: Architecture, PostgreSQL + Prisma + RLS, `/api/v1` backend, auth/RBAC, sessions, orders, billing, audit, integration, testing, deployment.
- **James**: Admin Panel & QR Management UI (consumes `/api/v1/admin/*`).
- **Akka**: Customer Mobile Web UI/UX (consumes `/api/v1/public/*`).

---

## 4. 6 Release Gates
1. **Architecture Approved** (ADRs + `/api/v1` contract frozen).
2. **Security Foundation Verified** (2-tenant RLS isolation + RBAC + composite FK tests pass).
3. **Customer Flow Works** (`QR → Visit → Group → Menu → Cart → Order`).
4. **Restaurant Flow Works** (`Admin → Table → QR → Order → Kitchen → Waiter → Bill`).
5. **Financial Controls Verified** (integer paise, GST split, round-off, no auto service charge, idempotent payments, audit log).
6. **Pilot Ready** (full dining day incl. network drop, sold-out race, business-day rollover).
