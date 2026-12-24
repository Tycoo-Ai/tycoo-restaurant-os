import { AppError, fail, ok } from "@/lib/api";
import { joinVisitSchema } from "@/lib/contracts";
import { generateOpaqueToken, sha256Hex } from "@/lib/crypto";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { setGuestCookie } from "@/lib/session";
import {
  assertRateLimit,
  clearRateLimit,
  recordRateLimitFailure,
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

    const prisma = getPrisma();
    const qr = await prisma.qrCode.findUnique({
      where: { token: parsed.data.qrToken },
    });
    if (!qr || qr.status !== "ACTIVE") {
      throw new AppError("QR_INVALID", "This QR code is not active.", 404);
    }

    const rateKey = `join:${qr.tableId}`;
    assertRateLimit(rateKey, 5, 10 * 60 * 1000);

    const rawSessionToken = generateOpaqueToken(24);
    const result = await withPgTenantContext(qr.restaurantId, async (tx) => {
      const visit = await tx.visit.findFirst({
        where: {
          restaurantId: qr.restaurantId,
          tableId: qr.tableId,
          status: "OPEN",
        },
      });
      if (!visit) {
        throw new AppError(
          "NOT_FOUND",
          "No open group found on this table.",
          404
        );
      }

      const group = await tx.diningGroup.findFirst({
        where: {
          restaurantId: qr.restaurantId,
          visitId: visit.id,
          status: "OPEN",
          joinCode: parsed.data.joinCode,
        },
      });
      if (!group) {
        recordRateLimitFailure(rateKey, 5, 10 * 60 * 1000);
        throw new AppError(
          "JOIN_CODE_INVALID",
          "Incorrect 4-digit code. Check your friend's phone or start as a new customer.",
          403
        );
      }

      clearRateLimit(rateKey);
      await tx.guestSession.create({
        data: {
          restaurantId: qr.restaurantId,
          diningGroupId: group.id,
          sessionTokenHash: sha256Hex(rawSessionToken),
          isActive: true,
        },
      });

      const table = await tx.diningTable.findFirst({
        where: { restaurantId: qr.restaurantId, id: qr.tableId },
      });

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
