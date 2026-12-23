import { AppError, fail, ok } from "@/lib/api";
import { updateWaiterCallSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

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
    ]);
    if (!staff.restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateWaiterCallSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid call status.", 400);
    }

    return ok(
      withTenantContext(staff.restaurantId, (ctx) => {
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
