import { randomUUID } from "crypto";
import { AppError } from "./api";
import {
  generate4DigitCode,
  generateOpaqueToken,
  hashPassword,
} from "./crypto";
import { calculateBillTotals, calculateLineTotals } from "./money";
import type {
  AuditLogRecord,
  BillRecord,
  CartItemRecord,
  DiningGroupRecord,
  GuestSessionRecord,
  MenuCategoryRecord,
  MenuItemRecord,
  OrderRecord,
  OutboxEventRecord,
  PaymentRecord,
  QrCodeRecord,
  RateLimitEntry,
  RestaurantRecord,
  TableRecord,
  UserRecord,
  VisitRecord,
  WaiterCallRecord,
} from "./types";

export interface TycooDatabaseState {
  restaurants: RestaurantRecord[];
  users: UserRecord[];
  tables: TableRecord[];
  qrCodes: QrCodeRecord[];
  categories: MenuCategoryRecord[];
  menuItems: MenuItemRecord[];
  visits: VisitRecord[];
  diningGroups: DiningGroupRecord[];
  guestSessions: GuestSessionRecord[];
  cartItems: CartItemRecord[];
  orders: OrderRecord[];
  bills: BillRecord[];
  payments: PaymentRecord[];
  waiterCalls: WaiterCallRecord[];
  outboxEvents: OutboxEventRecord[];
  auditLogs: AuditLogRecord[];
  rateLimits: Record<string, RateLimitEntry>;
}

const DEMO_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";
const SECOND_RESTAURANT_ID = "22222222-2222-4222-8222-222222222222";

