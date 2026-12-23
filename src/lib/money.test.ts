import { describe, it, expect } from "vitest";
import { calculateBillTotals, calculateLineTotals, formatInr } from "./money";
import { haversineDistanceMeters } from "./geo";

describe("Integer Paise Money & GST Engine", () => {
  it("calculates 5% GST tax-exclusive exactly in integer paise", () => {
    const line = calculateLineTotals({
      unitPricePaise: 12000, // ₹120
      quantity: 2,
      taxRateBps: 500, // 5%
      taxInclusive: false,
    });
    expect(line.lineSubtotalPaise).toBe(24000);
    expect(line.lineTaxPaise).toBe(1200); // ₹12
    expect(line.lineTotalPaise).toBe(25200); // ₹252
  });

  it("calculates 18% GST tax-inclusive accurately", () => {
    const line = calculateLineTotals({
      unitPricePaise: 11800,
      quantity: 1,
      taxRateBps: 1800,
      taxInclusive: true,
    });
    expect(line.lineSubtotalPaise).toBe(10000);
    expect(line.lineTaxPaise).toBe(1800);
    expect(line.lineTotalPaise).toBe(11800);
  });

  it("never adds an automatic service charge when disabled", () => {
    const bill = calculateBillTotals({
      subtotalPaise: 12500,
      taxTotalPaise: 625, // odd paisa split
      serviceChargeEnabled: false,
      serviceChargeBps: 1000, // even if someone passes bps, OFF means 0!
      roundToNearestRupee: true,
    });
    expect(bill.serviceChargePaise).toBe(0);
    expect(bill.cgstPaise + bill.sgstPaise).toBe(625);
    expect(bill.rawTotalPaise).toBe(13125);
    expect(bill.roundOffPaise).toBe(-25);
    expect(bill.grandTotalPaise).toBe(13100);
    expect(formatInr(bill.grandTotalPaise)).toBe("₹131");
  });

  it("computes geofence distance accurately for 200 m radius", () => {
    const same = haversineDistanceMeters(13.0418, 80.2341, 13.0418, 80.2341);
    const far = haversineDistanceMeters(13.0418, 80.2341, 13.05, 80.2341);
    expect(same).toBe(0);
    expect(far).toBeGreaterThan(200);
  });
});
