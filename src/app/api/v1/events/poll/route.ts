import { AppError, fail, ok } from "@/lib/api";
import { getGuestSession, getStaffSession } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const since = searchParams.get("since") ?? "";

    const staff = await getStaffSession();
    const guest = await getGuestSession();
    const restaurantId = staff?.restaurantId ?? guest?.restaurantId;
    if (!restaurantId) {
      throw new AppError(
        "UNAUTHORIZED",
        "Active session required for live updates.",
        401
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const events = ctx.db.outboxEvents
          .filter(
            (e) =>
              e.restaurantId === ctx.restaurantId &&
              (!since || e.createdAt > since)
          )
          .slice(-50);
        return {
          events,
          cursor:
            events.length > 0 ? events[events.length - 1]!.createdAt : since,
        };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
