import { AppError, fail, ok } from "@/lib/api";
import { placeOrderSchema } from "@/lib/contracts";
import { calculateBillTotals, calculateLineTotals } from "@/lib/money";
import { withPgTenantContext } from "@/lib/prisma";
import { requireActiveGuestSession } from "@/lib/session";

export async function GET() {
  try {
    const guest = await requireActiveGuestSession();
    const data = await withPgTenantContext(guest.restaurantId, async (tx) => {
      const [group, orders, settings] = await Promise.all([
        tx.diningGroup.findUnique({
          where: {
            restaurantId_id: {
              restaurantId: guest.restaurantId,
              id: guest.diningGroupId,
            },
          },
        }),
        tx.order.findMany({
          where: {
            restaurantId: guest.restaurantId,
            diningGroupId: guest.diningGroupId,
            status: { not: "CANCELLED" },
          },
          orderBy: { placedAt: "desc" },
        }),
        tx.restaurantSetting.findMany({
          where: { restaurantId: guest.restaurantId },
        }),
      ]);
      const kv = new Map(settings.map((s) => [s.key, s.value]));

      const enrichedOrders = [];
      for (const o of orders) {
        const items = await tx.orderItem.findMany({
          where: { restaurantId: guest.restaurantId, orderId: o.id },
        });
        enrichedOrders.push({
          id: o.id,
          orderNumber: o.orderNumber,
          status: o.status,
          subtotalPaise: Number(o.subtotalPaise),
          taxTotalPaise: Number(o.taxTotalPaise),
          totalPaise: Number(o.totalPaise),
          placedAt: o.placedAt.toISOString(),
          items: items.map((it) => ({
            id: it.id,
            dishNameEn: it.dishNameEn,
            dishNameTa: it.dishNameTa,
            quantity: it.quantity,
            lineSubtotalPaise: Number(it.lineSubtotalPaise),
            dietaryType: it.dietaryType,
            notes: it.notes,
          })),
        });
      }

      const subtotalPaise = enrichedOrders.reduce(
        (s, o) => s + o.subtotalPaise,
        0
      );
      const taxTotalPaise = enrichedOrders.reduce(
        (s, o) => s + o.taxTotalPaise,
        0
      );
      const billPreview = calculateBillTotals({
        subtotalPaise,
        taxTotalPaise,
        serviceChargeEnabled: Boolean(
          kv.get("billing.service_charge_enabled") ?? false
        ),
        serviceChargeBps: Number(kv.get("billing.service_charge_bps") ?? 0),
        roundToNearestRupee: kv.get("billing.round_to_nearest_rupee") !== false,
      });

      return {
        diningGroupId: guest.diningGroupId,
        groupNumber: group?.groupNumber ?? 1,
        joinCode: group?.joinCode ?? "",
        presenceVerified: Boolean(guest.presenceVerifiedAt),
        orders: enrichedOrders,
        billPreview,
      };
    });

    return ok(data);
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

    const result = await withPgTenantContext(guest.restaurantId, async (tx) => {
      // 1. Idempotency check FIRST
      const existing = await tx.order.findUnique({
        where: {
          restaurantId_diningGroupId_idempotencyKey: {
            restaurantId: guest.restaurantId,
            diningGroupId: guest.diningGroupId,
            idempotencyKey: parsed.data.idempotencyKey,
          },
        },
      });
      if (existing) {
        return {
          replayed: true,
          order: {
            id: existing.id,
            orderNumber: existing.orderNumber,
            status: existing.status,
            subtotalPaise: Number(existing.subtotalPaise),
            taxTotalPaise: Number(existing.taxTotalPaise),
            totalPaise: Number(existing.totalPaise),
          },
        };
      }

      // 2. Presence verification required ONLY on Place Order
      if (!guest.presenceVerifiedAt) {
        throw new AppError(
          "PRESENCE_REQUIRED",
          "Please confirm you are at the restaurant (location or today's counter code) before placing your order.",
          403
        );
      }

      const [cartRows, settings, orderCount] = await Promise.all([
        tx.cartItem.findMany({
          where: { restaurantId: guest.restaurantId, guestSessionId: guest.id },
        }),
        tx.restaurantSetting.findMany({
          where: { restaurantId: guest.restaurantId },
        }),
        tx.order.count({ where: { restaurantId: guest.restaurantId } }),
      ]);

      if (cartRows.length === 0) {
        throw new AppError("VALIDATION_ERROR", "Your cart is empty.", 400);
      }

      const kv = new Map(settings.map((s) => [s.key, s.value]));
      const gstRateBps = Number(kv.get("billing.gst_rate_bps") ?? 500);
      const gstInclusive = kv.get("billing.gst_mode") === "INCLUSIVE";

      const snapshotDrafts = [];
      for (const row of cartRows) {
        const dish = await tx.menuItem.findFirst({
          where: {
            restaurantId: guest.restaurantId,
            id: row.menuItemId,
            isActive: true,
          },
        });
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
          taxRateBps: gstRateBps,
          taxInclusive: gstInclusive,
        });
        snapshotDrafts.push({
          restaurantId: guest.restaurantId,
          menuItemId: dish.id,
          dishNameEn: dish.nameEn,
          dishNameTa: dish.nameTa,
          dietaryType: dish.dietaryType,
          quantity: row.quantity,
          unitPricePaise: dish.pricePaise,
          taxRateBps: gstRateBps,
          taxInclusive: gstInclusive,
          lineSubtotalPaise: BigInt(calc.lineSubtotalPaise),
          lineTaxPaise: BigInt(calc.lineTaxPaise),
          notes: row.notes,
        });
      }

      const subtotalPaise = snapshotDrafts.reduce(
        (s, i) => s + Number(i.lineSubtotalPaise),
        0
      );
      const taxTotalPaise = snapshotDrafts.reduce(
        (s, i) => s + Number(i.lineTaxPaise),
        0
      );
      const orderNumber = 101 + orderCount;

      const order = await tx.order.create({
        data: {
          restaurantId: guest.restaurantId,
          diningGroupId: guest.diningGroupId,
          guestSessionId: guest.id,
          orderNumber,
          idempotencyKey: parsed.data.idempotencyKey,
          status: "PLACED",
          subtotalPaise: BigInt(subtotalPaise),
          taxTotalPaise: BigInt(taxTotalPaise),
          totalPaise: BigInt(subtotalPaise + taxTotalPaise),
        },
      });

      await tx.orderItem.createMany({
        data: snapshotDrafts.map((s) => ({ ...s, orderId: order.id })),
      });

      await tx.cartItem.deleteMany({
        where: { restaurantId: guest.restaurantId, guestSessionId: guest.id },
      });

      await tx.outboxEvent.create({
        data: {
          restaurantId: guest.restaurantId,
          eventType: "order.created",
          payload: { orderId: order.id, orderNumber },
        },
      });

      return {
        replayed: false,
        order: {
          id: order.id,
          orderNumber: order.orderNumber,
          status: order.status,
          subtotalPaise,
          taxTotalPaise,
          totalPaise: subtotalPaise + taxTotalPaise,
        },
      };
    });

    return ok(result, result.replayed ? 200 : 201);
  } catch (err) {
    return fail(err);
  }
}
