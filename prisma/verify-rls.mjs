import { PrismaClient } from "@prisma/client";

const p = new PrismaClient();
try {
  const rls = await p.$queryRawUnsafe(
    "SELECT c.relname AS tablename, c.relrowsecurity AS rls_enabled, c.relforcerowsecurity AS rls_forced FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind = 'r' ORDER BY c.relname"
  );
  const role = await p.$queryRawUnsafe(
    "SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'tycoo_app'"
  );
  const idx = await p.$queryRawUnsafe(
    "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN ('visits_one_open_per_table','qr_codes_one_active_per_table','bills_unique_invoice_number') ORDER BY indexname"
  );
  console.log("TABLES:", rls.length);
  console.log(
    "RLS_FORCED_COUNT:",
    rls.filter((r) => r.rls_enabled && r.rls_forced).length
  );
  console.log(
    "RLS_FORCED_TABLES:",
    rls
      .filter((r) => r.rls_forced)
      .map((r) => r.tablename)
      .join(", ")
  );
  console.log("TYCOO_APP_ROLE:", JSON.stringify(role));
  console.log("PARTIAL_INDEXES:", idx.map((i) => i.indexname).join(", "));
} finally {
  await p.$disconnect();
}
