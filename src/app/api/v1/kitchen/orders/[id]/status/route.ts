import { AppError, fail, ok } from "@/lib/api";
import { updateOrderStatusSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const staff = await requireStaffRoles([
      "KITCHEN",
      "WAITER",
      "RESTAURANT_ADMIN",
      "CASHIER",
      "TYCOO_OWNER",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateOrderStatusSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid status update.", 400);
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const order = ctx.db.orders.find(
          (o) => o.restaurantId === ctx.restaurantId && o.id === id
        );
        if (!order) {
          throw new AppError("NOT_FOUND", "Order not found.", 404);
        }

        const prev = order.status;
        order.status = parsed.data.status;
        const now = new Date().toISOString();
        if (parsed.data.status === "PREPARING") order.preparingAt = now;
        if (parsed.data.status === "READY") order.readyAt = now;
        if (parsed.data.status === "SERVED") order.servedAt = now;

        ctx.emitEvent("order.updated", {
          orderId: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
        });

        if (parsed.data.status === "CANCELLED") {
          ctx.appendAudit({
            actorUserId: staff.userId,
            actorRole: staff.role,
            action: "ORDER_CANCELLED",
            entityType: "order",
            entityId: order.id,
            oldValue: { status: prev },
            newValue: { status: order.status },
          });
        }

        return order;
      })
    );
  } catch (err) {
    return fail(err);
  }
}
