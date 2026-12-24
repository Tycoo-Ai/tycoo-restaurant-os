import QRCode from "qrcode";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { generateOpaqueToken } from "@/lib/crypto";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { validateLogoDataUrl } from "@/lib/upload";

const updateSchema = z.object({
  nameEn: z.string().min(2).max(100).optional(),
  nameTa: z.string().max(100).optional(),
  legalName: z.string().max(120).optional(),
  address: z.string().max(240).optional(),
  gstin: z.string().max(20).optional(),
  fssaiNumber: z.string().max(20).optional(),
  shopLogoUrl: z.string().max(700_000).nullable().optional(),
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
    const prisma = getPrisma();

    const r = await prisma.restaurant.findUnique({ where: { id } });
    if (!r) {
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
    }

    const [tenantData, staff, auditLogs] = await Promise.all([
      withPgTenantContext(id, async (tx) => {
        const [tables, qrs, openVisits, settings] = await Promise.all([
          tx.diningTable.findMany({
            where: { restaurantId: id, isActive: true },
            orderBy: { tableNumber: "asc" },
          }),
          tx.qrCode.findMany({ where: { restaurantId: id, status: "ACTIVE" } }),
          tx.visit.findMany({ where: { restaurantId: id, status: "OPEN" } }),
          tx.restaurantSetting.findMany({ where: { restaurantId: id } }),
        ]);

        const qrMap = new Map(qrs.map((q) => [q.tableId, q]));
        const openTableIds = new Set(openVisits.map((v) => v.tableId));
        const kv = new Map(settings.map((s) => [s.key, s.value]));

        const enrichedTables = await Promise.all(
          tables.map(async (t) => {
            const qr = qrMap.get(t.id);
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
              id: t.id,
              tableNumber: t.tableNumber,
              label: t.label,
              occupied: openTableIds.has(t.id),
              qrToken: qr?.token ?? null,
              qrUrl,
              qrSvg,
            };
          })
        );

        return {
          tables: enrichedTables,
          gstin: String(kv.get("restaurant.gstin") ?? "00AAAAA0000A1Z0"),
          legalName: String(kv.get("restaurant.legal_name") ?? r.nameEn),
          address: String(kv.get("restaurant.address") ?? ""),
          fssaiNumber: String(kv.get("restaurant.fssai") ?? "00000000000000"),
          shopLogoUrl: (kv.get("restaurant.logo_url") as string | null) ?? null,
          gstRateBps: Number(kv.get("billing.gst_rate_bps") ?? 500),
        };
      }),
      prisma.user.findMany({
        where: { restaurantId: id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      }),
      prisma.auditLog.findMany({
        where: { restaurantId: id },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ]);

    return ok({
      source: "supabase-postgres",
      restaurant: {
        id: r.id,
        slug: r.slug,
        nameEn: r.nameEn,
        nameTa: r.nameTa,
        legalName: tenantData.legalName,
        address: tenantData.address,
        gstin: tenantData.gstin,
        fssaiNumber: tenantData.fssaiNumber,
        shopLogoUrl: tenantData.shopLogoUrl,
        status: r.status,
        gstRateBps: tenantData.gstRateBps,
        counterCode: r.dailyCounterCode,
      },
      tables: tenantData.tables,
      staff,
      auditLogs,
    });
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

    // Permanent QR Rule: Regeneration is strictly blocked.
    if (parsed.data.regenerateQrTableId) {
      throw new AppError(
        "IDEMPOTENCY_CONFLICT",
        "QR codes are permanent once created and locked to this shop. Regeneration is disabled.",
        409
      );
    }

    const prisma = getPrisma();
    const r = await prisma.restaurant.findUnique({ where: { id } });
    if (!r) {
      throw new AppError("NOT_FOUND", "Restaurant not found.", 404);
    }

    if (
      parsed.data.nameEn !== undefined ||
      parsed.data.nameTa !== undefined ||
      parsed.data.status !== undefined
    ) {
      await prisma.restaurant.update({
        where: { id },
        data: {
          ...(parsed.data.nameEn !== undefined
            ? { nameEn: parsed.data.nameEn }
            : {}),
          ...(parsed.data.nameTa !== undefined
            ? { nameTa: parsed.data.nameTa }
            : {}),
          ...(parsed.data.status !== undefined
            ? { status: parsed.data.status }
            : {}),
        },
      });
    }

    await withPgTenantContext(id, async (tx) => {
      const upserts: Array<{ key: string; value: string | number | null }> = [];
      if (parsed.data.legalName !== undefined)
        upserts.push({
          key: "restaurant.legal_name",
          value: parsed.data.legalName,
        });
      if (parsed.data.address !== undefined)
        upserts.push({ key: "restaurant.address", value: parsed.data.address });
      if (parsed.data.gstin !== undefined)
        upserts.push({ key: "restaurant.gstin", value: parsed.data.gstin });
      if (parsed.data.fssaiNumber !== undefined)
        upserts.push({
          key: "restaurant.fssai",
          value: parsed.data.fssaiNumber,
        });
      if (parsed.data.gstRateBps !== undefined)
        upserts.push({
          key: "billing.gst_rate_bps",
          value: parsed.data.gstRateBps,
        });
      if (parsed.data.shopLogoUrl !== undefined) {
        const cleanLogo = validateLogoDataUrl(parsed.data.shopLogoUrl);
        upserts.push({ key: "restaurant.logo_url", value: cleanLogo });
      }

      for (const s of upserts) {
        if (s.value === null) continue;
        await tx.restaurantSetting.upsert({
          where: { restaurantId_key: { restaurantId: id, key: s.key } },
          update: { value: s.value, updatedBy: actor.userId },
          create: {
            restaurantId: id,
            key: s.key,
            value: s.value,
            updatedBy: actor.userId,
          },
        });
      }

      if (parsed.data.addTable) {
        const existing = await tx.diningTable.findMany({
          where: { restaurantId: id },
          select: { tableNumber: true },
        });
        const nextNum =
          existing.length > 0
            ? Math.max(...existing.map((t) => t.tableNumber)) + 1
            : 1;
        const tbl = await tx.diningTable.create({
          data: {
            restaurantId: id,
            tableNumber: nextNum,
            label: `Table ${nextNum}`,
            capacity: 4,
            isActive: true,
          },
        });
        await tx.qrCode.create({
          data: {
            restaurantId: id,
            tableId: tbl.id,
            token: generateOpaqueToken(16),
            status: "ACTIVE",
            createdBy: actor.userId,
          },
        });
      }
    });

    await prisma.auditLog.create({
      data: {
        restaurantId: id,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: parsed.data.addTable
          ? "TABLE_AND_QR_ADDED"
          : "RESTAURANT_UPDATED",
        entityType: "restaurant",
        entityId: id,
        newValue: {
          nameEn: parsed.data.nameEn,
          status: parsed.data.status,
          addTable: Boolean(parsed.data.addTable),
        },
      },
    });

    return ok({ updated: true, id });
  } catch (err) {
    return fail(err);
  }
}
