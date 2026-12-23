import { NextResponse } from "next/server";
import { AppError, fail } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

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
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    const csv = withTenantContext(restaurantId, (ctx) => {
      const header =
        "OrderNumber,Table,Group,Status,SubtotalPaise,TaxPaise,TotalPaise,PlacedAt";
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
