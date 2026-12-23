import { fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { getRawStore, withTenantContext } from "@/lib/store";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const db = getRawStore();

    if (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT") {
      const restaurants = db.restaurants.map((r) => ({
        id: r.id,
        nameEn: r.nameEn,
        nameTa: r.nameTa,
        slug: r.slug,
        status: r.status,
        gstin: r.gstin,
        gstRateBps: r.gstRateBps,
        serviceChargeEnabled: r.serviceChargeEnabled,
        counterCode: r.counterCode,
        tableCount: db.tables.filter(
          (t) => t.restaurantId === r.id && t.isActive
        ).length,
        openVisitCount: db.visits.filter(
          (v) => v.restaurantId === r.id && v.status === "OPEN"
        ).length,
        orderCount: db.orders.filter((o) => o.restaurantId === r.id).length,
      }));
      return ok({
        role: staff.role,
        restaurants,
        auditLogs: db.auditLogs.slice(0, 30),
      });
    }

    const restaurantId = staff.restaurantId!;
    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const categories = ctx.db.categories.filter(
          (c) => c.restaurantId === ctx.restaurantId
        );
        const menuItems = ctx.db.menuItems.filter(
          (m) => m.restaurantId === ctx.restaurantId
        );
        const closedBills = ctx.db.bills.filter(
          (b) =>
            b.restaurantId === ctx.restaurantId && b.status === "PAID_CLOSED"
        );
        const totalRevenuePaise = closedBills.reduce(
          (s, b) => s + b.grandTotalPaise,
          0
        );
        const totalGstPaise = closedBills.reduce(
          (s, b) => s + b.cgstPaise + b.sgstPaise,
          0
        );
        const auditLogs = ctx.db.auditLogs
          .filter((a) => a.restaurantId === ctx.restaurantId)
          .slice(0, 30);

        return {
          role: staff.role,
          restaurant: {
            id: restaurant.id,
            nameEn: restaurant.nameEn,
            nameTa: restaurant.nameTa,
            gstin: restaurant.gstin,
            gstRateBps: restaurant.gstRateBps,
            gstInclusive: restaurant.gstInclusive,
            serviceChargeEnabled: restaurant.serviceChargeEnabled,
            counterCode: restaurant.counterCode,
          },
          stats: {
            tableCount: ctx.db.tables.filter(
              (t) => t.restaurantId === ctx.restaurantId && t.isActive
            ).length,
            openVisitCount: ctx.db.visits.filter(
              (v) => v.restaurantId === ctx.restaurantId && v.status === "OPEN"
            ).length,
            orderCount: ctx.db.orders.filter(
              (o) => o.restaurantId === ctx.restaurantId
            ).length,
            totalRevenuePaise,
            totalGstPaise,
          },
          categories,
          menuItems,
          auditLogs,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
