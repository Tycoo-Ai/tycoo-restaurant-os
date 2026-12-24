import { ok } from "@/lib/api";
import { getPrisma } from "@/lib/prisma";

export async function GET() {
  let dbStatus = "demo-memory";
  let stats: { restaurants: number; users: number } | undefined;

  if (process.env.DATABASE_URL) {
    try {
      const prisma = getPrisma();
      const [restaurants, users] = await Promise.all([
        prisma.restaurant.count(),
        prisma.user.count(),
      ]);
      dbStatus = "supabase-postgres-connected";
      stats = { restaurants, users };
    } catch (err) {
      dbStatus = `postgres-error: ${err instanceof Error ? err.message : "unknown"}`;
    }
  }

  return ok({
    status: "ok",
    service: "tycoo-dining",
    runtime: dbStatus,
    ...(stats ? { stats } : {}),
    timestamp: new Date().toISOString(),
  });
}
