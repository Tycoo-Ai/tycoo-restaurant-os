import { AppError, fail } from "@/lib/api";

// Permanent QR Rule: Once generated for a table in a shop, a QR code CANNOT be regenerated.
export async function POST() {
  return fail(
    new AppError(
      "IDEMPOTENCY_CONFLICT",
      "QR codes are permanent once created and cannot be regenerated.",
      409
    )
  );
}
