import { AppError, fail, ok } from "@/lib/api";
import { waiterCallSchema } from "@/lib/contracts";
import { withPgTenantContext } from "@/lib/prisma";
import { requireActiveGuestSession } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const guest = await requireActiveGuestSession();
    const body = await req.json();
    const parsed = waiterCallSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Invalid waiter call request.",
        400
      );
    }

    const call = await withPgTenantContext(guest.restaurantId, async (tx) => {
      const group = await tx.diningGroup.findUnique({
        where: {
          restaurantId_id: {
            restaurantId: guest.restaurantId,
            id: guest.diningGroupId,
          },
        },
      });
      if (!group)
        throw new AppError("NOT_FOUND", "Dining group not found.", 404);
      const visit = await tx.visit.findUnique({
        where: {
          restaurantId_id: {
            restaurantId: guest.restaurantId,
            id: group.visitId,
          },
        },
      });
      if (!visit) throw new AppError("NOT_FOUND", "Visit not found.", 404);

      const created = await tx.waiterCall.create({
        data: {
          restaurantId: guest.restaurantId,
          tableId: visit.tableId,
          diningGroupId: group.id,
          callType: parsed.data.callType,
          status: "OPEN",
        },
      });

      if (parsed.data.callType === "REQUEST_BILL") {
        await tx.bill.updateMany({
          where: {
            restaurantId: guest.restaurantId,
            diningGroupId: group.id,
            status: "OPEN",
          },
          data: { status: "BILL_REQUESTED" },
        });
      }

      await tx.outboxEvent.create({
        data: {
          restaurantId: guest.restaurantId,
          eventType: "waiter_call.created",
          payload: { callId: created.id, callType: created.callType },
        },
      });

      return created;
    });

    return ok(call, 201);
  } catch (err) {
    return fail(err);
  }
}
