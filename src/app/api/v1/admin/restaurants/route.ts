import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { getRawStore, withTenantContext } from "@/lib/store";

const statusSchema = z.object({
  restaurantId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export async function GET() {
  try {
    await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const db = getRawStore();
    return ok({
      restaurants: db.restaurants.map((r) => ({
        id: r.id,
        nameEn: r.nameEn,
        nameTa: r.nameTa,
        slug: r.slug,
        status: r.status,
        gstin: r.gstin,
        gstRateBps: r.gstRateBps,
        serviceChargeEnabled: r.serviceChargeEnabled,
        counterCode: r.counterCode,
        tableCount: db.tables.filter(
          (t) => t.restaurantId === r.id && t.isActive
        ).length,
        openVisitCount: db.visits.filter(
          (v) => v.restaurantId === r.id && v.status === "OPEN"
        ).length,
        orderCount: db.orders.filter((o) => o.restaurantId === r.id).length,
      })),
    });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const staff = await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const body = await req.json();
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid restaurant status update.",
        400
      );
    }

    return ok(
      withTenantContext(parsed.data.restaurantId, (ctx) => {
        const rest = ctx.getRestaurant();
        const prev = rest.status;
        rest.status = parsed.data.status;
        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action:
            parsed.data.status === "SUSPENDED"
              ? "RESTAURANT_SUSPENDED"
              : "RESTAURANT_ACTIVATED",
          entityType: "restaurant",
          entityId: rest.id,
          oldValue: { status: prev },
          newValue: { status: rest.status },
        });
        return { id: rest.id, status: rest.status };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
