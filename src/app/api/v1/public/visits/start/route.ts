import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { startVisitSchema } from "@/lib/contracts";
import {
  generate4DigitCode,
  generateOpaqueToken,
  sha256Hex,
} from "@/lib/crypto";
import { setGuestCookie } from "@/lib/session";
import { getRawStore, withTenantContext } from "@/lib/store";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = startVisitSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid QR token.", 400);
    }

    const db = getRawStore();
    const qr = db.qrCodes.find(
      (q) => q.token === parsed.data.qrToken && q.status === "ACTIVE"
    );
    if (!qr) {
      throw new AppError("QR_INVALID", "This QR code is not active.", 404);
    }

    const rawSessionToken = generateOpaqueToken(24);
    const result = withTenantContext(qr.restaurantId, (ctx) => {
      const table = ctx.db.tables.find(
        (t) =>
          t.restaurantId === ctx.restaurantId &&
          t.id === qr.tableId &&
          t.isActive
      );
      if (!table) throw new AppError("NOT_FOUND", "Table not found.", 404);

      const now = new Date().toISOString();
      // Single open visit per table enforced here (partial unique index in PostgreSQL)
      let visit = ctx.db.visits.find(
        (v) =>
          v.restaurantId === ctx.restaurantId &&
          v.tableId === table.id &&
          v.status === "OPEN"
      );
      if (!visit) {
        visit = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          tableId: table.id,
          status: "OPEN",
          openedAt: now,
          closedAt: null,
        };
        ctx.db.visits.push(visit);
      }

      const existingGroups = ctx.db.diningGroups.filter(
        (g) => g.restaurantId === ctx.restaurantId && g.visitId === visit.id
      );
      const groupNumber = existingGroups.length + 1;
      const group = {
        id: randomUUID(),
        restaurantId: ctx.restaurantId,
        visitId: visit.id,
        groupNumber,
        joinCode: generate4DigitCode(),
        status: "OPEN" as const,
        openedAt: now,
        closedAt: null,
      };
      ctx.db.diningGroups.push(group);

      ctx.db.bills.push({
        id: randomUUID(),
        restaurantId: ctx.restaurantId,
        diningGroupId: group.id,
        invoiceNumber: null,
        status: "OPEN",
        subtotalPaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        serviceChargePaise: 0,
        roundOffPaise: 0,
        grandTotalPaise: 0,
        gstinSnapshot: ctx.getRestaurant().gstin,
        closeIdempotencyKey: null,
        closedBy: null,
        closedAt: null,
        createdAt: now,
      });

      const session = {
        id: randomUUID(),
        restaurantId: ctx.restaurantId,
        diningGroupId: group.id,
        sessionTokenHash: sha256Hex(rawSessionToken),
        presenceVerifiedAt: null,
        presenceMethod: null,
        isActive: true,
        lastSeenAt: now,
        createdAt: now,
      };
      ctx.db.guestSessions.push(session);
      ctx.emitEvent("visit.updated", {
        tableId: table.id,
        tableNumber: table.tableNumber,
      });

      return {
        visitId: visit.id,
        diningGroupId: group.id,
        groupNumber: group.groupNumber,
        joinCode: group.joinCode,
        tableNumber: table.tableNumber,
      };
    });

    await setGuestCookie(rawSessionToken);
    return ok(result, 201);
  } catch (err) {
    return fail(err);
  }
}
