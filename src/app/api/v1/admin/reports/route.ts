import { AppError, fail, ok } from "@/lib/api";
import { getPgRestaurantSettings } from "@/lib/pg-settings";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";
import { formatInr } from "@/lib/money";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

const HIGH_RISK_ACTIONS = [
  "QR_REGENERATED",
  "QR_REVOKED",
  "COUNTER_CODE_REGENERATED",
  "ORDER_CANCELLED",
  "ITEM_SOLD_OUT_TOGGLED",
];

function buildAiAnswer(args: {
  question: string;
  nameEn: string;
  totalRevenuePaise: number;
  closedBillCount: number;
  totalGstPaise: number;
  avgOrderValuePaise: number;
  gstRateBps: number;
  gstInclusive: boolean;
  totalOrders: number;
  soldOutItems: Array<{ nameEn: string }>;
  topDishes: Array<{ nameEn: string; qty: number; revenuePaise: number }>;
  exceptionsCount: number;
  delayedCount: number;
}): string | null {
  const { question } = args;
  if (!question) return null;
  if (
    question.includes("revenue") ||
    question.includes("sales") ||
    question.includes("total")
  ) {
    return `${args.nameEn}: Closed revenue is ${formatInr(args.totalRevenuePaise)} across ${args.closedBillCount} paid GST invoice(s). Total GST collected: ${formatInr(args.totalGstPaise)}. Average order value: ${formatInr(args.avgOrderValuePaise)}. (Source: live closed bills & orders)`;
  }
  if (question.includes("gst") || question.includes("tax")) {
    return `Total GST collected: ${formatInr(args.totalGstPaise)} at ${(args.gstRateBps / 100).toFixed(0)}% (${args.gstInclusive ? "tax-inclusive" : "tax-exclusive"}). Service charge is OFF (₹0). (Source: live bills table)`;
  }
  if (
    question.includes("sold") ||
    question.includes("out") ||
    question.includes("stock")
  ) {
    return args.soldOutItems.length === 0
      ? "All active menu items are currently available."
      : `${args.soldOutItems.length} item(s) currently sold out: ${args.soldOutItems.map((i) => i.nameEn).join(", ")}. (Source: live menu items)`;
  }
  if (
    question.includes("top") ||
    question.includes("best") ||
    question.includes("popular")
  ) {
    return args.topDishes.length === 0
      ? "No completed orders yet to rank dishes."
      : `Top dish: ${args.topDishes[0]!.nameEn} (${args.topDishes[0]!.qty} ordered, ${formatInr(args.topDishes[0]!.revenuePaise)} pre-tax). (Source: order_items snapshots)`;
  }
  if (
    question.includes("fraud") ||
    question.includes("exception") ||
    question.includes("audit") ||
    question.includes("suspicious")
  ) {
    return `${args.exceptionsCount} watched event(s) logged (QR/counter-code regenerations, cancellations, sold-out toggles) and ${args.delayedCount} order(s) waiting over 10 minutes. (Source: immutable audit_logs)`;
  }
  return `Live snapshot for ${args.nameEn}: ${args.totalOrders} orders, ${args.closedBillCount} closed bills, ${formatInr(args.totalRevenuePaise)} revenue, ${args.soldOutItems.length} sold-out item(s), ${args.exceptionsCount} exception event(s). Try asking about revenue, GST, sold-out items, top dishes, or exceptions.`;
}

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
        ? DEFAULT_RESTAURANT_ID
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    const { searchParams } = new URL(req.url);
    const question = (searchParams.get("q") ?? "").trim().toLowerCase();

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const [
            restaurant,
            orders,
            orderItems,
            closedBills,
            payments,
            soldOutItems,
            exceptions,
          ] = await Promise.all([
            tx.restaurant.findUniqueOrThrow({ where: { id: restaurantId } }),
            tx.order.findMany({ where: { restaurantId } }),
            tx.orderItem.findMany({ where: { restaurantId } }),
            tx.bill.findMany({
              where: { restaurantId, status: "PAID_CLOSED" },
            }),
            tx.payment.findMany({ where: { restaurantId } }),
            tx.menuItem.findMany({
              where: { restaurantId, isActive: true, isSoldOut: true },
              select: { id: true, nameEn: true, nameTa: true },
            }),
            tx.auditLog.findMany({
              where: { restaurantId, action: { in: HIGH_RISK_ACTIONS } },
              orderBy: { createdAt: "desc" },
              take: 20,
            }),
          ]);
          const settings = await getPgRestaurantSettings(
            tx,
            restaurantId,
            restaurant.nameEn
          );

          const totalRevenuePaise = closedBills.reduce(
            (s, b) => s + Number(b.grandTotalPaise),
            0
          );
          const totalGstPaise = closedBills.reduce(
            (s, b) => s + Number(b.cgstPaise) + Number(b.sgstPaise),
            0
          );
          const totalOrders = orders.length;
          const avgOrderValuePaise =
            totalOrders > 0
              ? Math.round(
                  orders.reduce((s, o) => s + Number(o.totalPaise), 0) /
                    totalOrders
                )
              : 0;

          const cancelledIds = new Set(
            orders.filter((o) => o.status === "CANCELLED").map((o) => o.id)
          );
          const dishMap = new Map<
            string,
            {
              nameEn: string;
              nameTa: string;
              qty: number;
              revenuePaise: number;
            }
          >();
          for (const it of orderItems) {
            if (cancelledIds.has(it.orderId)) continue;
            const cur = dishMap.get(it.menuItemId) ?? {
              nameEn: it.dishNameEn,
              nameTa: it.dishNameTa,
              qty: 0,
              revenuePaise: 0,
            };
            cur.qty += it.quantity;
            cur.revenuePaise += Number(it.lineSubtotalPaise);
            dishMap.set(it.menuItemId, cur);
          }
          const topDishes = Array.from(dishMap.values())
            .sort((a, b) => b.qty - a.qty)
            .slice(0, 6);

          const byMethod: Record<string, number> = {
            UPI: 0,
            CASH: 0,
            CARD: 0,
            OTHER: 0,
          };
          for (const p of payments) {
            byMethod[p.method] =
              (byMethod[p.method] ?? 0) + Number(p.amountPaise);
          }

          const nowMs = Date.now();
          const delayedOrders = orders.filter(
            (o) =>
              (o.status === "PLACED" || o.status === "PREPARING") &&
              nowMs - o.placedAt.getTime() > 10 * 60 * 1000
          );

          const aiAnswer = buildAiAnswer({
            question,
            nameEn: restaurant.nameEn,
            totalRevenuePaise,
            closedBillCount: closedBills.length,
            totalGstPaise,
            avgOrderValuePaise,
            gstRateBps: settings.gstRateBps,
            gstInclusive: settings.gstInclusive,
            totalOrders,
            soldOutItems,
            topDishes,
            exceptionsCount: exceptions.length,
            delayedCount: delayedOrders.length,
          });

          return {
            restaurant: {
              id: restaurant.id,
              nameEn: restaurant.nameEn,
              nameTa: restaurant.nameTa,
              gstin: settings.gstin,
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
            soldOutItems,
            exceptions: exceptions.map((a) => ({
              ...a,
              createdAt: a.createdAt.toISOString(),
            })),
            aiAnswer,
          };
        })
      );
    }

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

        const byMethod: Record<string, number> = {
          UPI: 0,
          CASH: 0,
          CARD: 0,
          OTHER: 0,
        };
        for (const p of payments) {
          byMethod[p.method] = (byMethod[p.method] ?? 0) + p.amountPaise;
        }

        const highRiskSet = new Set(HIGH_RISK_ACTIONS);
        const exceptions = ctx.db.auditLogs
          .filter(
            (a) =>
              a.restaurantId === ctx.restaurantId && highRiskSet.has(a.action)
          )
          .slice(0, 20);

        const nowMs = Date.now();
        const delayedOrders = orders.filter(
          (o) =>
            (o.status === "PLACED" || o.status === "PREPARING") &&
            nowMs - new Date(o.placedAt).getTime() > 10 * 60 * 1000
        );

        const aiAnswer = buildAiAnswer({
          question,
          nameEn: restaurant.nameEn,
          totalRevenuePaise,
          closedBillCount: closedBills.length,
          totalGstPaise,
          avgOrderValuePaise,
          gstRateBps: restaurant.gstRateBps,
          gstInclusive: restaurant.gstInclusive,
          totalOrders,
          soldOutItems,
          topDishes,
          exceptionsCount: exceptions.length,
          delayedCount: delayedOrders.length,
        });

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
