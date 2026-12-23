import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { waiterCallSchema } from "@/lib/contracts";
import { requireActiveGuestSession } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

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

    return ok(
      withTenantContext(guest.restaurantId, (ctx) => {
        const group = ctx.db.diningGroups.find(
          (g) =>
            g.restaurantId === ctx.restaurantId && g.id === guest.diningGroupId
        );
        const visit = group
          ? ctx.db.visits.find(
              (v) =>
                v.restaurantId === ctx.restaurantId && v.id === group.visitId
            )
          : undefined;
        const table = visit
          ? ctx.db.tables.find(
              (t) =>
                t.restaurantId === ctx.restaurantId && t.id === visit.tableId
            )
          : undefined;
        if (!group || !table) {
          throw new AppError("NOT_FOUND", "Table group not found.", 404);
        }

        const call = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          tableId: table.id,
          tableNumber: table.tableNumber,
          diningGroupId: group.id,
          groupNumber: group.groupNumber,
          callType: parsed.data.callType,
          status: "OPEN" as const,
          acknowledgedBy: null,
          resolvedBy: null,
          createdAt: new Date().toISOString(),
          resolvedAt: null,
        };
        ctx.db.waiterCalls.unshift(call);

        if (parsed.data.callType === "REQUEST_BILL") {
          const bill = ctx.db.bills.find(
            (b) =>
              b.restaurantId === ctx.restaurantId &&
              b.diningGroupId === group.id
          );
          if (bill && bill.status === "OPEN") {
            bill.status = "BILL_REQUESTED";
          }
        }

        ctx.emitEvent("waiter_call.created", {
          callId: call.id,
          tableNumber: table.tableNumber,
          callType: call.callType,
        });

        return call;
      }),
      201
    );
  } catch (err) {
    return fail(err);
  }
}
