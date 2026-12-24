import { randomUUID } from "crypto";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { generate4DigitCode, hashPassword } from "@/lib/crypto";
import { validateLogoDataUrl } from "@/lib/upload";
import { requireStaffRoles } from "@/lib/session";
import {
  createNewQrForTable,
  getRawStore,
  withTenantContext,
} from "@/lib/store";

const createRestaurantSchema = z.object({
  nameEn: z.string().min(2).max(100),
  nameTa: z.string().max(100).optional().default(""),
  legalName: z.string().min(2).max(120).optional().default(""),
  address: z.string().max(240).optional().default(""),
  gstin: z.string().max(20).optional().default("00CCCCC0000C1Z0"),
  fssaiNumber: z.string().max(20).optional().default("00000000000000"),
  shopLogoUrl: z.string().max(500_000).nullable().optional().default(null),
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
    const db = getRawStore();

    const restaurants = db.restaurants.map((r) => {
      const admin = db.users.find(
        (u) => u.restaurantId === r.id && u.role === "RESTAURANT_ADMIN"
      );
      const closedBills = db.bills.filter(
        (b) => b.restaurantId === r.id && b.status === "PAID_CLOSED"
      );
      return {
        id: r.id,
        slug: r.slug,
        nameEn: r.nameEn,
        nameTa: r.nameTa,
        legalName: r.legalName,
        address: r.address,
        gstin: r.gstin,
        fssaiNumber: r.fssaiNumber,
        shopLogoUrl: r.shopLogoUrl,
        status: r.status,
        gstRateBps: r.gstRateBps,
        serviceChargeEnabled: r.serviceChargeEnabled,
        counterCode: r.counterCode,
        adminEmail: admin?.email ?? null,
        adminName: admin?.name ?? null,
        tableCount: db.tables.filter(
          (t) => t.restaurantId === r.id && t.isActive
        ).length,
        openVisitCount: db.visits.filter(
          (v) => v.restaurantId === r.id && v.status === "OPEN"
        ).length,
        orderCount: db.orders.filter((o) => o.restaurantId === r.id).length,
        revenuePaise: closedBills.reduce((s, b) => s + b.grandTotalPaise, 0),
        staffCount: db.users.filter(
          (u) => u.restaurantId === r.id && u.isActive
        ).length,
      };
    });

    return ok({ restaurants });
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

    const db = getRawStore();
    if (
      db.users.some(
        (u) => u.email.toLowerCase() === parsed.data.adminEmail.toLowerCase()
      )
    ) {
      throw new AppError(
        "VALIDATION_ERROR",
        "That admin email is already registered.",
        409
      );
    }

    const id = randomUUID();
    const baseSlug = toSlug(parsed.data.nameEn);
    const slug = db.restaurants.some((r) => r.slug === baseSlug)
      ? `${baseSlug}-${Math.floor(Math.random() * 900 + 100)}`
      : baseSlug;
    const now = new Date().toISOString();

    const record = {
      id,
      slug,
      nameEn: parsed.data.nameEn.trim(),
      nameTa: parsed.data.nameTa.trim() || parsed.data.nameEn.trim(),
      legalName: parsed.data.legalName.trim() || parsed.data.nameEn.trim(),
      address: parsed.data.address.trim(),
      gstin: parsed.data.gstin.trim(),
      fssaiNumber: parsed.data.fssaiNumber.trim(),
      shopLogoUrl: validateLogoDataUrl(parsed.data.shopLogoUrl),
      status: "ACTIVE" as const,
      timezone: "Asia/Kolkata",
      latitude: 13.0418,
      longitude: 80.2341,
      geofenceRadiusMeters: 200,
      gstRateBps: parsed.data.gstRateBps,
      gstInclusive: false,
      roundToNearestRupee: true,
      serviceChargeEnabled: false,
      serviceChargeBps: 0,
      defaultLang: "en" as const,
      counterCode: generate4DigitCode(),
      counterCodeRolloverTime: "04:00",
      counterCodeRotatedAt: now,
      invoicePrefix: slug.slice(0, 3).toUpperCase(),
      invoiceSeq: 1,
      orderSeq: 1,
    };

    db.restaurants.push(record);

    // Create initial Shop Admin login
    const adminUser = {
      id: randomUUID(),
      restaurantId: id,
      email: parsed.data.adminEmail.toLowerCase(),
      name: parsed.data.adminName.trim(),
      role: "RESTAURANT_ADMIN" as const,
      passwordHash: hashPassword(parsed.data.adminPassword),
      isActive: true,
    };
    db.users.push(adminUser);

    // Inside tenant context: create tables + unique QRs + starter category + audit log
    withTenantContext(id, (ctx) => {
      for (let i = 1; i <= parsed.data.tableCount; i++) {
        const tableId = randomUUID();
        ctx.db.tables.push({
          id: tableId,
          restaurantId: id,
          tableNumber: i,
          label: `Table ${i}`,
          capacity: 4,
          isActive: true,
        });
        createNewQrForTable(ctx, tableId, actor.userId, actor.role);
      }

      ctx.db.categories.push({
        id: randomUUID(),
        restaurantId: id,
        nameEn: "Menu Specials",
        nameTa: "சிறப்பு உணவுகள்",
        sortOrder: 1,
        isActive: true,
      });

      ctx.appendAudit({
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: "RESTAURANT_CREATED",
        entityType: "restaurant",
        entityId: id,
        oldValue: null,
        newValue: {
          nameEn: record.nameEn,
          tableCount: parsed.data.tableCount,
          adminEmail: adminUser.email,
        },
      });
    });

    return ok({ restaurant: record, adminEmail: adminUser.email }, 201);
  } catch (err) {
    return fail(err);
  }
}
