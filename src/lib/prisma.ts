import { PrismaClient, Prisma } from "@prisma/client";
import { AppError } from "./api";

declare global {
  // eslint-disable-next-line no-var
  var __tycooPrisma: PrismaClient | undefined;
}

export function getPrisma(): PrismaClient {
  if (!globalThis.__tycooPrisma) {
    globalThis.__tycooPrisma = new PrismaClient();
  }
  return globalThis.__tycooPrisma;
}

/**
 * Mandatory PostgreSQL tenant-isolation wrapper for all restaurant-owned tables.
 * Sets `app.current_restaurant_id` transaction-locally (`is_local = true`) so
 * FORCE ROW LEVEL SECURITY applies safely even through PgBouncer/pooled connections.
 */
export async function withPgTenantContext<T>(
  restaurantId: string,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (!restaurantId || typeof restaurantId !== "string") {
    throw new AppError(
      "TENANT_ISOLATION_VIOLATION",
      "Missing tenant restaurantId context",
      403
    );
  }
  const prisma = getPrisma();
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${restaurantId}, true)`;
      return fn(tx);
    },
    { timeout: 15000 }
  );
}
