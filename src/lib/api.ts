import { NextResponse } from "next/server";
import { randomUUID } from "crypto";

export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "TENANT_ISOLATION_VIOLATION"
  | "QR_INVALID"
  | "QR_REVOKED"
  | "RESTAURANT_SUSPENDED"
  | "SESSION_CLOSED"
  | "SESSION_EXPIRED"
  | "JOIN_CODE_INVALID"
  | "JOIN_CODE_LOCKED"
  | "PRESENCE_REQUIRED"
  | "COUNTER_CODE_INVALID"
  | "COUNTER_CODE_LOCKED"
  | "ITEM_SOLD_OUT"
  | "PRICE_CHANGED"
  | "OUT_OF_MEAL_WINDOW"
  | "IDEMPOTENCY_CONFLICT"
  | "ORDER_ALREADY_SUBMITTED"
  | "PAYMENT_INVALID"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status: number = 400,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(
    {
      success: true,
      data,
      meta: { requestId: randomUUID() },
    },
    { status }
  );
}

export function fail(err: unknown) {
  const requestId = randomUUID();
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined ? { details: err.details } : {}),
        },
        meta: { requestId },
      },
      { status: err.status }
    );
  }
  console.error(`[API ${requestId}]`, err);
  const isProd = process.env.NODE_ENV === "production";
  const message = isProd
    ? "A server error occurred. Please check configuration and try again."
    : err instanceof Error
      ? err.message
      : "Unexpected server error";
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR" as ErrorCode,
        message,
      },
      meta: { requestId },
    },
    { status: 500 }
  );
}
