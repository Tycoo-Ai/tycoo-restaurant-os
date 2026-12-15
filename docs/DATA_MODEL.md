# Tycoo AI Restaurant OS — PostgreSQL Data Model

## 1. Isolation & Database Conventions
- **Database**: PostgreSQL 15+ managed via Prisma migrations + **raw SQL migration blocks** for **FORCE Row-Level Security (RLS)**, **composite foreign keys**, and **partial unique indexes** (which Prisma cannot natively manage).
- **App DB Role**: `tycoo_app` (non-superuser, `NOBYPASSRLS`).
- **Mandatory Wrapper**: Every tenant-scoped DB operation must run inside `withTenantContext(restaurantId, fn)` which opens a transaction (compatible with pooled connections) and executes:
  ```sql
  SELECT set_config('app.current_restaurant_id', '<uuid>', true);
  ```
  A lint rule / static check + test fails if any module touches restaurant-owned tables outside `withTenantContext()`.
- **RLS Policy Pattern** (applied to every restaurant-owned table):
  ```sql
  ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
  ALTER TABLE <table_name> FORCE ROW LEVEL SECURITY;
  CREATE POLICY tenant_isolation ON <table_name>
    USING (restaurant_id = NULLIF(current_setting('app.current_restaurant_id', true), '')::uuid)
    WITH CHECK (restaurant_id = NULLIF(current_setting('app.current_restaurant_id', true), '')::uuid);
  ```
- **Composite Foreign Keys**: Every restaurant-owned parent table defines `UNIQUE (restaurant_id, id)` so child tables reference `FOREIGN KEY (restaurant_id, parent_id) REFERENCES parent(restaurant_id, id)`.
- **Money**: All monetary columns are `BIGINT` or `INTEGER` in **paise** (1 INR = 100 paise). Tax/rate columns are in **basis points** (`bps`, e.g., 5% = `500`, 18% = `1800`).

---

## 2. Platform-Level Tables (No Tenant RLS)

### `users`
Stores Tycoo platform users (`TYCOO_OWNER`, `TYCOO_SUPPORT`) and restaurant staff (`RESTAURANT_ADMIN`, `KITCHEN`, `CASHIER`, `WAITER`).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | FK -> `restaurants(id)`, NULLABLE | `NULL` for Tycoo roles; `NOT NULL` for restaurant staff (CHECK constraint) |
| `email` | `TEXT` | UNIQUE, NOT NULL | Login identifier |
| `name` | `TEXT` | NOT NULL | |
| `role` | `ENUM` | NOT NULL | `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN`, `KITCHEN`, `CASHIER`, `WAITER` |
| `password_hash` | `TEXT` | NOT NULL | Argon2id hash |
| `is_active` | `BOOLEAN` | NOT NULL DEFAULT `true` | |
| `last_login_at` | `TIMESTAMPTZ` | NULLABLE | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Constraints**: `CHECK ((role IN ('TYCOO_OWNER','TYCOO_SUPPORT') AND restaurant_id IS NULL) OR (role NOT IN ('TYCOO_OWNER','TYCOO_SUPPORT') AND restaurant_id IS NOT NULL))`
- **Indexes**: `(restaurant_id, role)`, `(email)`
- **RLS**: NO (Platform auth lookup; staff queries in tenant context filter by `restaurant_id`).

### `restaurants`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `slug` | `TEXT` | UNIQUE, NOT NULL | URL-safe identifier |
| `name_en` | `TEXT` | NOT NULL | |
| `name_ta` | `TEXT` | NOT NULL DEFAULT `''` | |
| `status` | `ENUM` | NOT NULL DEFAULT `'ACTIVE'` | `ACTIVE`, `SUSPENDED` |
| `timezone` | `TEXT` | NOT NULL DEFAULT `'Asia/Kolkata'` | |
| `latitude` | `DOUBLE PRECISION` | NULLABLE | For geofence check |
| `longitude` | `DOUBLE PRECISION` | NULLABLE | For geofence check |
| `daily_counter_code` | `TEXT` | NOT NULL | Rotated daily at rollover time (default 04:00 local) or manually |
| `daily_counter_code_date` | `DATE` | NOT NULL | Rollover business date of active code |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **RLS**: NO (Platform registry; restaurants only read their own row via `id`).

