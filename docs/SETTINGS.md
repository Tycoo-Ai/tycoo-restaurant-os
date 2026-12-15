# Tycoo AI Restaurant OS — Settings Catalog

All configurable behaviour lives in `platform_settings` (defaults) and `restaurant_settings` (per-restaurant overrides).
- **Resolution order**: `restaurant_settings[key]` if present, else `platform_settings[key]`.
- **Edit Permissions**: By default, `RESTAURANT_ADMIN` may edit dishes, prices, photos, meal timings (`menu.timings_*`), sold-out status, staff logins, and regenerate the daily counter code. **Tycoo-only** (`TYCOO_OWNER` / `TYCOO_SUPPORT`) by default: restaurant legal name, logo, GSTIN, tax & bill settings, ordering rules, QR codes, plan, and features. Tycoo can customize per restaurant which fields `RESTAURANT_ADMIN` may edit via `permissions.restaurant_admin_editable_fields`.
- **Audit**: Every create/update/reset of any setting writes an immutable `audit_logs` record with `old_value`, `new_value`, `actor_user_id`, `actor_role`, and timestamp.
- **Validation**: Every key is strictly typed and schema-validated before persistence.

---

## 1. Platform-Only Settings (`scope: platform`)
Edited only in the Tycoo Control Centre.

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `platform.brand_name` | `string` | `"Tycoo AI Restaurant OS"` | `TYCOO_OWNER` | Platform title shown on Tycoo login & footer. |
| `platform.default_language` | `string` (`en` \| `ta`) | `"en"` | `TYCOO_OWNER` | Default UI language when no preference is set. |
| `platform.sse_heartbeat_ms` | `integer` | `25000` | `TYCOO_OWNER` | Keep-alive interval for SSE streams. |
| `platform.poll_fallback_ms` | `integer` | `5000` | `TYCOO_OWNER` | Polling interval when SSE is unavailable. |
| `platform.join_code_max_attempts` | `integer` | `5` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Max failed 4-digit join code tries before temporary lockout. |
| `platform.join_code_lockout_minutes` | `integer` | `10` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Lockout duration after exceeding join code attempts. |
| `platform.counter_code_max_attempts` | `integer` | `5` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Max failed daily counter code tries before temporary lockout. |
| `platform.maintenance_mode` | `boolean` | `false` | `TYCOO_OWNER` | Global maintenance banner/lock. |

---

## 2. Restaurant Identity & Branding (`scope: restaurant` with platform fallback)
Edited from the Tycoo Control Centre (and optionally delegated fields if enabled).

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `restaurant.legal_name` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Registered legal entity name for GST invoices. |
| `restaurant.display_name_en` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Customer-facing English name. |
| `restaurant.display_name_ta` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Customer-facing Tamil name. |
| `restaurant.logo_url` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Restaurant logo URL (displayed on menu & QR card). |
| `restaurant.address_line1` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Street address for GST invoice & header. |
| `restaurant.address_line2` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | City, State, PIN code. |
| `restaurant.phone` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Contact phone printed on bill. |
| `restaurant.gstin` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | 15-character Indian GSTIN (regex-validated when non-empty). |
| `restaurant.fssai_number` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Optional FSSAI license number for bill footer. |

---

