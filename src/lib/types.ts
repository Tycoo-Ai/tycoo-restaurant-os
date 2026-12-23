import type { DietaryType } from "@/components/ui/types";

export type UserRole =
  | "TYCOO_OWNER"
  | "TYCOO_SUPPORT"
  | "RESTAURANT_ADMIN"
  | "KITCHEN"
  | "CASHIER"
  | "WAITER";

export type RestaurantStatus = "ACTIVE" | "SUSPENDED";
export type QrStatus = "ACTIVE" | "REVOKED";
export type VisitStatus = "OPEN" | "CLOSED";
export type OrderStatus =
  | "PLACED"
  | "PREPARING"
  | "READY"
  | "SERVED"
  | "CANCELLED";
export type BillStatus = "OPEN" | "BILL_REQUESTED" | "PAID_CLOSED" | "VOID";
export type PaymentMethod = "CASH" | "UPI" | "CARD" | "OTHER";
export type WaiterCallType =
  | "CALL_WAITER"
  | "REQUEST_BILL"
  | "WATER"
  | "NAPKINS"
  | "OTHER";
export type WaiterCallStatus = "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
export type PresenceMethod = "GEOFENCE" | "COUNTER_CODE";
export type MealTag = "BREAKFAST" | "LUNCH" | "DINNER" | "ALL_DAY";

export interface RestaurantRecord {
  id: string;
  slug: string;
  nameEn: string;
  nameTa: string;
  legalName: string;
  address: string;
  gstin: string;
  fssaiNumber: string;
  shopLogoUrl: string | null;
  status: RestaurantStatus;
  timezone: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  gstRateBps: number;
  gstInclusive: boolean;
  roundToNearestRupee: boolean;
  serviceChargeEnabled: boolean;
  serviceChargeBps: number;
  defaultLang: "en" | "ta";
  counterCode: string;
  counterCodeRolloverTime: string;
  counterCodeRotatedAt: string;
  invoicePrefix: string;
  invoiceSeq: number;
  orderSeq: number;
}

export interface UserRecord {
  id: string;
  restaurantId: string | null;
  email: string;
  name: string;
  role: UserRole;
  passwordHash: string;
  isActive: boolean;
}

export interface TableRecord {
  id: string;
  restaurantId: string;
  tableNumber: number;
  label: string;
  capacity: number;
  isActive: boolean;
}

export interface QrCodeRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  token: string;
  status: QrStatus;
  createdBy: string;
  revokedAt: string | null;
  createdAt: string;
}

export interface MenuCategoryRecord {
  id: string;
  restaurantId: string;
  nameEn: string;
  nameTa: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MenuItemRecord {
  id: string;
  restaurantId: string;
  categoryId: string;
  nameEn: string;
  nameTa: string;
  descriptionEn: string;
  descriptionTa: string;
  dietaryType: DietaryType;
  dietaryTags: string[];
  mealTags: MealTag[];
  pricePaise: number;
  isSoldOut: boolean;
  version: number;
  isActive: boolean;
  sortOrder: number;
}

export interface VisitRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  status: VisitStatus;
  openedAt: string;
  closedAt: string | null;
}

export interface DiningGroupRecord {
  id: string;
  restaurantId: string;
  visitId: string;
  groupNumber: number;
  joinCode: string;
  status: VisitStatus;
  openedAt: string;
  closedAt: string | null;
}

export interface GuestSessionRecord {
  id: string;
  restaurantId: string;
  diningGroupId: string;
  sessionTokenHash: string;
  presenceVerifiedAt: string | null;
  presenceMethod: PresenceMethod | null;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
}

export interface CartItemRecord {
  id: string;
  restaurantId: string;
  guestSessionId: string;
  menuItemId: string;
  quantity: number;
  notes: string;
  updatedAt: string;
}

export interface OrderItemSnapshot {
  id: string;
  restaurantId: string;
  orderId: string;
  menuItemId: string;
  dishNameEn: string;
  dishNameTa: string;
  dietaryType: DietaryType;
  quantity: number;
  unitPricePaise: number;
  taxRateBps: number;
  taxInclusive: boolean;
  lineSubtotalPaise: number;
  lineTaxPaise: number;
  notes: string;
}

export interface OrderRecord {
  id: string;
  restaurantId: string;
  diningGroupId: string;
  guestSessionId: string;
  tableNumber: number;
  groupNumber: number;
  orderNumber: number;
  idempotencyKey: string;
  status: OrderStatus;
  subtotalPaise: number;
  taxTotalPaise: number;
  totalPaise: number;
  items: OrderItemSnapshot[];
  placedAt: string;
  preparingAt: string | null;
  readyAt: string | null;
  servedAt: string | null;
}

export interface BillRecord {
  id: string;
  restaurantId: string;
  diningGroupId: string;
  invoiceNumber: string | null;
  status: BillStatus;
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  serviceChargePaise: number;
  roundOffPaise: number;
  grandTotalPaise: number;
  gstinSnapshot: string;
  closeIdempotencyKey: string | null;
  closedBy: string | null;
  closedAt: string | null;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  restaurantId: string;
  billId: string;
  idempotencyKey: string;
  method: PaymentMethod;
  amountPaise: number;
  reference: string;
  recordedBy: string;
  createdAt: string;
}

export interface WaiterCallRecord {
  id: string;
  restaurantId: string;
  tableId: string;
  tableNumber: number;
  diningGroupId: string;
  groupNumber: number;
  callType: WaiterCallType;
  status: WaiterCallStatus;
  acknowledgedBy: string | null;
  resolvedBy: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface OutboxEventRecord {
  id: string;
  restaurantId: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  restaurantId: string | null;
  actorUserId: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValue: unknown;
  newValue: unknown;
  createdAt: string;
}

export interface RateLimitEntry {
  attempts: number;
  lockedUntil: number | null;
}
