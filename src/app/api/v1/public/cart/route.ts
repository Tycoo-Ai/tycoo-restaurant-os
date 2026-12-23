import { fail, ok } from "@/lib/api";
import { requireActiveGuestSession } from "@/lib/session";
import { ensureCartSummary, withTenantContext } from "@/lib/store";

export async function GET() {
  try {
    const guest = await requireActiveGuestSession();
    return ok(
      withTenantContext(guest.restaurantId, (ctx) =>
        ensureCartSummary(ctx, guest.id)
      )
    );
  } catch (err) {
    return fail(err);
  }
}
