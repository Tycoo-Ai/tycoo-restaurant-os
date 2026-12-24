import { AppError, fail, ok } from "@/lib/api";
import { startVisitSchema } from "@/lib/contracts";
import {
  generate4DigitCode,
  generateOpaqueToken,
  sha256Hex,
} from "@/lib/crypto";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { setGuestCookie } from "@/lib/session";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = startVisitSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid QR token.", 400);
    }

    const prisma = getPrisma();
    const qr = await prisma.qrCode.findUnique({
      where: { token: parsed.data.qrToken },
    });
    if (!qr || qr.status !== "ACTIVE") {
      throw new AppError("QR_INVALID", "This QR code is not active.", 404);
    }

    const rawSessionToken = generateOpaqueToken(24);
    const result = await withPgTenantContext(qr.restaurantId, async (tx) => {
      const table = await tx.diningTable.findFirst({
        where: {
          restaurantId: qr.restaurantId,
          id: qr.tableId,
          isActive: true,
        },
      });
      if (!table) throw new AppError("NOT_FOUND", "Table not found.", 404);

      // Single OPEN visit per table (enforced by partial unique index visits_one_open_per_table)
      let visit = await tx.visit.findFirst({
        where: {
          restaurantId: qr.restaurantId,
          tableId: table.id,
          status: "OPEN",
        },
      });
      if (!visit) {
        visit = await tx.visit.create({
          data: {
            restaurantId: qr.restaurantId,
            tableId: table.id,
            status: "OPEN",
          },
        });
      }

      const existingCount = await tx.diningGroup.count({
        where: { restaurantId: qr.restaurantId, visitId: visit.id },
      });
      const group = await tx.diningGroup.create({
        data: {
          restaurantId: qr.restaurantId,
          visitId: visit.id,
          groupNumber: existingCount + 1,
          joinCode: generate4DigitCode(),
          status: "OPEN",
        },
      });

      const gstSetting = await tx.restaurantSetting.findUnique({
        where: {
          restaurantId_key: {
            restaurantId: qr.restaurantId,
            key: "restaurant.gstin",
          },
        },
      });

      await tx.bill.create({
        data: {
          restaurantId: qr.restaurantId,
          diningGroupId: group.id,
          status: "OPEN",
          gstinSnapshot: String(gstSetting?.value ?? "00AAAAA0000A1Z0"),
        },
      });

      await tx.guestSession.create({
        data: {
          restaurantId: qr.restaurantId,
          diningGroupId: group.id,
          sessionTokenHash: sha256Hex(rawSessionToken),
          isActive: true,
        },
      });

      await tx.outboxEvent.create({
        data: {
          restaurantId: qr.restaurantId,
          eventType: "visit.updated",
          payload: { tableId: table.id, tableNumber: table.tableNumber },
        },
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
