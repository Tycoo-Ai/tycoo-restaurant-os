import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";
import { formatInr } from "@/lib/money";

export async function GET(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "CASHIER",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    const { searchParams } = new URL(req.url);
    const question = (searchParams.get("q") ?? "").trim().toLowerCase();

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        const orders = ctx.db.orders.filter(
          (o) => o.restaurantId === ctx.restaurantId
        );
        const closedBills = ctx.db.bills.filter(
          (b) =>
            b.restaurantId === ctx.restaurantId && b.status === "PAID_CLOSED"
        );
        const payments = ctx.db.payments.filter(
          (p) => p.restaurantId === ctx.restaurantId
        );
        const soldOutItems = ctx.db.menuItems.filter(
          (m) =>
            m.restaurantId === ctx.restaurantId && m.isActive && m.isSoldOut
        );

        const totalRevenuePaise = closedBills.reduce(
          (s, b) => s + b.grandTotalPaise,
          0
        );
        const totalGstPaise = closedBills.reduce(
          (s, b) => s + b.cgstPaise + b.sgstPaise,
          0
        );
        const totalOrders = orders.length;
        const avgOrderValuePaise =
          totalOrders > 0
            ? Math.round(
                orders.reduce((s, o) => s + o.totalPaise, 0) / totalOrders
              )
            : 0;

        // Top selling dishes from exact order snapshots
        const dishMap = new Map<
          string,
          { nameEn: string; nameTa: string; qty: number; revenuePaise: number }
        >();
        for (const o of orders) {
          if (o.status === "CANCELLED") continue;
          for (const it of o.items) {
            const cur = dishMap.get(it.menuItemId) ?? {
              nameEn: it.dishNameEn,
              nameTa: it.dishNameTa,
              qty: 0,
              revenuePaise: 0,
            };
            cur.qty += it.quantity;
            cur.revenuePaise += it.lineSubtotalPaise;
            dishMap.set(it.menuItemId, cur);
          }
        }
        const topDishes = Array.from(dishMap.values())
          .sort((a, b) => b.qty - a.qty)
          .slice(0, 6);

        // Sales by payment method
        const byMethod: Record<string, number> = {
          UPI: 0,
          CASH: 0,
          CARD: 0,
          OTHER: 0,
        };
        for (const p of payments) {
          byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amountPaise;
        }

        // Exception & fraud-watch feed from immutable audit logs
        const highRiskActions = new Set([
          "QR_REGENERATED",
          "QR_REVOKED",
          "COUNTER_CODE_REGENERATED",
          "ORDER_CANCELLED",
          "ITEM_SOLD_OUT_TOGGLED",
        ]);
        const exceptions = ctx.db.auditLogs
          .filter(
            (a) =>
              a.restaurantId === ctx.restaurantId &&
              highRiskActions.has(a.action)
          )
          .slice(0, 20);

        const nowMs = Date.now();
        const delayedOrders = orders.filter(
          (o) =>
            (o.status === "PLACED" || o.status === "PREPARING") &&
            nowMs - new Date(o.placedAt).getTime() > 10 * 60 * 1000
        );

        // Deterministic, grounded zero-hallucination AI Owner Analyst response
        let aiAnswer: string | null = null;
        if (question) {
          if (
            question.includes("revenue") ||
            question.includes("sales") ||
            question.includes("total")
          ) {
            aiAnswer = `${restaurant.nameEn}: Closed revenue is ${formatInr(totalRevenuePaise)} across ${closedBills.length} paid GST invoice(s). Total GST collected: ${formatInr(totalGstPaise)}. Average order value: ${formatInr(avgOrderValuePaise)}. (Source: live closed bills & orders)`;
          } else if (question.includes("gst") || question.includes("tax")) {
            aiAnswer = `Total GST collected: ${formatInr(totalGstPaise)} at ${(restaurant.gstRateBps / 100).toFixed(0)}% (${restaurant.gstInclusive ? "tax-inclusive" : "tax-exclusive"}). Service charge is OFF (₹0). (Source: live bills table)`;
          } else if (
            question.includes("sold") ||
            question.includes("out") ||
            question.includes("stock")
          ) {
            aiAnswer =
              soldOutItems.length === 0
                ? "All active menu items are currently available."
                : `${soldOutItems.length} item(s) currently sold out: ${soldOutItems.map((i) => i.nameEn).join(", ")}. (Source: live menu items)`;
          } else if (
            question.includes("top") ||
            question.includes("best") ||
            question.includes("popular")
          ) {
            aiAnswer =
              topDishes.length === 0
                ? "No completed orders yet to rank dishes."
                : `Top dish: ${topDishes[0]!.nameEn} (${topDishes[0]!.qty} ordered, ${formatInr(topDishes[0]!.revenuePaise)} pre-tax). (Source: order_items snapshots)`;
          } else if (
            question.includes("fraud") ||
            question.includes("exception") ||
            question.includes("audit") ||
            question.includes("suspicious")
          ) {
            aiAnswer = `${exceptions.length} watched event(s) logged (QR/counter-code regenerations, cancellations, sold-out toggles) and ${delayedOrders.length} order(s) waiting over 10 minutes. (Source: immutable audit_logs)`;
          } else {
            aiAnswer = `Live snapshot for ${restaurant.nameEn}: ${totalOrders} orders, ${closedBills.length} closed bills, ${formatInr(totalRevenuePaise)} revenue, ${soldOutItems.length} sold-out item(s), ${exceptions.length} exception event(s). Try asking about revenue, GST, sold-out items, top dishes, or exceptions.`;
          }
        }

        return {
          restaurant: {
            id: restaurant.id,
            nameEn: restaurant.nameEn,
            nameTa: restaurant.nameTa,
            gstin: restaurant.gstin,
          },
          kpis: {
            totalRevenuePaise,
            totalGstPaise,
            totalOrders,
            closedBillCount: closedBills.length,
            avgOrderValuePaise,
            soldOutCount: soldOutItems.length,
            delayedOrderCount: delayedOrders.length,
            exceptionCount: exceptions.length,
          },
          topDishes,
          byMethod,
          soldOutItems: soldOutItems.map((i) => ({
            id: i.id,
            nameEn: i.nameEn,
            nameTa: i.nameTa,
          })),
          exceptions,
          aiAnswer,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
