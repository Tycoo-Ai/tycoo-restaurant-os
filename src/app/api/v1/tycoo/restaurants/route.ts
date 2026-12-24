import { randomUUID } from "crypto";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import {
  generate4DigitCode,
  generateOpaqueToken,
  hashPassword,
} from "@/lib/crypto";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { validateLogoDataUrl } from "@/lib/upload";

const createRestaurantSchema = z.object({
  nameEn: z.string().min(2).max(100),
  nameTa: z.string().max(100).optional().default(""),
  legalName: z.string().min(2).max(120).optional().default(""),
  address: z.string().max(240).optional().default(""),
  gstin: z.string().max(20).optional().default("00CCCCC0000C1Z0"),
  fssaiNumber: z.string().max(20).optional().default("00000000000000"),
  shopLogoUrl: z.string().max(700_000).nullable().optional().default(null),
  tableCount: z.number().int().min(1).max(100).default(4),
  gstRateBps: z.number().int().min(0).max(2800).default(500),
  adminName: z.string().min(2).max(80),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(6).max(80),
});

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || `shop-${Date.now()}`
  );
}

export async function GET() {
  try {
    await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const prisma = getPrisma();

    const rows = await prisma.restaurant.findMany({
      orderBy: { createdAt: "asc" },
    });

    const restaurants = await Promise.all(
      rows.map(async (r) => {
        const [admin, staffCount, stats] = await Promise.all([
          prisma.user.findFirst({
            where: { restaurantId: r.id, role: "RESTAURANT_ADMIN" },
          }),
          prisma.user.count({
            where: { restaurantId: r.id, isActive: true },
          }),
          withPgTenantContext(r.id, async (tx) => {
            const [
              tableCount,
              openVisitCount,
              orderCount,
              closedBills,
              settings,
            ] = await Promise.all([
              tx.diningTable.count({
                where: { restaurantId: r.id, isActive: true },
              }),
              tx.visit.count({ where: { restaurantId: r.id, status: "OPEN" } }),
              tx.order.count({ where: { restaurantId: r.id } }),
              tx.bill.findMany({
                where: { restaurantId: r.id, status: "PAID_CLOSED" },
                select: { grandTotalPaise: true },
              }),
              tx.restaurantSetting.findMany({ where: { restaurantId: r.id } }),
            ]);
            const revenuePaise = closedBills.reduce(
              (s, b) => s + Number(b.grandTotalPaise),
              0
            );
            const kv = new Map(settings.map((s) => [s.key, s.value]));
            return {
              tableCount,
              openVisitCount,
              orderCount,
              revenuePaise,
              gstin: String(kv.get("restaurant.gstin") ?? "00AAAAA0000A1Z0"),
              shopLogoUrl:
                (kv.get("restaurant.logo_url") as string | null) ?? null,
              gstRateBps: Number(kv.get("billing.gst_rate_bps") ?? 500),
            };
          }),
        ]);

        return {
          id: r.id,
          slug: r.slug,
          nameEn: r.nameEn,
          nameTa: r.nameTa,
          legalName: r.nameEn,
          address: "",
          gstin: stats.gstin,
          fssaiNumber: "00000000000000",
          shopLogoUrl: stats.shopLogoUrl,
          status: r.status,
          gstRateBps: stats.gstRateBps,
          serviceChargeEnabled: false,
          counterCode: r.dailyCounterCode,
          adminEmail: admin?.email ?? null,
          adminName: admin?.name ?? null,
          tableCount: stats.tableCount,
          openVisitCount: stats.openVisitCount,
          orderCount: stats.orderCount,
          revenuePaise: stats.revenuePaise,
          staffCount,
        };
      })
    );

    return ok({ source: "supabase-postgres", restaurants });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireStaffRoles(["TYCOO_OWNER", "TYCOO_SUPPORT"]);
    const body = await req.json();
    const parsed = createRestaurantSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Please enter valid restaurant details, table count, and admin credentials.",
        400,
        parsed.error.flatten()
      );
    }

    const validLogo = validateLogoDataUrl(parsed.data.shopLogoUrl);
    const prisma = getPrisma();
    const existingAdmin = await prisma.user.findUnique({
      where: { email: parsed.data.adminEmail.toLowerCase() },
    });
    if (existingAdmin) {
      throw new AppError(
        "VALIDATION_ERROR",
        "That admin email is already registered.",
        409
      );
    }

    const id = randomUUID();
    const baseSlug = toSlug(parsed.data.nameEn);
    const slugExists = await prisma.restaurant.findUnique({
      where: { slug: baseSlug },
    });
    const slug = slugExists
      ? `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}`
      : baseSlug;

    const restaurant = await prisma.restaurant.create({
      data: {
        id,
        slug,
        nameEn: parsed.data.nameEn.trim(),
        nameTa: parsed.data.nameTa.trim() || parsed.data.nameEn.trim(),
        status: "ACTIVE",
        timezone: "Asia/Kolkata",
        dailyCounterCode: generate4DigitCode(),
        dailyCounterCodeDate: new Date(),
      },
    });

    const adminUser = await prisma.user.create({
      data: {
        id: randomUUID(),
        restaurantId: id,
        email: parsed.data.adminEmail.toLowerCase(),
        name: parsed.data.adminName.trim(),
        role: "RESTAURANT_ADMIN",
        passwordHash: hashPassword(parsed.data.adminPassword),
        isActive: true,
      },
    });

    // Inside tenant-scoped transaction: save settings, tables, permanent shop-locked QRs, starter category
    await withPgTenantContext(id, async (tx) => {
      const settingsEntries: Array<{ key: string; value: string | number }> = [
        { key: "restaurant.gstin", value: parsed.data.gstin.trim() },
        {
          key: "restaurant.legal_name",
          value: parsed.data.legalName.trim() || restaurant.nameEn,
        },
        { key: "restaurant.address", value: parsed.data.address.trim() },
        { key: "restaurant.fssai", value: parsed.data.fssaiNumber.trim() },
        { key: "billing.gst_rate_bps", value: parsed.data.gstRateBps },
      ];
      if (validLogo) {
        settingsEntries.push({ key: "restaurant.logo_url", value: validLogo });
      }
      for (const s of settingsEntries) {
        await tx.restaurantSetting.create({
          data: {
            restaurantId: id,
            key: s.key,
            value: s.value,
            updatedBy: actor.userId,
          },
        });
      }

      for (let i = 1; i <= parsed.data.tableCount; i++) {
        const tbl = await tx.diningTable.create({
          data: {
            restaurantId: id,
            tableNumber: i,
            label: `Table ${i}`,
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

      await tx.menuCategory.create({
        data: {
          restaurantId: id,
          nameEn: "Menu Specials",
          nameTa: "சிறப்பு உணவுகள்",
          sortOrder: 1,
        },
      });
    });

    await prisma.auditLog.create({
      data: {
        restaurantId: id,
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: "RESTAURANT_CREATED",
        entityType: "restaurant",
        entityId: id,
        newValue: {
          nameEn: restaurant.nameEn,
          tableCount: parsed.data.tableCount,
          adminEmail: adminUser.email,
        },
      },
    });

    return ok({ restaurant, adminEmail: adminUser.email }, 201);
  } catch (err) {
    return fail(err);
  }
}
