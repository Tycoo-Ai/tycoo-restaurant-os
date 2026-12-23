import { AppError, fail, ok } from "@/lib/api";
import { qrActionSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { createNewQrForTable, withTenantContext } from "@/lib/store";

// STRICTLY TYCOO-ONLY: RESTAURANT_ADMIN and staff receive 403 FORBIDDEN.
export async function POST(req: Request) {
  try {
    const staff = await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const restaurantId =
      staff.restaurantId ?? "11111111-1111-4111-8111-111111111111";
    const body = await req.json();
    const parsed = qrActionSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Missing tableId.", 400);
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const table = ctx.db.tables.find(
          (t) =>
            t.restaurantId === ctx.restaurantId && t.id === parsed.data.tableId
        );
        if (!table) {
          throw new AppError("NOT_FOUND", "Table not found.", 404);
        }
        return createNewQrForTable(ctx, table.id, staff.userId, staff.role);
      })
    );
  } catch (err) {
    return fail(err);
  }
}