### `platform_settings`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `key` | `TEXT` | PK | Setting key from `SETTINGS.md` |
| `value` | `JSONB` | NOT NULL | Validated typed JSON value |
| `value_type` | `TEXT` | NOT NULL | `boolean`, `integer`, `string`, `json` |
| `updated_by` | `UUID` | FK -> `users(id)`, NULLABLE | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **RLS**: NO (Platform defaults).

### `library_dishes`
Tycoo's curated library of ~100–150 South Indian dishes.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `name_en` | `TEXT` | NOT NULL | |
| `name_ta` | `TEXT` | NOT NULL | |
| `description_en` | `TEXT` | NOT NULL DEFAULT `''` | |
| `description_ta` | `TEXT` | NOT NULL DEFAULT `''` | |
| `category_key` | `TEXT` | NOT NULL | e.g., `TIFFIN`, `MEALS`, `DOSA`, `BEVERAGES` |
| `dietary_type` | `ENUM` | NOT NULL | `VEG`, `NON_VEG`, `EGG` |
| `default_meal_tags` | `TEXT[]` | NOT NULL | `{BREAKFAST,LUNCH,DINNER,ALL_DAY}` |
| `sample_photo_key` | `TEXT` | NULLABLE | Object storage key (from seed manifest; never committed to git) |
| `suggested_price_paise` | `INTEGER` | NOT NULL DEFAULT `0` | `CHECK >= 0` |
| `is_active` | `BOOLEAN` | NOT NULL DEFAULT `true` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **RLS**: NO (Shared read-only catalog for restaurants; edited by Tycoo).

### `audit_logs`
Immutable append-only log (platform & tenant events).
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | FK -> `restaurants(id)`, NULLABLE | `NULL` for platform-wide actions |
| `actor_user_id` | `UUID` | FK -> `users(id)`, NULLABLE | |
| `actor_role` | `TEXT` | NOT NULL | |
| `action` | `TEXT` | NOT NULL | e.g., `SETTING_UPDATED`, `QR_REGENERATED`, `VIEW_AS_START` |
| `entity_type` | `TEXT` | NOT NULL | |
| `entity_id` | `TEXT` | NOT NULL | |
| `old_value` | `JSONB` | NULLABLE | |
| `new_value` | `JSONB` | NULLABLE | |
| `ip_address` | `TEXT` | NULLABLE | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Indexes**: `(restaurant_id, created_at DESC)`, `(actor_user_id, created_at DESC)`, `(action, created_at DESC)`.
- **RLS**: Optional read policy for `RESTAURANT_ADMIN` (`restaurant_id = current_restaurant_id`); inserts allowed via append-only service; `UPDATE`/`DELETE` revoked from `tycoo_app`.

---

## 3. Restaurant-Owned Tables (RLS ENABLED + FORCED)

Every table below has `restaurant_id UUID NOT NULL REFERENCES restaurants(id)` and `RLS: YES (ENABLED + FORCED)`.

### `restaurant_settings`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL, FK -> `restaurants(id)` | |
| `key` | `TEXT` | NOT NULL | |
| `value` | `JSONB` | NOT NULL | |
| `updated_by` | `UUID` | FK -> `users(id)`, NULLABLE | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, key)`
- **RLS**: YES (ENABLED + FORCED).

### `tables`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL, FK -> `restaurants(id)` | |
| `table_number` | `INTEGER` | NOT NULL | `CHECK (table_number > 0)` |
| `label` | `TEXT` | NOT NULL DEFAULT `''` | Optional display label |
| `capacity` | `INTEGER` | NOT NULL DEFAULT `4` | `CHECK (capacity > 0)` |
| `is_active` | `BOOLEAN` | NOT NULL DEFAULT `true` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, id)`, `(restaurant_id, table_number)`
- **RLS**: YES (ENABLED + FORCED).

