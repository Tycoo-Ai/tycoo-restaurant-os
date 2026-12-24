import { NextResponse } from "next/server";
import { AppError, fail } from "@/lib/api";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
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

    const header =
      "OrderNumber,Table,Group,Status,SubtotalPaise,TaxPaise,TotalPaise,PlacedAt";

    const csv = process.env.DATABASE_URL
      ? await withPgTenantContext(restaurantId, async (tx) => {
          const [orders, groups, visits, tables] = await Promise.all([
            tx.order.findMany({
              where: { restaurantId },
              orderBy: { placedAt: "desc" },
            }),
            tx.diningGroup.findMany({ where: { restaurantId } }),
            tx.visit.findMany({ where: { restaurantId } }),
            tx.diningTable.findMany({ where: { restaurantId } }),
          ]);
          const groupMap = new Map(groups.map((g) => [g.id, g]));
          const visitMap = new Map(visits.map((v) => [v.id, v]));
          const tableMap = new Map(tables.map((t) => [t.id, t]));

          const rows = orders.map((o) => {
            const g = groupMap.get(o.diningGroupId);
            const v = g ? visitMap.get(g.visitId) : undefined;
            const t = v ? tableMap.get(v.tableId) : undefined;
            return [
              o.orderNumber,
              t?.tableNumber ?? 0,
              g?.groupNumber ?? 1,
              o.status,
              Number(o.subtotalPaise),
              Number(o.taxTotalPaise),
              Number(o.totalPaise),
              o.placedAt.toISOString(),
            ].join(",");
          });
          return [header, ...rows].join("\n");
        })
      : withTenantContext(restaurantId, (ctx) => {
          const rows = ctx.db.orders
            .filter((o) => o.restaurantId === ctx.restaurantId)
            .map((o) =>
              [
                o.orderNumber,
                o.tableNumber,
                o.groupNumber,
                o.status,
                o.subtotalPaise,
                o.taxTotalPaise,
                o.totalPaise,
                o.placedAt,
              ].join(",")
            );
          return [header, ...rows].join("\n");
        });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="tycoo-dining-orders.csv"',
      },
    });
  } catch (err) {
    return fail(err);
  }
}
