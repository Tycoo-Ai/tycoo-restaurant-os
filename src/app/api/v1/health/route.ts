import { ok } from "@/lib/api";

export async function GET() {
  return ok({
    status: "ok",
    service: "tycoo-ai-restaurant-os",
    runtime: process.env.DATABASE_URL
      ? "postgres-configured"
      : "local-demo-store",
    timestamp: new Date().toISOString(),
  });
}
