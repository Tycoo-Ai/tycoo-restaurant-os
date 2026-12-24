import { AppError, fail, ok } from "@/lib/api";
import { generate4DigitCode } from "@/lib/crypto";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

export async function POST() {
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
        ? DEFAULT_RESTAURANT_ID
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const restaurant = await tx.restaurant.findUniqueOrThrow({
            where: { id: restaurantId },
          });
          const prev = restaurant.dailyCounterCode;
          let next = generate4DigitCode();
          if (next === prev)
            next = String((Number(next) + 1) % 10000).padStart(4, "0");

          const updated = await tx.restaurant.update({
            where: { id: restaurantId },
            data: {
              dailyCounterCode: next,
              dailyCounterCodeDate: new Date(),
            },
          });
          await tx.auditLog.create({
            data: {
              restaurantId,
              actorUserId: staff.userId,
              actorRole: staff.role,
              action: "COUNTER_CODE_REGENERATED",
              entityType: "restaurant",
              entityId: restaurantId,
              oldValue: { counterCode: prev },
              newValue: { counterCode: next },
            },
          });
          return {
            counterCode: updated.dailyCounterCode,
            rotatedAt: updated.dailyCounterCodeDate.toISOString(),
          };
        })
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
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
