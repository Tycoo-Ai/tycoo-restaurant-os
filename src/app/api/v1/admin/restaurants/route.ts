import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { getPgRestaurantSettings } from "@/lib/pg-settings";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { getRawStore, withTenantContext } from "@/lib/store";

const statusSchema = z.object({
  restaurantId: z.string().min(1),
  status: z.enum(["ACTIVE", "SUSPENDED"]),
});

export async function GET() {
  try {
    await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);

    if (process.env.DATABASE_URL) {
      const prisma = getPrisma();
      const rows = await prisma.restaurant.findMany({
        orderBy: { createdAt: "asc" },
      });
      const restaurants = await Promise.all(
        rows.map((r) =>
          withPgTenantContext(r.id, async (tx) => {
            const [tableCount, openVisitCount, orderCount, settings] =
              await Promise.all([
                tx.diningTable.count({
                  where: { restaurantId: r.id, isActive: true },
                }),
                tx.visit.count({
                  where: { restaurantId: r.id, status: "OPEN" },
                }),
                tx.order.count({ where: { restaurantId: r.id } }),
                getPgRestaurantSettings(tx, r.id, r.nameEn),
              ]);
            return {
              id: r.id,
              nameEn: r.nameEn,
              nameTa: r.nameTa,
              slug: r.slug,
              status: r.status,
              gstin: settings.gstin,
              gstRateBps: settings.gstRateBps,
              serviceChargeEnabled: settings.serviceChargeEnabled,
              counterCode: r.dailyCounterCode,
              tableCount,
              openVisitCount,
              orderCount,
            };
          })
        )
      );
      return ok({ restaurants });
    }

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

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(parsed.data.restaurantId, async (tx) => {
          const rest = await tx.restaurant.findUnique({
            where: { id: parsed.data.restaurantId },
          });
          if (!rest) {
            throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
          }
          const updated = await tx.restaurant.update({
            where: { id: rest.id },
            data: { status: parsed.data.status },
          });
          await tx.auditLog.create({
            data: {
              restaurantId: rest.id,
              actorUserId: staff.userId,
              actorRole: staff.role,
              action:
                parsed.data.status === "SUSPENDED"
                  ? "RESTAURANT_SUSPENDED"
                  : "RESTAURANT_ACTIVATED",
              entityType: "restaurant",
              entityId: rest.id,
              oldValue: { status: rest.status },
              newValue: { status: updated.status },
            },
          });
          return { id: updated.id, status: updated.status };
        })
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