### `qr_codes`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `table_id` | `UUID` | NOT NULL | Composite FK -> `tables(restaurant_id, id)` |
| `token` | `TEXT` | UNIQUE, NOT NULL | 128-bit random URL-safe token |
| `status` | `ENUM` | NOT NULL DEFAULT `'ACTIVE'` | `ACTIVE`, `REVOKED` |
| `created_by` | `UUID` | NOT NULL, FK -> `users(id)` | Must be Tycoo user |
| `revoked_at` | `TIMESTAMPTZ` | NULLABLE | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, id)`. **Partial Unique Index**: `(restaurant_id, table_id) WHERE status = 'ACTIVE'` (at most 1 active QR per table).
- **Indexes**: `(token) WHERE status = 'ACTIVE'`.
- **RLS**: YES (ENABLED + FORCED).

### `menu_categories`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `name_en` | `TEXT` | NOT NULL | |
| `name_ta` | `TEXT` | NOT NULL DEFAULT `''` | |
| `sort_order` | `INTEGER` | NOT NULL DEFAULT `0` | |
| `is_active` | `BOOLEAN` | NOT NULL DEFAULT `true` | |
- **Unique**: `(restaurant_id, id)`
- **RLS**: YES (ENABLED + FORCED).

### `menu_items`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `category_id` | `UUID` | NOT NULL | Composite FK -> `menu_categories(restaurant_id, id)` |
| `library_dish_id` | `UUID` | NULLABLE, FK -> `library_dishes(id)` | Optional link to Tycoo library |
| `name_en` | `TEXT` | NOT NULL | |
| `name_ta` | `TEXT` | NOT NULL DEFAULT `''` | |
| `description_en` | `TEXT` | NOT NULL DEFAULT `''` | |
| `description_ta` | `TEXT` | NOT NULL DEFAULT `''` | |
| `dietary_type` | `ENUM` | NOT NULL | `VEG`, `NON_VEG`, `EGG` |
| `meal_tags` | `TEXT[]` | NOT NULL | `BREAKFAST`, `LUNCH`, `DINNER`, `ALL_DAY` |
| `price_paise` | `INTEGER` | NOT NULL | `CHECK (price_paise >= 0)` |
| `photo_key` | `TEXT` | NULLABLE | Object storage key resolved via storage interface |
| `is_sold_out` | `BOOLEAN` | NOT NULL DEFAULT `false` | |
| `is_active` | `BOOLEAN` | NOT NULL DEFAULT `true` | |
| `sort_order` | `INTEGER` | NOT NULL DEFAULT `0` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, id)`
- **Indexes**: `(restaurant_id, category_id, sort_order)`, `(restaurant_id, is_active, is_sold_out)`
- **RLS**: YES (ENABLED + FORCED).

### `visits`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `table_id` | `UUID` | NOT NULL | Composite FK -> `tables(restaurant_id, id)` |
| `status` | `ENUM` | NOT NULL DEFAULT `'OPEN'` | `OPEN`, `CLOSED` |
| `opened_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `closed_at` | `TIMESTAMPTZ` | NULLABLE | |
- **Unique**: `(restaurant_id, id)`
- **Partial Unique Index**: `UNIQUE (restaurant_id, table_id) WHERE status = 'OPEN'` (**enforces at most 1 open visit per table**).
- **RLS**: YES (ENABLED + FORCED).

### `dining_groups`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `visit_id` | `UUID` | NOT NULL | Composite FK -> `visits(restaurant_id, id)` |
| `group_number` | `INTEGER` | NOT NULL | Sequential within visit (1, 2, ...) |
| `join_code` | `CHAR(4)` | NOT NULL | 4-digit code shown on member phones |
| `status` | `ENUM` | NOT NULL DEFAULT `'OPEN'` | `OPEN`, `CLOSED` |
| `opened_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `closed_at` | `TIMESTAMPTZ` | NULLABLE | |
- **Unique**: `(restaurant_id, id)`, `(restaurant_id, visit_id, group_number)`
- **Indexes**: `(restaurant_id, visit_id, status)`
- **RLS**: YES (ENABLED + FORCED).

