import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { hashPassword } from "@/lib/crypto";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const patchStaffSchema = z.object({
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6).max(80).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const isTycoo =
      actor.role === "TYCOO_OWNER" || actor.role === "TYCOO_SUPPORT";
    const restaurantId =
      actor.restaurantId ??
      (isTycoo ? "11111111-1111-4111-8111-111111111111" : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid staff update payload.",
        400
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const user = ctx.db.users.find(
          (u) => u.id === id && (isTycoo || u.restaurantId === ctx.restaurantId)
        );
        if (!user) {
          throw new AppError("NOT_FOUND", "Staff member not found.", 404);
        }
        if (user.role === "TYCOO_OWNER") {
          throw new AppError(
            "FORBIDDEN",
            "Cannot modify Tycoo Owner account here.",
            403
          );
        }

        const prevActive = user.isActive;
        if (parsed.data.isActive !== undefined) {
          user.isActive = parsed.data.isActive;
        }
        if (parsed.data.newPassword) {
          user.passwordHash = hashPassword(parsed.data.newPassword);
        }

        ctx.appendAudit({
          actorUserId: actor.userId,
          actorRole: actor.role,
          action: parsed.data.newPassword
            ? "STAFF_PASSWORD_RESET"
            : user.isActive
              ? "STAFF_ACTIVATED"
              : "STAFF_DEACTIVATED",
          entityType: "user",
          entityId: user.id,
          oldValue: { isActive: prevActive },
          newValue: {
            isActive: user.isActive,
            passwordReset: Boolean(parsed.data.newPassword),
          },
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
