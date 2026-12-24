import { fail, ok } from "@/lib/api";
import { getPgRestaurantSettings } from "@/lib/pg-settings";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { getRawStore, withTenantContext } from "@/lib/store";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);

    if (process.env.DATABASE_URL) {
      const prisma = getPrisma();

      if (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT") {
        const pgRestaurants = await prisma.restaurant.findMany({
          orderBy: { createdAt: "asc" },
        });
        const restaurants = await Promise.all(
          pgRestaurants.map((r) =>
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
        const auditLogs = await prisma.auditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 30,
        });
        return ok({
          role: staff.role,
          restaurants,
          auditLogs: auditLogs.map((a) => ({
            ...a,
            createdAt: a.createdAt.toISOString(),
          })),
        });
      }

      const restaurantId = staff.restaurantId!;
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const restaurant = await tx.restaurant.findUniqueOrThrow({
            where: { id: restaurantId },
          });
          const [
            settings,
            categories,
            menuItems,
            closedBills,
            tableCount,
            openVisitCount,
            orderCount,
            auditLogs,
          ] = await Promise.all([
            getPgRestaurantSettings(tx, restaurantId, restaurant.nameEn),
            tx.menuCategory.findMany({
              where: { restaurantId, isActive: true },
              orderBy: { sortOrder: "asc" },
            }),
            tx.menuItem.findMany({
              where: { restaurantId, isActive: true },
              orderBy: { sortOrder: "asc" },
            }),
            tx.bill.findMany({
              where: { restaurantId, status: "PAID_CLOSED" },
              select: {
                grandTotalPaise: true,
                cgstPaise: true,
                sgstPaise: true,
              },
            }),
            tx.diningTable.count({ where: { restaurantId, isActive: true } }),
            tx.visit.count({ where: { restaurantId, status: "OPEN" } }),
            tx.order.count({ where: { restaurantId } }),
            tx.auditLog.findMany({
              where: { restaurantId },
              orderBy: { createdAt: "desc" },
              take: 30,
            }),
          ]);

          const totalRevenuePaise = closedBills.reduce(
            (s, b) => s + Number(b.grandTotalPaise),
            0
          );
          const totalGstPaise = closedBills.reduce(
            (s, b) => s + Number(b.cgstPaise) + Number(b.sgstPaise),
            0
          );

          return {
            role: staff.role,
            restaurant: {
              id: restaurant.id,
              nameEn: restaurant.nameEn,
              nameTa: restaurant.nameTa,
              gstin: settings.gstin,
              gstRateBps: settings.gstRateBps,
              gstInclusive: settings.gstInclusive,
              serviceChargeEnabled: settings.serviceChargeEnabled,
              counterCode: restaurant.dailyCounterCode,
            },
            stats: {
              tableCount,
              openVisitCount,
              orderCount,
              totalRevenuePaise,
              totalGstPaise,
            },
            categories,
            menuItems,
            auditLogs: auditLogs.map((a) => ({
              ...a,
              createdAt: a.createdAt.toISOString(),
            })),
          };
        })
      );
    }

    const db = getRawStore();

    if (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT") {
      const restaurants = db.restaurants.map((r) => ({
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
      }));
      return ok({
        role: staff.role,
        restaurants,
        auditLogs: db.auditLogs.slice(0, 30),
      });
    }

    const restaurantId = staff.restaurantId!;
    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const categories = ctx.db.categories.filter(
          (c) => c.restaurantId === ctx.restaurantId
        );
        const menuItems = ctx.db.menuItems.filter(
          (m) => m.restaurantId === ctx.restaurantId
        );
        const closedBills = ctx.db.bills.filter(
          (b) =>
            b.restaurantId === ctx.restaurantId && b.status === "PAID_CLOSED"
        );
        const totalRevenuePaise = closedBills.reduce(
          (s, b) => s + b.grandTotalPaise,
          0
        );
        const totalGstPaise = closedBills.reduce(
          (s, b) => s + b.cgstPaise + b.sgstPaise,
          0
        );
        const auditLogs = ctx.db.auditLogs
          .filter((a) => a.restaurantId === ctx.restaurantId)
          .slice(0, 30);

        return {
          role: staff.role,
          restaurant: {
            id: restaurant.id,
            nameEn: restaurant.nameEn,
            nameTa: restaurant.nameTa,
            gstin: restaurant.gstin,
            gstRateBps: restaurant.gstRateBps,
            gstInclusive: restaurant.gstInclusive,
            serviceChargeEnabled: restaurant.serviceChargeEnabled,
            counterCode: restaurant.counterCode,
          },
          stats: {
            tableCount: ctx.db.tables.filter(
              (t) => t.restaurantId === ctx.restaurantId && t.isActive
            ).length,
            openVisitCount: ctx.db.visits.filter(
              (v) => v.restaurantId === ctx.restaurantId && v.status === "OPEN"
            ).length,
            orderCount: ctx.db.orders.filter(
              (o) => o.restaurantId === ctx.restaurantId
            ).length,
            totalRevenuePaise,
            totalGstPaise,
          },
          categories,
          menuItems,
          auditLogs,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
