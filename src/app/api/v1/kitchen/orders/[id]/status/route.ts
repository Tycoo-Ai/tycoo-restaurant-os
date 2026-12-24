import { AppError, fail, ok } from "@/lib/api";
import { updateOrderStatusSchema } from "@/lib/contracts";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";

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

    const updated = await withPgTenantContext(restaurantId, async (tx) => {
      const order = await tx.order.findFirst({ where: { restaurantId, id } });
      if (!order) {
        throw new AppError("NOT_FOUND", "Order not found.", 404);
      }

      const now = new Date();
      const next = await tx.order.update({
        where: { restaurantId_id: { restaurantId, id } },
        data: {
          status: parsed.data.status,
          ...(parsed.data.status === "PREPARING" ? { preparingAt: now } : {}),
          ...(parsed.data.status === "READY" ? { readyAt: now } : {}),
          ...(parsed.data.status === "SERVED" ? { servedAt: now } : {}),
        },
      });

      await tx.outboxEvent.create({
        data: {
          restaurantId,
          eventType: "order.updated",
          payload: { orderId: next.id, status: next.status },
        },
      });

      return {
        id: next.id,
        orderNumber: next.orderNumber,
        status: next.status,
        prevStatus: order.status,
      };
    });

    if (parsed.data.status === "CANCELLED") {
      await getPrisma().auditLog.create({
        data: {
          restaurantId,
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "ORDER_CANCELLED",
          entityType: "order",
          entityId: id,
          oldValue: { status: updated.prevStatus },
          newValue: { status: updated.status },
        },
      });
    }

    return ok(updated);
  } catch (err) {
    return fail(err);
  }
}
