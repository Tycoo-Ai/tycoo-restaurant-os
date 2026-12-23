import { AppError, fail, ok } from "@/lib/api";
import { getGuestSession } from "@/lib/session";
import { getRawStore, withTenantContext } from "@/lib/store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params;
    const db = getRawStore();
    const qr = db.qrCodes.find((q) => q.token === token);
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

    const guest = await getGuestSession();

    return ok(
      withTenantContext(qr.restaurantId, (ctx) => {
        const restaurant = ctx.getRestaurant();
        if (restaurant.status === "SUSPENDED") {
          throw new AppError(
            "RESTAURANT_SUSPENDED",
            "This restaurant is temporarily unavailable.",
            403
          );
        }
        const table = ctx.db.tables.find(
          (t) =>
            t.restaurantId === ctx.restaurantId &&
            t.id === qr.tableId &&
            t.isActive
        );
        if (!table) {
          throw new AppError("NOT_FOUND", "Table not found or inactive.", 404);
        }

        const openVisit =
          ctx.db.visits.find(
            (v) =>
              v.restaurantId === ctx.restaurantId &&
              v.tableId === table.id &&
              v.status === "OPEN"
          ) ?? null;

        let recognizedGroup: {
          diningGroupId: string;
          groupNumber: number;
          joinCode: string;
          presenceVerified: boolean;
        } | null = null;

        if (
          guest &&
          guest.isActive &&
          guest.restaurantId === ctx.restaurantId &&
          openVisit
        ) {
          const group = ctx.db.diningGroups.find(
            (g) =>
              g.restaurantId === ctx.restaurantId &&
              g.id === guest.diningGroupId &&
              g.visitId === openVisit.id &&
              g.status === "OPEN"
          );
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
            shopLogoUrl: restaurant.shopLogoUrl,
            defaultLang: restaurant.defaultLang,
            gstExclusive: !restaurant.gstInclusive,
            gstRateBps: restaurant.gstRateBps,
          },
          table: {
            id: table.id,
            tableNumber: table.tableNumber,
            label: table.label,
          },
          occupied: Boolean(openVisit),
          recognizedGroup,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
