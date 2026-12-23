import { AppError, fail, ok } from "@/lib/api";
import { generate4DigitCode } from "@/lib/crypto";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function POST() {
  try {
    const staff = await requireStaffRoles([
      "CASHIER",
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    if (!staff.restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    return ok(
      withTenantContext(staff.restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const prev = restaurant.counterCode;
        let next = generate4DigitCode();
        if (next === prev)
          next = String((Number(next) + 1) % 10000).padStart(4, "0");
        restaurant.counterCode = next;
        restaurant.counterCodeRotatedAt = new Date().toISOString();

        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "COUNTER_CODE_REGENERATED",
          entityType: "restaurant",
          entityId: restaurant.id,
          oldValue: { counterCode: prev },
          newValue: { counterCode: next },
        });

        return {
          counterCode: next,
          rotatedAt: restaurant.counterCodeRotatedAt,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
