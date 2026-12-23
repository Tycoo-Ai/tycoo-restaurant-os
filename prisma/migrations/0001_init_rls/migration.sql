-- Tycoo AI Restaurant OS — Mandatory Multi-Tenant Isolation Migration
-- Enforces: non-superuser DB role, composite foreign keys (restaurant_id, id),
-- partial unique indexes, and ENABLE + FORCE ROW LEVEL SECURITY.

-- 1. Non-superuser, non-owner, NOBYPASSRLS application role
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tycoo_app') THEN
    CREATE ROLE tycoo_app LOGIN PASSWORD 'CHANGE_ME_VIA_ENV' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END $$;

-- 2. Partial unique indexes (Prisma cannot declare these)
CREATE UNIQUE INDEX IF NOT EXISTS visits_one_open_per_table
  ON visits (restaurant_id, table_id)
  WHERE status = 'OPEN';

CREATE UNIQUE INDEX IF NOT EXISTS qr_codes_one_active_per_table
  ON qr_codes (restaurant_id, table_id)
  WHERE status = 'ACTIVE';

CREATE UNIQUE INDEX IF NOT EXISTS bills_unique_invoice_number
  ON bills (restaurant_id, invoice_number)
  WHERE invoice_number IS NOT NULL;

-- 3. Composite foreign keys so two restaurants can never link rows
ALTER TABLE qr_codes
  ADD CONSTRAINT fk_qr_table_tenant
  FOREIGN KEY (restaurant_id, table_id) REFERENCES tables (restaurant_id, id);

ALTER TABLE menu_items
  ADD CONSTRAINT fk_menu_item_category_tenant
  FOREIGN KEY (restaurant_id, category_id) REFERENCES menu_categories (restaurant_id, id);

ALTER TABLE visits
  ADD CONSTRAINT fk_visit_table_tenant
  FOREIGN KEY (restaurant_id, table_id) REFERENCES tables (restaurant_id, id);

ALTER TABLE dining_groups
  ADD CONSTRAINT fk_group_visit_tenant
  FOREIGN KEY (restaurant_id, visit_id) REFERENCES visits (restaurant_id, id);

ALTER TABLE guest_sessions
  ADD CONSTRAINT fk_session_group_tenant
  FOREIGN KEY (restaurant_id, dining_group_id) REFERENCES dining_groups (restaurant_id, id);

ALTER TABLE cart_items
  ADD CONSTRAINT fk_cart_session_tenant
  FOREIGN KEY (restaurant_id, guest_session_id) REFERENCES guest_sessions (restaurant_id, id),
  ADD CONSTRAINT fk_cart_menu_item_tenant
  FOREIGN KEY (restaurant_id, menu_item_id) REFERENCES menu_items (restaurant_id, id);

ALTER TABLE orders
  ADD CONSTRAINT fk_order_group_tenant
  FOREIGN KEY (restaurant_id, dining_group_id) REFERENCES dining_groups (restaurant_id, id),
  ADD CONSTRAINT fk_order_session_tenant
  FOREIGN KEY (restaurant_id, guest_session_id) REFERENCES guest_sessions (restaurant_id, id);

ALTER TABLE order_items
  ADD CONSTRAINT fk_order_item_order_tenant
  FOREIGN KEY (restaurant_id, order_id) REFERENCES orders (restaurant_id, id),
  ADD CONSTRAINT fk_order_item_menu_tenant
  FOREIGN KEY (restaurant_id, menu_item_id) REFERENCES menu_items (restaurant_id, id);

ALTER TABLE bills
  ADD CONSTRAINT fk_bill_group_tenant
  FOREIGN KEY (restaurant_id, dining_group_id) REFERENCES dining_groups (restaurant_id, id);

ALTER TABLE payments
  ADD CONSTRAINT fk_payment_bill_tenant
  FOREIGN KEY (restaurant_id, bill_id) REFERENCES bills (restaurant_id, id);

ALTER TABLE waiter_calls
  ADD CONSTRAINT fk_waiter_call_table_tenant
  FOREIGN KEY (restaurant_id, table_id) REFERENCES tables (restaurant_id, id),
  ADD CONSTRAINT fk_waiter_call_group_tenant
  FOREIGN KEY (restaurant_id, dining_group_id) REFERENCES dining_groups (restaurant_id, id);

-- 4. ENABLE + FORCE ROW LEVEL SECURITY on every restaurant-owned table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'restaurant_settings',
    'tables',
    'qr_codes',
    'menu_categories',
    'menu_items',
    'visits',
    'dining_groups',
    'guest_sessions',
    'cart_items',
    'orders',
    'order_items',
    'bills',
    'payments',
    'waiter_calls',
    'outbox_events'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (restaurant_id = NULLIF(current_setting(''app.current_restaurant_id'', true), '''')::uuid) WITH CHECK (restaurant_id = NULLIF(current_setting(''app.current_restaurant_id'', true), '''')::uuid)',
      tbl
    );
  END LOOP;
END $$;

-- 5. Append-only audit logs (tycoo_app cannot UPDATE or DELETE)
GRANT SELECT, INSERT ON audit_logs TO tycoo_app;
REVOKE UPDATE, DELETE ON audit_logs FROM tycoo_app;
