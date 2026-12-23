import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { joinVisitSchema } from "@/lib/contracts";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { setGuestCookie } from "@/lib/session";
import {
  assertRateLimit,
  clearRateLimit,
  getRawStore,
  recordRateLimitFailure,
  withTenantContext,
} from "@/lib/store";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = joinVisitSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Please enter a valid 4-digit join code.",
        400
      );
    }

    const db = getRawStore();
    const qr = db.qrCodes.find(
      (q) => q.token === parsed.data.qrToken && q.status === "ACTIVE"
    );
    if (!qr) {
      throw new AppError("QR_INVALID", "This QR code is not active.", 404);
    }

    const rateKey = `join:${qr.tableId}`;
    assertRateLimit(rateKey, 5, 10 * 60 * 1000);

    const rawSessionToken = generateOpaqueToken(24);
    const result = withTenantContext(qr.restaurantId, (ctx) => {
      const visit = ctx.db.visits.find(
        (v) =>
          v.restaurantId === ctx.restaurantId &&
          v.tableId === qr.tableId &&
          v.status === "OPEN"
      );
      if (!visit) {
        throw new AppError(
          "NOT_FOUND",
          "No open group found on this table.",
          404
        );
      }

      const group = ctx.db.diningGroups.find(
        (g) =>
          g.restaurantId === ctx.restaurantId &&
          g.visitId === visit.id &&
          g.status === "OPEN" &&
          g.joinCode === parsed.data.joinCode
      );
      if (!group) {
        recordRateLimitFailure(rateKey, 5, 10 * 60 * 1000);
        throw new AppError(
          "JOIN_CODE_INVALID",
          "Incorrect 4-digit code. Check your friend's phone or start as a new customer.",
          403
        );
      }

      clearRateLimit(rateKey);
      const now = new Date().toISOString();
      ctx.db.guestSessions.push({
        id: randomUUID(),
        restaurantId: ctx.restaurantId,
        diningGroupId: group.id,
        sessionTokenHash: sha256Hex(rawSessionToken),
        presenceVerifiedAt: null,
        presenceMethod: null,
        isActive: true,
        lastSeenAt: now,
        createdAt: now,
      });

      const table = ctx.db.tables.find((t) => t.id === qr.tableId);
      return {
        visitId: visit.id,
        diningGroupId: group.id,
        groupNumber: group.groupNumber,
        joinCode: group.joinCode,
        tableNumber: table?.tableNumber ?? 0,
      };
    });

    await setGuestCookie(rawSessionToken);
    return ok(result, 201);
  } catch (err) {
    return fail(err);
  }
}