function createSeedState(): TycooDatabaseState {
  const now = new Date().toISOString();

  const restaurants: RestaurantRecord[] = [
    {
      id: DEMO_RESTAURANT_ID,
      slug: "annapoorna-tiffin-house",
      nameEn: "Annapoorna Tiffin House",
      nameTa: "அன்னபூர்ணா டிபன் ஹவுஸ்",
      legalName: "Annapoorna Foods Pvt Ltd (Demo)",
      address: "12 Anna Salai, T. Nagar, Chennai 600017",
      gstin: "00AAAAA0000A1Z0",
      fssaiNumber: "00000000000000",
      shopLogoUrl: null,
      status: "ACTIVE",
      timezone: "Asia/Kolkata",
      latitude: 13.0418,
      longitude: 80.2341,
      geofenceRadiusMeters: 200,
      gstRateBps: 500, // 5% GST default without ITC
      gstInclusive: false, // Tax-exclusive default ("GST extra")
      roundToNearestRupee: true,
      serviceChargeEnabled: false, // OFF by default, never auto-added
      serviceChargeBps: 0,
      defaultLang: "en",
      counterCode: "2468",
      counterCodeRolloverTime: "04:00",
      counterCodeRotatedAt: now,
      invoicePrefix: "INV",
      invoiceSeq: 1,
      orderSeq: 100,
    },
    {
      id: SECOND_RESTAURANT_ID,
      slug: "madurai-banana-leaf",
      nameEn: "Madurai Banana Leaf",
      nameTa: "மதுரை வாழை இலை",
      legalName: "Madurai Leaf Dining (Demo)",
      address: "45 West Masi St, Madurai 625001",
      gstin: "00BBBBB0000B1Z0",
      fssaiNumber: "00000000000000",
      shopLogoUrl: null,
      status: "ACTIVE",
      timezone: "Asia/Kolkata",
      latitude: 9.9252,
      longitude: 78.1198,
      geofenceRadiusMeters: 200,
      gstRateBps: 500,
      gstInclusive: false,
      roundToNearestRupee: true,
      serviceChargeEnabled: false,
      serviceChargeBps: 0,
      defaultLang: "ta",
      counterCode: "1357",
      counterCodeRolloverTime: "04:00",
      counterCodeRotatedAt: now,
      invoicePrefix: "MBL",
      invoiceSeq: 1,
      orderSeq: 1,
    },
  ];

  const users: UserRecord[] = [
    {
      id: "u-tycoo-owner",
      restaurantId: null,
      email: "owner@tycoo.local",
      name: "Tycoo Owner",
      role: "TYCOO_OWNER",
      passwordHash: hashPassword("TycooOwner!2026"),
      isActive: true,
    },
    {
      id: "u-admin-1",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "admin@annapoorna.local",
      name: "Karthik Admin",
      role: "RESTAURANT_ADMIN",
      passwordHash: hashPassword("Admin!2026"),
      isActive: true,
    },
    {
      id: "u-kitchen-1",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "kitchen@annapoorna.local",
      name: "Murugan Chef",
      role: "KITCHEN",
      passwordHash: hashPassword("Kitchen!2026"),
      isActive: true,
    },
    {
      id: "u-cashier-1",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "cashier@annapoorna.local",
      name: "Priya Cashier",
      role: "CASHIER",
      passwordHash: hashPassword("Cashier!2026"),
      isActive: true,
    },
    {
      id: "u-waiter-1",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "waiter@annapoorna.local",
      name: "Suresh Waiter",
      role: "WAITER",
      passwordHash: hashPassword("Waiter!2026"),
      isActive: true,
    },
    {
      id: "u-admin-2",
      restaurantId: SECOND_RESTAURANT_ID,
      email: "admin@madurai.local",
      name: "Selvam Admin",
      role: "RESTAURANT_ADMIN",
      passwordHash: hashPassword("Admin!2026"),
      isActive: true,
    },
  ];

  const tables: TableRecord[] = [];
  const qrCodes: QrCodeRecord[] = [];

  for (let i = 1; i <= 6; i++) {
    const tableId = `tbl-1-${i}`;
    tables.push({
      id: tableId,
      restaurantId: DEMO_RESTAURANT_ID,
      tableNumber: i,
      label: `Table ${i}`,
      capacity: i <= 2 ? 2 : 4,
      isActive: true,
    });
    qrCodes.push({
      id: `qr-1-${i}`,
      restaurantId: DEMO_RESTAURANT_ID,
      tableId,
      token: `annapoorna-t${i}-demo`,
      status: "ACTIVE",
      createdBy: "u-tycoo-owner",
      revokedAt: null,
      createdAt: now,
    });
  }

  for (let i = 1; i <= 4; i++) {
    const tableId = `tbl-2-${i}`;
    tables.push({
      id: tableId,
      restaurantId: SECOND_RESTAURANT_ID,
      tableNumber: i,
      label: `Table ${i}`,
      capacity: 4,
      isActive: true,
    });
    qrCodes.push({
      id: `qr-2-${i}`,
      restaurantId: SECOND_RESTAURANT_ID,
      tableId,
      token: `madurai-t${i}-demo`,
      status: "ACTIVE",
      createdBy: "u-tycoo-owner",
      revokedAt: null,
      createdAt: now,
    });
  }

  const categories: MenuCategoryRecord[] = [
    {
      id: "cat-tiffin",
      restaurantId: DEMO_RESTAURANT_ID,
      nameEn: "Tiffin & Dosa",
      nameTa: "டிபன் & தோசை",
      sortOrder: 1,
      isActive: true,
    },
    {
      id: "cat-meals",
      restaurantId: DEMO_RESTAURANT_ID,
      nameEn: "Meals & Parotta",
      nameTa: "சாப்பாடு & பரோட்டா",
      sortOrder: 2,
      isActive: true,
    },
    {
      id: "cat-drinks",
      restaurantId: DEMO_RESTAURANT_ID,
      nameEn: "Filter Coffee & Drinks",
      nameTa: "பில்டர் காபி & பானங்கள்",
      sortOrder: 3,
      isActive: true,
    },
    {
      id: "cat-mbl-1",
      restaurantId: SECOND_RESTAURANT_ID,
      nameEn: "Madurai Specials",
      nameTa: "மதுரை சிறப்பு",
      sortOrder: 1,
      isActive: true,
    },
  ];

  const menuItems: MenuItemRecord[] = [
    {
      id: "item-ghee-dosa",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-tiffin",
      nameEn: "Ghee Roast Dosa",
      nameTa: "நெய் ரோஸ்ட் தோசை",
      descriptionEn:
        "Crisp golden dosa roasted in pure cow ghee, served with sambar & 3 chutneys.",
      descriptionTa:
        "சுத்தமான நெய்யில் சுட்ட மொறுமொறுப்பான தோசை, சாம்பார் மற்றும் 3 சட்னியுடன்.",
      dietaryType: "VEG",
      dietaryTags: ["GLUTEN_FREE"],
      mealTags: ["ALL_DAY", "BREAKFAST", "DINNER"],
      pricePaise: 12000,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 1,
    },
    {
      id: "item-idli",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-tiffin",
      nameEn: "Mallipoo Idli (2 pcs)",
      nameTa: "மல்லிப்பூ இட்லி (2)",
      descriptionEn:
        "Soft steamed jasmine idlis with hot sambar and fresh coconut chutney.",
      descriptionTa: "பஞ்சு போன்ற ஆவியில் வேக வைத்த இட்லி, சூடான சாம்பாருடன்.",
      dietaryType: "VEG",
      dietaryTags: ["JAIN", "NO_ONION_GARLIC"],
      mealTags: ["ALL_DAY", "BREAKFAST"],
      pricePaise: 6000,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 2,
    },
    {
      id: "item-pongal",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-tiffin",
      nameEn: "Ven Pongal",
      nameTa: "வெண் பொங்கல்",
      descriptionEn:
        "Slow-cooked rice & moong dal tempered with black pepper, cumin, cashews & ghee.",
      descriptionTa:
        "மிளகு, சீரகம், முந்திரி மற்றும் நெய் தாளித்த சூடான வெண் பொங்கல்.",
      dietaryType: "VEG",
      dietaryTags: ["SATTVIC", "NO_ONION_GARLIC"],
      mealTags: ["ALL_DAY", "BREAKFAST"],
      pricePaise: 8500,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 3,
    },
    {
      id: "item-medu-vada",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-tiffin",
      nameEn: "Crispy Medu Vada (2 pcs)",
      nameTa: "மெது வடை (2)",
      descriptionEn:
        "Golden urad dal fritters crisp outside and fluffy inside.",
      descriptionTa:
        "வெளியே மொறுமொறுப்பாகவும் உள்ளே மென்மையாகவும் இருக்கும் உளுந்து வடை.",
      dietaryType: "VEG",
      dietaryTags: ["NO_ONION_GARLIC"],
      mealTags: ["ALL_DAY", "BREAKFAST"],
      pricePaise: 6500,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 4,
    },
    {
      id: "item-egg-kothu",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-meals",
      nameEn: "Egg Kothu Parotta",
      nameTa: "முட்டை கொத்து பரோட்டா",
      descriptionEn:
        "Minced flaky parotta tossed with spiced eggs, onions, and salna.",
      descriptionTa:
        "மசாலா முட்டை, வெங்காயம் மற்றும் சால்னாவுடன் கொத்திய பரோட்டா.",
      dietaryType: "EGG",
      dietaryTags: ["SPICY"],
      mealTags: ["ALL_DAY", "LUNCH", "DINNER"],
      pricePaise: 16000,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 5,
    },
    {
      id: "item-chicken-biryani",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-meals",
      nameEn: "Seeraga Samba Chicken Biryani",
      nameTa: "சீரக சம்பா சிக்கன் பிரியாணி",
      descriptionEn:
        "Aromatic Dindigul-style seeraga samba biryani with raita & brinjal gravy.",
      descriptionTa:
        "திண்டுக்கல் சுவையில் மணமணக்கும் சீரக சம்பா சிக்கன் பிரியாணி.",
      dietaryType: "NON_VEG",
      dietaryTags: ["SIGNATURE"],
      mealTags: ["ALL_DAY", "LUNCH", "DINNER"],
      pricePaise: 24000,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 6,
    },
    {
      id: "item-veg-meals",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-meals",
      nameEn: "Full South Indian Veg Meals",
      nameTa: "சைவ முழு சாப்பாடு",
      descriptionEn:
        "Steamed rice, sambar, rasam, kara kuzhambu, poriyal, kootu, curd & appalam.",
      descriptionTa:
        "சாதம், சாம்பார், ரசம், கார குழம்பு, பொரியல், கூட்டு, தயிர் மற்றும் அப்பளம்.",
      dietaryType: "VEG",
      dietaryTags: ["VALUE"],
      mealTags: ["ALL_DAY", "LUNCH"],
      pricePaise: 15000,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 7,
    },
    {
      id: "item-filter-coffee",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-drinks",
      nameEn: "Degree Filter Coffee",
      nameTa: "டிகிரி பில்டர் காபி",
      descriptionEn:
        "Classic brass-tumbler frothy South Indian chicory-blend filter coffee.",
      descriptionTa:
        "பாரம்பரிய பித்தளை டவரா டம்ளரில் நுரை பொங்கும் பில்டர் காபி.",
      dietaryType: "VEG",
      dietaryTags: ["HOT"],
      mealTags: ["ALL_DAY"],
      pricePaise: 4500,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 8,
    },
    {
      id: "item-jigarthanda",
      restaurantId: DEMO_RESTAURANT_ID,
      categoryId: "cat-drinks",
      nameEn: "Special Jigarthanda",
      nameTa: "ஸ்பெஷல் ஜிகர்தண்டா",
      descriptionEn:
        "Chilled almond gum, nannari syrup, reduced milk, and house ice cream.",
      descriptionTa:
        "பாதாம் பிசின், நன்னாரி மற்றும் சுண்டக் காய்ச்சிய பாலுடன் குளிர் ஜிகர்தண்டா.",
      dietaryType: "VEG",
      dietaryTags: ["COLD"],
      mealTags: ["ALL_DAY"],
      pricePaise: 9500,
      isSoldOut: true, // Demonstrates live sold-out card cleanly
      version: 1,
      isActive: true,
      sortOrder: 9,
    },
    {
      id: "item-mbl-kari",
      restaurantId: SECOND_RESTAURANT_ID,
      categoryId: "cat-mbl-1",
      nameEn: "Madurai Kari Dosa",
      nameTa: "மதுரை கறி தோசை",
      descriptionEn: "Thick layered dosa topped with spiced mutton keema.",
      descriptionTa: "மட்டன் கைமா மசாலாவுடன் தடிமனான மதுரை கறி தோசை.",
      dietaryType: "NON_VEG",
      dietaryTags: ["SIGNATURE"],
      mealTags: ["ALL_DAY", "DINNER"],
      pricePaise: 26000,
      isSoldOut: false,
      version: 1,
      isActive: true,
      sortOrder: 1,
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: "aud-init-1",
      restaurantId: DEMO_RESTAURANT_ID,
      actorUserId: "u-tycoo-owner",
      actorRole: "TYCOO_OWNER",
      action: "RESTAURANT_CREATED",
      entityType: "restaurant",
      entityId: DEMO_RESTAURANT_ID,
      oldValue: null,
      newValue: {
        nameEn: "Annapoorna Tiffin House",
        tables: 6,
        gstRateBps: 500,
      },
      createdAt: now,
    },
  ];

  return {
    restaurants,
    users,
    tables,
    qrCodes,
    categories,
    menuItems,
    visits: [],
    diningGroups: [],
    guestSessions: [],
    cartItems: [],
    orders: [],
    bills: [],
    payments: [],
    waiterCalls: [],
    outboxEvents: [],
    auditLogs,
    rateLimits: {},
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __tycooState: TycooDatabaseState | undefined;
}

export function getRawStore(): TycooDatabaseState {
  if (!globalThis.__tycooState) {
    globalThis.__tycooState = createSeedState();
  }
  return globalThis.__tycooState;
}

export function resetStoreForTests(): void {
  globalThis.__tycooState = createSeedState();
}

export interface TenantContext {
  restaurantId: string;
  db: TycooDatabaseState;
  getRestaurant(): RestaurantRecord;
  emitEvent(eventType: string, payload: Record<string, unknown>): void;
  appendAudit(
    entry: Omit<AuditLogRecord, "id" | "restaurantId" | "createdAt">
  ): void;
}

/**
 * Mandatory tenant-isolation wrapper mirroring PostgreSQL FORCE RLS +
 * SELECT set_config('app.current_restaurant_id', $1, true).
 */
export function withTenantContext<T>(
  restaurantId: string,
  fn: (ctx: TenantContext) => T
): T {
  if (!restaurantId || typeof restaurantId !== "string") {
    throw new AppError(
      "TENANT_ISOLATION_VIOLATION",
      "Missing tenant restaurantId context",
      403
    );
  }
  const db = getRawStore();
  const restaurant = db.restaurants.find((r) => r.id === restaurantId);
  if (!restaurant) {
    throw new AppError("NOT_FOUND", "Restaurant not found", 404);
  }

  const ctx: TenantContext = {
    restaurantId,
    db,
    getRestaurant() {
      return restaurant;
    },
    emitEvent(eventType, payload) {
      db.outboxEvents.push({
        id: randomUUID(),
        restaurantId,
        eventType,
        payload,
        createdAt: new Date().toISOString(),
      });
      if (db.outboxEvents.length > 500) {
        db.outboxEvents.splice(0, db.outboxEvents.length - 500);
      }
    },
    appendAudit(entry) {
      db.auditLogs.unshift({
        id: randomUUID(),
        restaurantId,
        ...entry,
        createdAt: new Date().toISOString(),
      });
    },
  };

  return fn(ctx);
}

export function assertRateLimit(
  key: string,
  maxAttempts = 5,
  lockoutMs = 10 * 60 * 1000
): void {
  const db = getRawStore();
  const entry = db.rateLimits[key];
  if (entry?.lockedUntil && entry.lockedUntil > Date.now()) {
    throw new AppError(
      "JOIN_CODE_LOCKED",
      "Too many invalid attempts. Please wait a few minutes and try again.",
      429
    );
  }
  if (entry?.lockedUntil && entry.lockedUntil <= Date.now()) {
    delete db.rateLimits[key];
  }
  void maxAttempts;
  void lockoutMs;
}

export function recordRateLimitFailure(
  key: string,
  maxAttempts = 5,
  lockoutMs = 10 * 60 * 1000
): void {
  const db = getRawStore();
  const current = db.rateLimits[key] ?? { attempts: 0, lockedUntil: null };
  current.attempts += 1;
  if (current.attempts >= maxAttempts) {
    current.lockedUntil = Date.now() + lockoutMs;
  }
  db.rateLimits[key] = current;
}

export function clearRateLimit(key: string): void {
  delete getRawStore().rateLimits[key];
}

export function computeGroupBill(ctx: TenantContext, diningGroupId: string) {
  const restaurant = ctx.getRestaurant();
  const orders = ctx.db.orders.filter(
    (o) =>
      o.restaurantId === ctx.restaurantId &&
      o.diningGroupId === diningGroupId &&
      o.status !== "CANCELLED"
  );
  const subtotalPaise = orders.reduce((sum, o) => sum + o.subtotalPaise, 0);
  const taxTotalPaise = orders.reduce((sum, o) => sum + o.taxTotalPaise, 0);
  const totals = calculateBillTotals({
    subtotalPaise,
    taxTotalPaise,
    serviceChargeEnabled: restaurant.serviceChargeEnabled,
    serviceChargeBps: restaurant.serviceChargeBps,
    roundToNearestRupee: restaurant.roundToNearestRupee,
  });
  return { orders, ...totals };
}

export function ensureCartSummary(ctx: TenantContext, guestSessionId: string) {
  const restaurant = ctx.getRestaurant();
  const rows = ctx.db.cartItems.filter(
    (c) =>
      c.restaurantId === ctx.restaurantId && c.guestSessionId === guestSessionId
  );

  const items = rows
    .map((row) => {
      const dish = ctx.db.menuItems.find(
        (m) => m.restaurantId === ctx.restaurantId && m.id === row.menuItemId
      );
      if (!dish) return null;
      const calc = calculateLineTotals({
        unitPricePaise: dish.pricePaise,
        quantity: row.quantity,
        taxRateBps: restaurant.gstRateBps,
        taxInclusive: restaurant.gstInclusive,
      });
      return {
        menuItemId: dish.id,
        nameEn: dish.nameEn,
        nameTa: dish.nameTa,
        dietaryType: dish.dietaryType,
        unitPricePaise: dish.pricePaise,
        quantity: row.quantity,
        notes: row.notes,
        isSoldOut: dish.isSoldOut,
        ...calc,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotalPaise = items.reduce((sum, i) => sum + i.lineSubtotalPaise, 0);
  const taxTotalPaise = items.reduce((sum, i) => sum + i.lineTaxPaise, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    items,
    itemCount,
    subtotalPaise,
    taxTotalPaise,
    totalPaise: subtotalPaise + taxTotalPaise,
    gstRateBps: restaurant.gstRateBps,
    gstExclusive: !restaurant.gstInclusive,
  };
}

export function createNewQrForTable(
  ctx: TenantContext,
  tableId: string,
  actorUserId: string,
  actorRole: string
): QrCodeRecord {
  const existingActive = ctx.db.qrCodes.find(
    (q) =>
      q.restaurantId === ctx.restaurantId &&
      q.tableId === tableId &&
      q.status === "ACTIVE"
  );
  // Permanent QR Rule: Once created for a table in a shop, it cannot be regenerated.
  if (existingActive) {
    throw new AppError(
      "IDEMPOTENCY_CONFLICT",
      "This table already has a permanent QR code bound to this shop. Regeneration is disabled.",
      409
    );
  }

  // Strict Shop Binding Rule: A table's QR can NEVER merge with or link to another shop.
  const table = ctx.db.tables.find(
    (t) => t.restaurantId === ctx.restaurantId && t.id === tableId
  );
  if (!table) {
    throw new AppError(
      "TENANT_ISOLATION_VIOLATION",
      "Table does not belong to this restaurant. Cross-shop QR binding is forbidden.",
      403
    );
  }

  const now = new Date().toISOString();
  const next: QrCodeRecord = {
    id: randomUUID(),
    restaurantId: ctx.restaurantId,
    tableId,
    token: generateOpaqueToken(16),
    status: "ACTIVE",
    createdBy: actorUserId,
    revokedAt: null,
    createdAt: now,
  };
  ctx.db.qrCodes.push(next);
  ctx.appendAudit({
    actorUserId,
    actorRole,
    action: "QR_GENERATED",
    entityType: "qr_code",
    entityId: next.id,
    oldValue: null,
    newValue: {
      restaurantId: ctx.restaurantId,
      tableId,
      token: next.token,
      permanent: true,
    },
  });
  return next;
}

export { generate4DigitCode, DEMO_RESTAURANT_ID, SECOND_RESTAURANT_ID };
