// Strict integer-paise monetary arithmetic (1 INR = 100 paise). Never use floats for money.

export interface TaxCalculationInput {
  unitPricePaise: number;
  quantity: number;
  taxRateBps: number; // e.g., 500 = 5%, 1800 = 18%
  taxInclusive: boolean;
}

export interface TaxCalculationResult {
  lineSubtotalPaise: number; // pre-tax base amount in integer paise
  lineTaxPaise: number; // total GST in integer paise
  lineTotalPaise: number; // base + tax in integer paise
}

export function assertNonNegativeInteger(value: number, label: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative integer (got ${value})`);
  }
}

export function calculateLineTotals(
  input: TaxCalculationInput
): TaxCalculationResult {
  assertNonNegativeInteger(input.unitPricePaise, "unitPricePaise");
  assertNonNegativeInteger(input.quantity, "quantity");
  assertNonNegativeInteger(input.taxRateBps, "taxRateBps");

  const gross = input.unitPricePaise * input.quantity;
  if (!input.taxInclusive) {
    // Tax-exclusive: tax = round(gross * taxRateBps / 10000)
    const lineTaxPaise = Math.round((gross * input.taxRateBps) / 10000);
    return {
      lineSubtotalPaise: gross,
      lineTaxPaise,
      lineTotalPaise: gross + lineTaxPaise,
    };
  }

  // Tax-inclusive: base = round(gross * 10000 / (10000 + taxRateBps))
  const lineSubtotalPaise = Math.round(
    (gross * 10000) / (10000 + input.taxRateBps)
  );
  const lineTaxPaise = gross - lineSubtotalPaise;
  return {
    lineSubtotalPaise,
    lineTaxPaise,
    lineTotalPaise: gross,
  };
}

export interface BillTotals {
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  serviceChargePaise: number; // Always 0 unless explicitly enabled by restaurant setting
  rawTotalPaise: number;
  roundOffPaise: number; // Signed nearest-rupee adjustment (-49..+50)
  grandTotalPaise: number;
}

export function calculateBillTotals(params: {
  subtotalPaise: number;
  taxTotalPaise: number;
  serviceChargeEnabled: boolean;
  serviceChargeBps: number;
  roundToNearestRupee: boolean;
}): BillTotals {
  assertNonNegativeInteger(params.subtotalPaise, "subtotalPaise");
  assertNonNegativeInteger(params.taxTotalPaise, "taxTotalPaise");

  // Split GST evenly into CGST + SGST; odd paisa goes to CGST to preserve exact sum
  const sgstPaise = Math.floor(params.taxTotalPaise / 2);
  const cgstPaise = params.taxTotalPaise - sgstPaise;

  // Service charge is OFF by default and never auto-applied
  const serviceChargePaise =
    params.serviceChargeEnabled && params.serviceChargeBps > 0
      ? Math.round((params.subtotalPaise * params.serviceChargeBps) / 10000)
      : 0;

  const rawTotalPaise =
    params.subtotalPaise + cgstPaise + sgstPaise + serviceChargePaise;

  let roundOffPaise = 0;
  let grandTotalPaise = rawTotalPaise;
  if (params.roundToNearestRupee) {
    grandTotalPaise = Math.round(rawTotalPaise / 100) * 100;
    roundOffPaise = grandTotalPaise - rawTotalPaise;
  }

  return {
    subtotalPaise: params.subtotalPaise,
    cgstPaise,
    sgstPaise,
    serviceChargePaise,
    rawTotalPaise,
    roundOffPaise,
    grandTotalPaise,
  };
}

export function formatInr(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rem = abs % 100;
  if (rem === 0) return `${sign}₹${rupees}`;
  return `${sign}₹${rupees}.${String(rem).padStart(2, "0")}`;
}
