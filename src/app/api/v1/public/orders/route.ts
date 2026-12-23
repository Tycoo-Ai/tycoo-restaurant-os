import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { placeOrderSchema } from "@/lib/contracts";
import { calculateLineTotals } from "@/lib/money";
import { requireActiveGuestSession } from "@/lib/session";
import { computeGroupBill, withTenantContext } from "@/lib/store";
import type { OrderItemSnapshot, OrderRecord } from "@/lib/types";

export async function GET() {
  try {
    const guest = await requireActiveGuestSession();
    return ok(
      withTenantContext(guest.restaurantId, (ctx) => {
        const group = ctx.db.diningGroups.find(
          (g) =>
            g.restaurantId === ctx.restaurantId && g.id === guest.diningGroupId
        );
        const billTotals = computeGroupBill(ctx, guest.diningGroupId);
        return {
          diningGroupId: guest.diningGroupId,
          groupNumber: group?.groupNumber ?? 1,
          joinCode: group?.joinCode ?? "",
          presenceVerified: Boolean(guest.presenceVerifiedAt),
          orders: billTotals.orders,
          billPreview: {
            subtotalPaise: billTotals.subtotalPaise,
            cgstPaise: billTotals.cgstPaise,
            sgstPaise: billTotals.sgstPaise,
            serviceChargePaise: billTotals.serviceChargePaise,
            roundOffPaise: billTotals.roundOffPaise,
            grandTotalPaise: billTotals.grandTotalPaise,
          },
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const guest = await requireActiveGuestSession();
    const body = await req.json();
    const parsed = placeOrderSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Missing valid idempotencyKey.",
        400
      );
    }

    const result = withTenantContext(guest.restaurantId, (ctx) => {
      // 1. Idempotency check FIRST
      const existing = ctx.db.orders.find(
        (o) =>
          o.restaurantId === ctx.restaurantId &&
          o.diningGroupId === guest.diningGroupId &&
          o.idempotencyKey === parsed.data.idempotencyKey
      );
      if (existing) {
        return { replayed: true, order: existing };
      }

      // 2. Presence verification required ONLY on Place Order (never at QR scan)
      if (!guest.presenceVerifiedAt) {
        throw new AppError(
          "PRESENCE_REQUIRED",
          "Please confirm you are at the restaurant (location or today's counter code) before placing your order.",
          403
        );
      }

      const cartRows = ctx.db.cartItems.filter(
        (c) =>
          c.restaurantId === ctx.restaurantId && c.guestSessionId === guest.id
      );
      if (cartRows.length === 0) {
        throw new AppError("VALIDATION_ERROR", "Your cart is empty.", 400);
      }

      const restaurant = ctx.getRestaurant();
      const group = ctx.db.diningGroups.find(
        (g) =>
          g.restaurantId === ctx.restaurantId && g.id === guest.diningGroupId
      );
      const visit = group
        ? ctx.db.visits.find(
            (v) => v.restaurantId === ctx.restaurantId && v.id === group.visitId
          )
        : undefined;
      const table = visit
        ? ctx.db.tables.find(
            (t) => t.restaurantId === ctx.restaurantId && t.id === visit.tableId
          )
        : undefined;

      // 3. Server-side sold-out & price snapshot validation
      const orderId = randomUUID();
      const snapshots: OrderItemSnapshot[] = [];
      for (const row of cartRows) {
        const dish = ctx.db.menuItems.find(
          (m) =>
            m.restaurantId === ctx.restaurantId &&
            m.id === row.menuItemId &&
            m.isActive
        );
        if (!dish) {
          throw new AppError(
            "NOT_FOUND",
            "One of the items in your cart is unavailable.",
            404
          );
        }
        if (dish.isSoldOut) {
          throw new AppError(
            "ITEM_SOLD_OUT",
            `${dish.nameEn} just sold out. Please remove it from your cart.`,
            409,
            { menuItemId: dish.id }
          );
        }
        const calc = calculateLineTotals({
          unitPricePaise: dish.pricePaise,
          quantity: row.quantity,
          taxRateBps: restaurant.gstRateBps,
          taxInclusive: restaurant.gstInclusive,
        });
        snapshots.push({
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          orderId,
          menuItemId: dish.id,
          dishNameEn: dish.nameEn,
          dishNameTa: dish.nameTa,
          dietaryType: dish.dietaryType,
          quantity: row.quantity,
          unitPricePaise: dish.pricePaise,
          taxRateBps: restaurant.gstRateBps,
          taxInclusive: restaurant.gstInclusive,
          lineSubtotalPaise: calc.lineSubtotalPaise,
          lineTaxPaise: calc.lineTaxPaise,
          notes: row.notes,
        });
      }

      const subtotalPaise = snapshots.reduce(
        (s, i) => s + i.lineSubtotalPaise,
        0
      );
      const taxTotalPaise = snapshots.reduce((s, i) => s + i.lineTaxPaise, 0);
      restaurant.orderSeq += 1;

      const order: OrderRecord = {
        id: orderId,
        restaurantId: ctx.restaurantId,
        diningGroupId: guest.diningGroupId,
        guestSessionId: guest.id,
        tableNumber: table?.tableNumber ?? 0,
        groupNumber: group?.groupNumber ?? 1,
        orderNumber: restaurant.orderSeq,
        idempotencyKey: parsed.data.idempotencyKey,
        status: "PLACED",
        subtotalPaise,
        taxTotalPaise,
        totalPaise: subtotalPaise + taxTotalPaise,
        items: snapshots,
        placedAt: new Date().toISOString(),
        preparingAt: null,
        readyAt: null,
        servedAt: null,
      };

      ctx.db.orders.push(order);

      // Clear guest's private cart only after persisting order
      ctx.db.cartItems = ctx.db.cartItems.filter(
        (c) =>
          !(
            c.restaurantId === ctx.restaurantId && c.guestSessionId === guest.id
          )
      );

      ctx.emitEvent("order.created", {
        orderId: order.id,
        orderNumber: order.orderNumber,
        tableNumber: order.tableNumber,
        groupNumber: order.groupNumber,
      });

      return { replayed: false, order };
    });

    return ok(result, result.replayed ? 200 : 201);
  } catch (err) {
    return fail(err);
  }
}