### `guest_sessions`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `dining_group_id` | `UUID` | NOT NULL | Composite FK -> `dining_groups(restaurant_id, id)` |
| `session_token_hash` | `TEXT` | UNIQUE, NOT NULL | SHA-256 hash of `tycoo_guest` cookie |
| `presence_verified_at` | `TIMESTAMPTZ` | NULLABLE | Set via GPS or counter code |
| `presence_method` | `ENUM` | NULLABLE | `GEOFENCE`, `COUNTER_CODE` |
| `is_active` | `BOOLEAN` | NOT NULL DEFAULT `true` | Set `false` when group bill closes |
| `last_seen_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, id)`
- **Indexes**: `(session_token_hash)`, `(restaurant_id, dining_group_id, is_active)`
- **RLS**: YES (ENABLED + FORCED).

### `cart_items`
Private per-guest cart before order submission.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `guest_session_id` | `UUID` | NOT NULL | Composite FK -> `guest_sessions(restaurant_id, id)` |
| `menu_item_id` | `UUID` | NOT NULL | Composite FK -> `menu_items(restaurant_id, id)` |
| `quantity` | `INTEGER` | NOT NULL | `CHECK (quantity > 0)` |
| `notes` | `TEXT` | NOT NULL DEFAULT `''` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, guest_session_id, menu_item_id)`
- **RLS**: YES (ENABLED + FORCED).

### `orders`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `dining_group_id` | `UUID` | NOT NULL | Composite FK -> `dining_groups(restaurant_id, id)` |
| `guest_session_id` | `UUID` | NOT NULL | Composite FK -> `guest_sessions(restaurant_id, id)` |
| `order_number` | `INTEGER` | NOT NULL | Daily/per-restaurant sequential KOT number |
| `idempotency_key` | `TEXT` | NOT NULL | Client-generated UUID |
| `status` | `ENUM` | NOT NULL DEFAULT `'PLACED'` | `PLACED`, `PREPARING`, `READY`, `SERVED`, `CANCELLED` |
| `subtotal_paise` | `BIGINT` | NOT NULL | `CHECK >= 0` |
| `tax_total_paise` | `BIGINT` | NOT NULL | `CHECK >= 0` |
| `total_paise` | `BIGINT` | NOT NULL | `CHECK >= 0` |
| `placed_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `preparing_at` | `TIMESTAMPTZ` | NULLABLE | |
| `ready_at` | `TIMESTAMPTZ` | NULLABLE | |
| `served_at` | `TIMESTAMPTZ` | NULLABLE | |
- **Unique**: `(restaurant_id, id)`, `(restaurant_id, dining_group_id, idempotency_key)`
- **Indexes**: `(restaurant_id, status, placed_at)`, `(restaurant_id, dining_group_id)`
- **RLS**: YES (ENABLED + FORCED).

### `order_items`
Immutable price and tax snapshots at order time.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `order_id` | `UUID` | NOT NULL | Composite FK -> `orders(restaurant_id, id)` |
| `menu_item_id` | `UUID` | NOT NULL | Composite FK -> `menu_items(restaurant_id, id)` |
| `dish_name_en` | `TEXT` | NOT NULL | Snapshot |
| `dish_name_ta` | `TEXT` | NOT NULL | Snapshot |
| `dietary_type` | `ENUM` | NOT NULL | Snapshot |
| `quantity` | `INTEGER` | NOT NULL | `CHECK (quantity > 0)` |
| `unit_price_paise` | `INTEGER` | NOT NULL | Exact snapshot (`CHECK >= 0`) |
| `tax_rate_bps` | `INTEGER` | NOT NULL | Snapshot (e.g. `500` for 5%) |
| `tax_inclusive` | `BOOLEAN` | NOT NULL DEFAULT `false` | Snapshot of `billing.gst_mode` (`EXCLUSIVE` = false) |
| `line_subtotal_paise` | `BIGINT` | NOT NULL | `quantity * unit_price_paise` |
| `line_tax_paise` | `BIGINT` | NOT NULL | Computed integer paise |
| `notes` | `TEXT` | NOT NULL DEFAULT `''` | |
- **Unique**: `(restaurant_id, id)`
- **Indexes**: `(restaurant_id, order_id)`
- **RLS**: YES (ENABLED + FORCED).

