import { AppError, fail, ok } from "@/lib/api";
import { updateWaiterCallSchema } from "@/lib/contracts";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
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
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateWaiterCallSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid call status.", 400);
    }

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const call = await tx.waiterCall.findFirst({
            where: { restaurantId, id },
          });
          if (!call) {
            throw new AppError("NOT_FOUND", "Waiter call not found.", 404);
          }
          const updated = await tx.waiterCall.update({
            where: { id: call.id },
            data: {
              status: parsed.data.status,
              ...(parsed.data.status === "ACKNOWLEDGED"
                ? { acknowledgedBy: staff.userId }
                : {}),
              ...(parsed.data.status === "RESOLVED"
                ? { resolvedBy: staff.userId, resolvedAt: new Date() }
                : {}),
            },
          });
          return updated;
        })
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const call = ctx.db.waiterCalls.find(
          (c) => c.restaurantId === ctx.restaurantId && c.id === id
        );
        if (!call) {
          throw new AppError("NOT_FOUND", "Waiter call not found.", 404);
        }
        call.status = parsed.data.status;
        if (parsed.data.status === "ACKNOWLEDGED")
          call.acknowledgedBy = staff.userId;
        if (parsed.data.status === "RESOLVED") {
          call.resolvedBy = staff.userId;
          call.resolvedAt = new Date().toISOString();
        }
        ctx.emitEvent("waiter_call.updated", {
          callId: call.id,
          status: call.status,
        });
        return call;
      })
    );
  } catch (err) {
    return fail(err);
  }
}
