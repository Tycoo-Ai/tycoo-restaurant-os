import { describe, it, expect, beforeEach } from "vitest";
import {
  hashPassword,
  signPayload,
  verifyPassword,
  verifySignedPayload,
} from "./crypto";
import {
  DEMO_RESTAURANT_ID,
  SECOND_RESTAURANT_ID,
  assertRateLimit,
  createNewQrForTable,
  recordRateLimitFailure,
  resetStoreForTests,
  withTenantContext,
} from "./store";

describe("Tenant Isolation, Security & QR Lifecycle", () => {
  beforeEach(() => {
    resetStoreForTests();
  });

  it("throws when withTenantContext receives empty restaurantId", () => {
    expect(() => withTenantContext("", () => true)).toThrow(
      /Missing tenant restaurantId/
    );
  });

  it("strictly isolates menu items between Tenant A and Tenant B", () => {
    const tenantAItems = withTenantContext(DEMO_RESTAURANT_ID, (ctx) =>
      ctx.db.menuItems
        .filter((m) => m.restaurantId === ctx.restaurantId)
        .map((m) => m.id)
    );
    const tenantBItems = withTenantContext(SECOND_RESTAURANT_ID, (ctx) =>
      ctx.db.menuItems
        .filter((m) => m.restaurantId === ctx.restaurantId)
        .map((m) => m.id)
    );
    expect(tenantAItems).toContain("item-ghee-dosa");
    expect(tenantAItems).not.toContain("item-mbl-kari");
    expect(tenantBItems).toContain("item-mbl-kari");
    expect(tenantBItems).not.toContain("item-ghee-dosa");
  });

  it("enforces permanent QR codes (cannot regenerate) and blocks cross-shop table binding", () => {
    expect(() =>
      withTenantContext(DEMO_RESTAURANT_ID, (ctx) =>
        createNewQrForTable(ctx, "tbl-1-1", "u-tycoo-owner", "TYCOO_OWNER")
      )
    ).toThrow(/permanent QR code/);

    expect(() =>
      withTenantContext(DEMO_RESTAURANT_ID, (ctx) =>
        createNewQrForTable(ctx, "tbl-2-1", "u-tycoo-owner", "TYCOO_OWNER")
      )
    ).toThrow(/Cross-shop QR binding is forbidden/);
  });

  it("verifies scrypt password hashes and rejects tampered signed cookies", () => {
    const hash = hashPassword("Secret!123");
    expect(verifyPassword("Secret!123", hash)).toBe(true);
    expect(verifyPassword("Wrong", hash)).toBe(false);

    const signed = signPayload("abc.123");
    expect(verifySignedPayload(signed)).toBe("abc.123");
    expect(verifySignedPayload(`${signed}tamper`)).toBeNull();
  });

  it("locks out repeated failed join/counter code attempts", () => {
    const key = "join:tbl-1-1";
    for (let i = 0; i < 5; i++) {
      recordRateLimitFailure(key, 5, 60_000);
    }
    expect(() => assertRateLimit(key, 5, 60_000)).toThrow(
      /Too many invalid attempts/
    );
  });
});
