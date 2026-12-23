import { AppError, fail, ok } from "@/lib/api";
import { qrActionSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

// STRICTLY TYCOO-ONLY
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
        const now = new Date().toISOString();
        const active = ctx.db.qrCodes.filter(
          (q) =>
            q.restaurantId === ctx.restaurantId &&
            q.tableId === parsed.data.tableId &&
            q.status === "ACTIVE"
        );
        for (const qr of active) {
          qr.status = "REVOKED";
          qr.revokedAt = now;
        }
        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "QR_REVOKED",
          entityType: "table",
          entityId: parsed.data.tableId,
          oldValue: active.map((q) => q.token),
          newValue: { status: "REVOKED" },
        });
        return { revokedCount: active.length };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
