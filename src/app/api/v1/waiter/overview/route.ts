import { AppError, fail, ok } from "@/lib/api";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "WAITER",
      "RESTAURANT_ADMIN",
      "CASHIER",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT"
        ? DEFAULT_RESTAURANT_ID
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const [
            restaurant,
            tables,
            openVisits,
            openGroups,
            calls,
            readyOrders,
            orderItems,
          ] = await Promise.all([
            tx.restaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
            tx.diningTable.findMany({
              where: { restaurantId, isActive: true },
              orderBy: { tableNumber: "asc" },
            }),
            tx.visit.findMany({
              where: { restaurantId, status: "OPEN" },
            }),
            tx.diningGroup.findMany({
              where: { restaurantId, status: "OPEN" },
            }),
            tx.waiterCall.findMany({
              where: { restaurantId, status: { not: "RESOLVED" } },
              orderBy: { createdAt: "desc" },
            }),
            tx.order.findMany({
              where: { restaurantId, status: "READY" },
              orderBy: { placedAt: "asc" },
            }),
            tx.orderItem.findMany({ where: { restaurantId } }),
          ]);

          const tableMap = new Map(tables.map((t) => [t.id, t]));
          const openVisitByTable = new Map(
            openVisits.map((v) => [v.tableId, v])
          );
          const groupMap = new Map(openGroups.map((g) => [g.id, g]));
          const itemsByOrder = new Map<string, typeof orderItems>();
          for (const it of orderItems) {
            const list = itemsByOrder.get(it.orderId) ?? [];
            list.push(it);
            itemsByOrder.set(it.orderId, list);
          }

          return {
            counterCode: restaurant.dailyCounterCode,
            tables: tables.map((t) => {
              const visit = openVisitByTable.get(t.id);
              const gCount = visit
                ? openGroups.filter((g) => g.visitId === visit.id).length
                : 0;
              return {
                id: t.id,
                restaurantId: t.restaurantId,
                tableNumber: t.tableNumber,
                label: t.label,
                capacity: t.capacity,
                isActive: t.isActive,
                occupied: Boolean(visit),
                openGroupCount: gCount,
              };
            }),
            calls: calls.map((c) => {
              const t = tableMap.get(c.tableId);
              const g = groupMap.get(c.diningGroupId);
              return {
                id: c.id,
                restaurantId: c.restaurantId,
                diningGroupId: c.diningGroupId,
                tableNumber: t?.tableNumber ?? 0,
                groupNumber: g?.groupNumber ?? 1,
                callType: c.callType,
                status: c.status,
                createdAt: c.createdAt.toISOString(),
              };
            }),
            readyOrders: readyOrders.map((o) => {
              const g = groupMap.get(o.diningGroupId);
              const v = g ? openVisits.find((vv) => vv.id === g.visitId) : null;
              const t = v ? tableMap.get(v.tableId) : null;
              return {
                id: o.id,
                orderNumber: o.orderNumber,
                tableNumber: t?.tableNumber ?? 0,
                groupNumber: g?.groupNumber ?? 1,
                status: o.status,
                totalPaise: Number(o.totalPaise),
                placedAt: o.placedAt.toISOString(),
                items: (itemsByOrder.get(o.id) ?? []).map((it) => ({
                  ...it,
                  lineSubtotalPaise: Number(it.lineSubtotalPaise),
                  lineTaxPaise: Number(it.lineTaxPaise),
                })),
              };
            }),
          };
        })
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const tables = ctx.db.tables
          .filter((t) => t.restaurantId === ctx.restaurantId && t.isActive)
          .map((t) => {
            const openVisit = ctx.db.visits.find(
              (v) =>
                v.restaurantId === ctx.restaurantId &&
                v.tableId === t.id &&
                v.status === "OPEN"
            );
            const openGroups = openVisit
              ? ctx.db.diningGroups.filter(
                  (g) =>
                    g.restaurantId === ctx.restaurantId &&
                    g.visitId === openVisit.id &&
                    g.status === "OPEN"
                )
              : [];
            return {
              ...t,
              occupied: Boolean(openVisit),
              openGroupCount: openGroups.length,
            };
          });

        const calls = ctx.db.waiterCalls.filter(
          (c) => c.restaurantId === ctx.restaurantId && c.status !== "RESOLVED"
        );
        const readyOrders = ctx.db.orders.filter(
          (o) => o.restaurantId === ctx.restaurantId && o.status === "READY"
        );

        return {
          counterCode: restaurant.counterCode,
          tables,
          calls,
          readyOrders,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