### `bills`
One bill per `dining_groups` row.
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `dining_group_id` | `UUID` | NOT NULL | Composite FK -> `dining_groups(restaurant_id, id)` |
| `invoice_number` | `TEXT` | NULLABLE | Assigned on finalization/payment |
| `status` | `ENUM` | NOT NULL DEFAULT `'OPEN'` | `OPEN`, `BILL_REQUESTED`, `PAID_CLOSED`, `VOID` |
| `subtotal_paise` | `BIGINT` | NOT NULL DEFAULT `0` | Sum of active orders |
| `cgst_paise` | `BIGINT` | NOT NULL DEFAULT `0` | Half of GST |
| `sgst_paise` | `BIGINT` | NOT NULL DEFAULT `0` | Half of GST |
| `service_charge_paise` | `BIGINT` | NOT NULL DEFAULT `0` | `0` unless explicitly enabled & applied |
| `round_off_paise` | `INTEGER` | NOT NULL DEFAULT `0` | Signed nearest-rupee round-off (`-49..+50`) |
| `grand_total_paise` | `BIGINT` | NOT NULL DEFAULT `0` | `subtotal + cgst + sgst + service_charge + round_off` |
| `gstin_snapshot` | `TEXT` | NOT NULL DEFAULT `''` | Snapshot on close |
| `close_idempotency_key` | `TEXT` | NULLABLE | |
| `closed_by` | `UUID` | NULLABLE, FK -> `users(id)` | |
| `closed_at` | `TIMESTAMPTZ` | NULLABLE | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, id)`, `(restaurant_id, dining_group_id)` (1 bill per group), `(restaurant_id, invoice_number) WHERE invoice_number IS NOT NULL`.
- **RLS**: YES (ENABLED + FORCED).

### `payments`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `bill_id` | `UUID` | NOT NULL | Composite FK -> `bills(restaurant_id, id)` |
| `idempotency_key` | `TEXT` | NOT NULL | |
| `method` | `ENUM` | NOT NULL | `CASH`, `UPI`, `CARD`, `OTHER` |
| `amount_paise` | `BIGINT` | NOT NULL | `CHECK (amount_paise > 0)` |
| `reference` | `TEXT` | NOT NULL DEFAULT `''` | Optional UPI/card ref |
| `recorded_by` | `UUID` | NOT NULL, FK -> `users(id)` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
- **Unique**: `(restaurant_id, idempotency_key)`
- **Indexes**: `(restaurant_id, bill_id)`
- **RLS**: YES (ENABLED + FORCED).

### `waiter_calls`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `UUID` | PK | |
| `restaurant_id` | `UUID` | NOT NULL | |
| `table_id` | `UUID` | NOT NULL | Composite FK -> `tables(restaurant_id, id)` |
| `dining_group_id` | `UUID` | NOT NULL | Composite FK -> `dining_groups(restaurant_id, id)` |
| `call_type` | `ENUM` | NOT NULL | `CALL_WAITER`, `REQUEST_BILL`, `WATER`, `OTHER` |
| `status` | `ENUM` | NOT NULL DEFAULT `'OPEN'` | `OPEN`, `ACKNOWLEDGED`, `RESOLVED` |
| `acknowledged_by` | `UUID` | NULLABLE, FK -> `users(id)` | |
| `resolved_by` | `UUID` | NULLABLE, FK -> `users(id)` | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL DEFAULT `now()` | |
| `resolved_at` | `TIMESTAMPTZ` | NULLABLE | |
- **Indexes**: `(restaurant_id, status, created_at)`
- **RLS**: YES (ENABLED + FORCED).
