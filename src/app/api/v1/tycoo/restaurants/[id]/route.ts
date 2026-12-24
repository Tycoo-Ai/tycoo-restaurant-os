import QRCode from "qrcode";
import { randomUUID } from "crypto";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { requireStaffRoles } from "@/lib/session";
import { createNewQrForTable, withTenantContext } from "@/lib/store";
import { validateLogoDataUrl } from "@/lib/upload";

const updateSchema = z.object({
  nameEn: z.string().min(2).max(100).optional(),
  nameTa: z.string().max(100).optional(),
  legalName: z.string().max(120).optional(),
  address: z.string().max(240).optional(),
  gstin: z.string().max(20).optional(),
  fssaiNumber: z.string().max(20).optional(),
  shopLogoUrl: z.string().max(500_000).nullable().optional(),
  gstRateBps: z.number().int().min(0).max(2800).optional(),
  status: z.enum(["ACTIVE", "SUSPENDED"]).optional(),
  addTable: z.boolean().optional(),
  regenerateQrTableId: z.string().optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const { id } = await context.params;

    const data = await withTenantContext(id, async (ctx) => {
      const r = ctx.getRestaurant();
      const tables = ctx.db.tables
        .filter((t) => t.restaurantId === ctx.restaurantId && t.isActive)
        .sort((a, b) => a.tableNumber - b.tableNumber);

      const enrichedTables = await Promise.all(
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

      const staff = ctx.db.users
        .filter((u) => u.restaurantId === ctx.restaurantId)
        .map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          role: u.role,
          isActive: u.isActive,
        }));

      const auditLogs = ctx.db.auditLogs
        .filter((a) => a.restaurantId === ctx.restaurantId)
        .slice(0, 25);

      return {
        restaurant: r,
        tables: enrichedTables,
        staff,
        auditLogs,
      };
    });

    return ok(data);
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const { id } = await context.params;
    const body = await req.json();
    const parsed = updateSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid restaurant update.", 400);
    }

    return ok(
      withTenantContext(id, (ctx) => {
        const r = ctx.getRestaurant();
        const prev = { nameEn: r.nameEn, gstin: r.gstin, status: r.status };

        if (parsed.data.nameEn !== undefined) r.nameEn = parsed.data.nameEn;
        if (parsed.data.nameTa !== undefined) r.nameTa = parsed.data.nameTa;
        if (parsed.data.legalName !== undefined)
          r.legalName = parsed.data.legalName;
        if (parsed.data.address !== undefined) r.address = parsed.data.address;
        if (parsed.data.gstin !== undefined) r.gstin = parsed.data.gstin;
        if (parsed.data.fssaiNumber !== undefined)
          r.fssaiNumber = parsed.data.fssaiNumber;
        if (parsed.data.shopLogoUrl !== undefined)
          r.shopLogoUrl = validateLogoDataUrl(parsed.data.shopLogoUrl);
        if (parsed.data.gstRateBps !== undefined)
          r.gstRateBps = parsed.data.gstRateBps;
        if (parsed.data.status !== undefined) r.status = parsed.data.status;

        if (parsed.data.addTable) {
          const existingNums = ctx.db.tables
            .filter((t) => t.restaurantId === ctx.restaurantId)
            .map((t) => t.tableNumber);
          const nextNum =
            existingNums.length > 0 ? Math.max(...existingNums) + 1 : 1;
          const tableId = randomUUID();
          ctx.db.tables.push({
            id: tableId,
            restaurantId: ctx.restaurantId,
            tableNumber: nextNum,
            label: `Table ${nextNum}`,
            capacity: 4,
            isActive: true,
          });
          createNewQrForTable(ctx, tableId, actor.userId, actor.role);
        }

        if (parsed.data.regenerateQrTableId) {
          throw new AppError(
            "IDEMPOTENCY_CONFLICT",
            "QR codes are permanent once created and locked to this shop. Regeneration is disabled.",
            409
          );
        }

        if (
          parsed.data.nameEn !== undefined ||
          parsed.data.gstin !== undefined ||
          parsed.data.status !== undefined ||
          parsed.data.shopLogoUrl !== undefined
        ) {
          ctx.appendAudit({
            actorUserId: actor.userId,
            actorRole: actor.role,
            action: "RESTAURANT_UPDATED",
            entityType: "restaurant",
            entityId: r.id,
            oldValue: prev,
            newValue: {
              nameEn: r.nameEn,
              gstin: r.gstin,
              status: r.status,
              hasShopLogo: Boolean(r.shopLogoUrl),
            },
          });
        }

        return { restaurant: r };
      })
    );
  } catch (err) {
    return fail(err);
  }
}
