import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";

async function main() {
  // 1. Grant tycoo_app minimal table access for live RLS verification
  // (postgres owner bypasses RLS by default; testing under SET LOCAL ROLE tycoo_app proves real FORCE RLS!)
  await prisma.$executeRawUnsafe("GRANT USAGE ON SCHEMA public TO tycoo_app");
  await prisma.$executeRawUnsafe("GRANT tycoo_app TO postgres");
  await prisma.$executeRawUnsafe(
    "GRANT SELECT, INSERT, UPDATE, DELETE ON tables, qr_codes, menu_categories, menu_items, visits, dining_groups, guest_sessions, cart_items, orders, order_items, bills, payments, waiter_calls, outbox_events, restaurant_settings TO tycoo_app"
  );

  // 2. Test Tenant A isolation under non-superuser tycoo_app role
  const tenantATables = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL ROLE tycoo_app");
    await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${TENANT_A}, true)`;
    return tx.diningTable.findMany();
  });

  const tenantBTables = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL ROLE tycoo_app");
    await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${TENANT_B}, true)`;
    return tx.diningTable.findMany();
  });

  const unsetTables = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe("SET LOCAL ROLE tycoo_app");
    await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', '', true)`;
    return tx.diningTable.findMany();
  });

  if (tenantATables.length !== 6) {
    throw new Error(
      `Expected 6 tables for Tenant A, got ${tenantATables.length}`
    );
  }
  if (tenantBTables.length !== 4) {
    throw new Error(
      `Expected 4 tables for Tenant B, got ${tenantBTables.length}`
    );
  }
  if (unsetTables.length !== 0) {
    throw new Error(
      `FAIL-OPEN! Unset tenant context returned ${unsetTables.length} rows`
    );
  }

  // 3. Test cross-tenant FK rejection
  let fkBlocked = false;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE tycoo_app");
      await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${TENANT_A}, true)`;
      await tx.menuItem.create({
        data: {
          restaurantId: TENANT_A,
          categoryId: "33333333-3333-4333-8333-333333333302", // belongs to Tenant B!
          nameEn: "Cross-Tenant Hack",
          dietaryType: "VEG",
          mealTags: ["ALL_DAY"],
          pricePaise: 100,
        },
      });
    });
  } catch {
    fkBlocked = true;
  }
  if (!fkBlocked) {
    throw new Error("Cross-tenant composite FK did NOT block insert!");
  }

  // 4. Test single-open-visit-per-table partial unique index
  const t1 = tenantATables[0];
  let duplicateVisitBlocked = false;
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL ROLE tycoo_app");
      await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${TENANT_A}, true)`;
      await tx.visit.create({
        data: { restaurantId: TENANT_A, tableId: t1.id, status: "OPEN" },
      });
      await tx.visit.create({
        data: { restaurantId: TENANT_A, tableId: t1.id, status: "OPEN" },
      });
    });
  } catch {
    duplicateVisitBlocked = true;
  }
  if (!duplicateVisitBlocked) {
    throw new Error(
      "Partial unique index visits_one_open_per_table did NOT block duplicate OPEN visit!"
    );
  }

  console.log("LIVE_RLS_TESTS_PASSED:", {
    tenantATables: tenantATables.length,
    tenantBTables: tenantBTables.length,
    unsetContextRows: unsetTables.length,
    crossTenantFkBlocked: fkBlocked,
    duplicateOpenVisitBlocked: duplicateVisitBlocked,
  });
}

main()
  .catch((err) => {
    console.error("LIVE_RLS_TEST_FAILED:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
