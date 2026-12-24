import { AppError, fail, ok } from "@/lib/api";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { getGuestSession } from "@/lib/session";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const prisma = getPrisma();
    const qr = await prisma.qrCode.findUnique({ where: { token } });
    if (!qr) {
      throw new AppError(
        "QR_INVALID",
        "This QR code is invalid. Please ask staff for help.",
        404
      );
    }
    if (qr.status !== "ACTIVE") {
      throw new AppError(
        "QR_REVOKED",
        "This QR code is no longer active. Please scan the updated table QR.",
        410
      );
    }

    const restaurant = await prisma.restaurant.findUnique({
      where: { id: qr.restaurantId },
    });
    if (!restaurant) {
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
    }
    if (restaurant.status === "SUSPENDED") {
      throw new AppError(
        "RESTAURANT_SUSPENDED",
        "This restaurant is temporarily unavailable.",
        403
      );
    }

    const guest = await getGuestSession();

    const data = await withPgTenantContext(qr.restaurantId, async (tx) => {
      const [table, openVisit, settings] = await Promise.all([
        tx.diningTable.findFirst({
          where: {
            restaurantId: qr.restaurantId,
            id: qr.tableId,
            isActive: true,
          },
        }),
        tx.visit.findFirst({
          where: {
            restaurantId: qr.restaurantId,
            tableId: qr.tableId,
            status: "OPEN",
          },
        }),
        tx.restaurantSetting.findMany({
          where: { restaurantId: qr.restaurantId },
        }),
      ]);

      if (!table) {
        throw new AppError("NOT_FOUND", "Table not found or inactive.", 404);
      }

      const kv = new Map(settings.map((s) => [s.key, s.value]));

      let recognizedGroup: {
        diningGroupId: string;
        groupNumber: number;
        joinCode: string;
        presenceVerified: boolean;
      } | null = null;

      if (
        guest &&
        guest.isActive &&
        guest.restaurantId === qr.restaurantId &&
        openVisit
      ) {
        const group = await tx.diningGroup.findFirst({
          where: {
            restaurantId: qr.restaurantId,
            id: guest.diningGroupId,
            visitId: openVisit.id,
            status: "OPEN",
          },
        });
        if (group) {
          recognizedGroup = {
            diningGroupId: group.id,
            groupNumber: group.groupNumber,
            joinCode: group.joinCode,
            presenceVerified: Boolean(guest.presenceVerifiedAt),
          };
        }
      }

      return {
        restaurant: {
          id: restaurant.id,
          nameEn: restaurant.nameEn,
          nameTa: restaurant.nameTa,
          shopLogoUrl: (kv.get("restaurant.logo_url") as string | null) ?? null,
          defaultLang: (kv.get("features.default_customer_lang") === "ta"
            ? "ta"
            : "en") as "en" | "ta",
          gstExclusive: kv.get("billing.gst_mode") !== "INCLUSIVE",
          gstRateBps: Number(kv.get("billing.gst_rate_bps") ?? 500),
        },
        table: {
          id: table.id,
          tableNumber: table.tableNumber,
          label: table.label,
        },
        occupied: Boolean(openVisit),
        recognizedGroup,
      };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}
