import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ billId: string }> }
) {
  try {
    const staff = await requireStaffRoles([
      "CASHIER",
      "RESTAURANT_ADMIN",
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

    const { billId } = await context.params;
    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const bill = ctx.db.bills.find(
          (b) => b.restaurantId === ctx.restaurantId && b.id === billId
        );
        if (!bill) {
          throw new AppError("NOT_FOUND", "Invoice not found.", 404);
        }
        const group = ctx.db.diningGroups.find(
          (g) => g.id === bill.diningGroupId
        );
        const visit = group
          ? ctx.db.visits.find((v) => v.id === group.visitId)
          : undefined;
        const table = visit
          ? ctx.db.tables.find((t) => t.id === visit.tableId)
          : undefined;
        const orders = ctx.db.orders.filter(
          (o) =>
            o.restaurantId === ctx.restaurantId &&
            o.diningGroupId === bill.diningGroupId &&
            o.status !== "CANCELLED"
        );
        const payments = ctx.db.payments.filter(
          (p) => p.restaurantId === ctx.restaurantId && p.billId === bill.id
        );

        return {
          supplier: {
            brand: "Tycoo Dining",
            displayNameEn: restaurant.nameEn,
            displayNameTa: restaurant.nameTa,
            legalName: restaurant.legalName,
            address: restaurant.address,
            gstin: bill.gstinSnapshot || restaurant.gstin,
            fssaiNumber: restaurant.fssaiNumber,
            hsnSac: "996331",
            gstRateBps: restaurant.gstRateBps,
          },
          bill,
          tableNumber: table?.tableNumber ?? 0,
          groupNumber: group?.groupNumber ?? 1,
          items: orders.flatMap((o) => o.items),
          payments,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
