import { AppError, fail, ok } from "@/lib/api";
import { calculateBillTotals } from "@/lib/money";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "CASHIER",
      "RESTAURANT_ADMIN",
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

    const restaurant = await getPrisma().restaurant.findUnique({
      where: { id: restaurantId },
    });
    if (!restaurant)
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);

    const data = await withPgTenantContext(restaurantId, async (tx) => {
      const [groups, visits, tables, bills, settings] = await Promise.all([
        tx.diningGroup.findMany({ where: { restaurantId, status: "OPEN" } }),
        tx.visit.findMany({ where: { restaurantId } }),
        tx.diningTable.findMany({ where: { restaurantId } }),
        tx.bill.findMany({ where: { restaurantId } }),
        tx.restaurantSetting.findMany({ where: { restaurantId } }),
      ]);

      const kv = new Map(settings.map((s) => [s.key, s.value]));
      const visitMap = new Map(visits.map((v) => [v.id, v.tableId]));
      const tableMap = new Map(tables.map((t) => [t.id, t.tableNumber]));
      const billByGroup = new Map(bills.map((b) => [b.diningGroupId, b]));

      const openGroups = [];
      for (const g of groups) {
        const orders = await tx.order.findMany({
          where: {
            restaurantId,
            diningGroupId: g.id,
            status: { not: "CANCELLED" },
          },
        });
        const subtotalPaise = orders.reduce(
          (s, o) => s + Number(o.subtotalPaise),
          0
        );
        const taxTotalPaise = orders.reduce(
          (s, o) => s + Number(o.taxTotalPaise),
          0
        );
        const totals = calculateBillTotals({
          subtotalPaise,
          taxTotalPaise,
          serviceChargeEnabled: Boolean(
            kv.get("billing.service_charge_enabled") ?? false
          ),
          serviceChargeBps: Number(kv.get("billing.service_charge_bps") ?? 0),
          roundToNearestRupee:
            kv.get("billing.round_to_nearest_rupee") !== false,
        });
        const tableId = visitMap.get(g.visitId);
        const bill = billByGroup.get(g.id);
        openGroups.push({
          diningGroupId: g.id,
          groupNumber: g.groupNumber,
          tableNumber: (tableId ? tableMap.get(tableId) : 0) ?? 0,
          joinCode: g.joinCode,
          billId: bill?.id ?? "",
          billStatus: bill?.status ?? "OPEN",
          ...totals,
        });
      }

      const closedBills = bills
        .filter((b) => b.status === "PAID_CLOSED")
        .slice(-10)
        .reverse()
        .map((b) => ({
          id: b.id,
          invoiceNumber: b.invoiceNumber,
          grandTotalPaise: Number(b.grandTotalPaise),
          cgstPaise: Number(b.cgstPaise),
          sgstPaise: Number(b.sgstPaise),
          roundOffPaise: b.roundOffPaise,
          closedAt: b.closedAt?.toISOString() ?? null,
        }));

      return {
        restaurant: {
          legalName: String(
            kv.get("restaurant.legal_name") ?? restaurant.nameEn
          ),
          address: String(kv.get("restaurant.address") ?? ""),
          gstin: String(kv.get("restaurant.gstin") ?? "00AAAAA0000A1Z0"),
          gstRateBps: Number(kv.get("billing.gst_rate_bps") ?? 500),
          serviceChargeEnabled: Boolean(
            kv.get("billing.service_charge_enabled") ?? false
          ),
          counterCode: restaurant.dailyCounterCode,
        },
        openGroups,
        closedBills,
      };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