## 3. Tax, Billing & Service Charge (`scope: restaurant` with platform default)
Changes affect **new orders only**; existing orders keep their tax snapshots.

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `billing.gst_rate_bps` | `integer` | `500` (5%) | `TYCOO_OWNER`, `TYCOO_SUPPORT` | GST rate in basis points (`500` = 5% standalone without ITC; `1800` = 18% specified premises). |
| `billing.gst_mode` | `string` | `"EXCLUSIVE"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | `"EXCLUSIVE"` (added on menu price) or `"INCLUSIVE"`. |
| `billing.hsn_sac_code` | `string` | `"996331"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Default SAC code for restaurant dine-in services on GST invoice. |
| `billing.invoice_prefix` | `string` | `"INV"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Prefix for sequential GST invoice numbers. |
| `billing.round_to_nearest_rupee` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Round grand total to nearest 100 paise (1 INR) on final bill. |
| `billing.service_charge_enabled` | `boolean` | `false` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | **OFF by default.** Never auto-enabled or auto-applied. |
| `billing.service_charge_bps` | `integer` | `0` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Service charge in bps (only used if explicitly enabled & applied). |
| `billing.bill_header_en` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Optional custom bill header (EN). |
| `billing.bill_header_ta` | `string` | `""` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Optional custom bill header (TA). |
| `billing.bill_footer_en` | `string` | `"Thank you for dining with us!"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Custom bill footer (EN). |
| `billing.bill_footer_ta` | `string` | `"நன்றி! மீண்டும் வருக!"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Custom bill footer (TA). |

---

## 4. Meal Timings & Menu Behaviour (`scope: restaurant` with platform default)

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `menu.timings_breakfast` | `json` (`{start, end}`) | `{"start":"06:30","end":"11:00"}` | `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN` | Local time window for `BREAKFAST` dishes. |
| `menu.timings_lunch` | `json` (`{start, end}`) | `{"start":"11:30","end":"15:30"}` | `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN` | Local time window for `LUNCH` dishes. |
| `menu.timings_dinner` | `json` (`{start, end}`) | `{"start":"18:00","end":"23:00"}` | `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN` | Local time window for `DINNER` dishes. |
| `menu.out_of_window_behavior` | `string` | `"HIDE"` | `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN` | `"HIDE"` or `"SHOW_DISABLED"` for dishes outside current meal window. |
| `menu.show_sold_out_items` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT`, `RESTAURANT_ADMIN` | Show sold-out items greyed out (`true`) vs hide them (`false`). |

---

## 5. Ordering & Fake-Order Protection Rules (`scope: restaurant` with platform default)

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `ordering.require_presence_check` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Require geofence or daily counter code when placing an order (never at scan). |
| `ordering.geofence_radius_meters` | `integer` | `200` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Allowed distance from restaurant coordinates (50–1000m). |
| `ordering.allow_counter_code_fallback` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Allow daily counter code when browser GPS is unavailable/denied. |
| `ordering.counter_code_rollover_time` | `string` (`HH:MM`) | `"04:00"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Local time when the daily counter code rotates automatically. |
| `ordering.max_cart_items` | `integer` | `50` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Maximum total item quantity per order submission. |
| `ordering.allow_item_notes` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Allow customers to add kitchen notes per dish. |

---

## 6. QR Card Design (`scope: restaurant` with platform default)

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `qr.card_theme` | `string` | `"BLACK_YELLOW"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Visual template (`BLACK_YELLOW`, `WHITE_BLACK`). |
| `qr.show_logo_on_card` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Include restaurant logo above QR. |
| `qr.card_title_en` | `string` | `"Scan to Order"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | English headline on printable QR card. |
| `qr.card_title_ta` | `string` | `"ஆர்டர் செய்ய ஸ்கேன் செய்யவும்"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Tamil headline on printable QR card. |
| `qr.center_table_badge` | `boolean` | `true` | `TYCOO_OWNER` | Render table number badge in the centre of the QR code. |

---

## 7. Plan, Permissions, Feature Switches & Screen Labels (`scope: restaurant` with platform default)

| Key | Type | Default | Who May Edit | Description |
| :--- | :--- | :--- | :--- | :--- |
| `plan.tier` | `string` | `"STANDARD"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Restaurant subscription plan tier. |
| `permissions.restaurant_admin_editable_fields` | `json` (`string[]`) | `["menu.dishes","menu.prices","menu.photos","menu.timings","menu.sold_out","staff.logins","ordering.counter_code_regenerate"]` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Controls which fields/areas `RESTAURANT_ADMIN` may edit for this restaurant. |
| `features.enable_waiter_call` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Show "Call Waiter" action on customer screen. |
| `features.enable_bill_request` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Show "Request Bill" action on customer screen. |
| `features.enable_tamil` | `boolean` | `true` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Enable Tamil language toggle on customer menu. |
| `features.default_customer_lang` | `string` (`en` \| `ta`) | `"en"` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Initial language on customer QR scan. |
| `labels.customer_overrides_en` | `json` | `{}` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Key-value map of custom English UI labels. |
| `labels.customer_overrides_ta` | `json` | `{}` | `TYCOO_OWNER`, `TYCOO_SUPPORT` | Key-value map of custom Tamil UI labels. |
