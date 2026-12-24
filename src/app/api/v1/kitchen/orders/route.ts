import { AppError, fail, ok } from "@/lib/api";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "KITCHEN",
      "RESTAURANT_ADMIN",
      "CASHIER",
      "WAITER",
      "TYCOO_OWNER",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Select a restaurant context first.",
        400
      );
    }

    const data = await withPgTenantContext(restaurantId, async (tx) => {
      const [orders, menuItems, tables, groups, visits] = await Promise.all([
        tx.order.findMany({
          where: {
            restaurantId,
            status: { in: ["PLACED", "PREPARING", "READY"] },
          },
          orderBy: { placedAt: "asc" },
        }),
        tx.menuItem.findMany({
          where: { restaurantId, isActive: true },
          orderBy: { sortOrder: "asc" },
        }),
        tx.diningTable.findMany({ where: { restaurantId } }),
        tx.diningGroup.findMany({ where: { restaurantId } }),
        tx.visit.findMany({ where: { restaurantId } }),
      ]);

      const tableMap = new Map(tables.map((t) => [t.id, t.tableNumber]));
      const visitMap = new Map(visits.map((v) => [v.id, v.tableId]));
      const groupMap = new Map(groups.map((g) => [g.id, g]));

      const enriched = [];
      for (const o of orders) {
        const items = await tx.orderItem.findMany({
          where: { restaurantId, orderId: o.id },
        });
        const g = groupMap.get(o.diningGroupId);
        const tableId = g ? visitMap.get(g.visitId) : undefined;
        enriched.push({
          id: o.id,
          orderNumber: o.orderNumber,
          tableNumber: (tableId ? tableMap.get(tableId) : 0) ?? 0,
          groupNumber: g?.groupNumber ?? 1,
          status: o.status,
          placedAt: o.placedAt.toISOString(),
          items: items.map((it) => ({
            id: it.id,
            dishNameEn: it.dishNameEn,
            dishNameTa: it.dishNameTa,
            quantity: it.quantity,
            dietaryType: it.dietaryType,
            notes: it.notes,
          })),
        });
      }

      return { orders: enriched, menuItems };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
