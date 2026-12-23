import QRCode from "qrcode";
import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { createTableSchema } from "@/lib/contracts";
import { requireStaffRoles } from "@/lib/session";
import { createNewQrForTable, withTenantContext } from "@/lib/store";

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
      "CASHIER",
    ]);
    const restaurantId =
      staff.restaurantId ?? "11111111-1111-4111-8111-111111111111";

    const data = await withTenantContext(restaurantId, async (ctx) => {
      const restaurant = ctx.getRestaurant();
      const tables = ctx.db.tables
        .filter((t) => t.restaurantId === ctx.restaurantId && t.isActive)
        .sort((a, b) => a.tableNumber - b.tableNumber);

      const enriched = await Promise.all(
        tables.map(async (t) => {
          const qr = ctx.db.qrCodes.find(
            (q) =>
              q.restaurantId === ctx.restaurantId &&
              q.tableId === t.id &&
              q.status === "ACTIVE"
          );
          const openVisit = ctx.db.visits.find(
            (v) =>
              v.restaurantId === ctx.restaurantId &&
              v.tableId === t.id &&
              v.status === "OPEN"
          );
          const qrUrl = qr
            ? `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/t/${qr.token}`
            : "";
          const qrSvg = qr
            ? await QRCode.toString(qrUrl, {
                type: "svg",
                margin: 1,
                width: 180,
              })
            : "";
          return {
            ...t,
            occupied: Boolean(openVisit),
            qrToken: qr?.token ?? null,
            qrUrl,
            qrSvg,
          };
        })
      );

      return { restaurantName: restaurant.nameEn, tables: enriched };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
      "RESTAURANT_ADMIN",
    ]);
    const restaurantId =
      staff.restaurantId ?? "11111111-1111-4111-8111-111111111111";
    const body = await req.json();
    const parsed = createTableSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid table details.", 400);
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const dup = ctx.db.tables.find(
          (t) =>
            t.restaurantId === ctx.restaurantId &&
            t.tableNumber === parsed.data.tableNumber
        );
        if (dup) {
          throw new AppError(
            "VALIDATION_ERROR",
            `Table ${parsed.data.tableNumber} already exists.`,
            409
          );
        }
        const table = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          tableNumber: parsed.data.tableNumber,
          label: parsed.data.label || `Table ${parsed.data.tableNumber}`,
          capacity: parsed.data.capacity,
          isActive: true,
        };
        ctx.db.tables.push(table);
        const qr = createNewQrForTable(ctx, table.id, staff.userId, staff.role);
        return { table, qr };
      }),
      201
    );
  } catch (err) {
    return fail(err);
  }
}
