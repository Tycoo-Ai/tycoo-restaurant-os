import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

export const startVisitSchema = z.object({
  qrToken: z.string().min(6),
});

export const joinVisitSchema = z.object({
  qrToken: z.string().min(6),
  joinCode: z.string().regex(/^\d{4}$/, "Join code must be 4 digits"),
});

export const cartItemUpsertSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(0).max(50),
  notes: z.string().max(200).optional().default(""),
});

export const verifyPresenceSchema = z.discriminatedUnion("method", [
  z.object({
    method: z.literal("GEOFENCE"),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  }),
  z.object({
    method: z.literal("COUNTER_CODE"),
    code: z.string().regex(/^\d{4}$/, "Counter code must be 4 digits"),
  }),
]);

export const placeOrderSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
});

export const waiterCallSchema = z.object({
  callType: z.enum([
    "CALL_WAITER",
    "REQUEST_BILL",
    "WATER",
    "NAPKINS",
    "OTHER",
  ]),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(["PREPARING", "READY", "SERVED", "CANCELLED"]),
});

export const toggleSoldOutSchema = z.object({
  isSoldOut: z.boolean(),
});

export const updateWaiterCallSchema = z.object({
  status: z.enum(["ACKNOWLEDGED", "RESOLVED"]),
});

export const closeBillSchema = z.object({
  diningGroupId: z.string().min(1),
  paymentMethod: z.enum(["CASH", "UPI", "CARD", "OTHER"]),
  amountPaise: z.number().int().positive(),
  idempotencyKey: z.string().min(8).max(128),
  reference: z.string().max(120).optional().default(""),
});

export const createTableSchema = z.object({
  tableNumber: z.number().int().positive().max(999),
  label: z.string().max(60).optional().default(""),
  capacity: z.number().int().positive().max(30).optional().default(4),
});

export const qrActionSchema = z.object({
  tableId: z.string().min(1),
});

export const createMenuItemSchema = z.object({
  categoryId: z.string().min(1),
  nameEn: z.string().min(1).max(120),
  nameTa: z.string().max(120).optional().default(""),
  descriptionEn: z.string().max(300).optional().default(""),
  descriptionTa: z.string().max(300).optional().default(""),
  dietaryType: z.enum(["VEG", "EGG", "NON_VEG"]),
  dietaryTags: z.array(z.string()).optional().default([]),
  mealTags: z
    .array(z.enum(["BREAKFAST", "LUNCH", "DINNER", "ALL_DAY"]))
    .min(1)
    .default(["ALL_DAY"]),
  pricePaise: z.number().int().nonnegative(),
});

export const updateSettingsSchema = z.object({
  key: z.string().min(1).max(120),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
});
