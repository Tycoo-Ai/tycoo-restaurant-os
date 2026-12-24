import { AppError, fail, ok } from "@/lib/api";
import { loginSchema } from "@/lib/contracts";
import { verifyPassword } from "@/lib/crypto";
import { getPrisma } from "@/lib/prisma";
import { setStaffCookie } from "@/lib/session";
import { getRawStore } from "@/lib/store";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Please enter a valid email and password.",
        400
      );
    }

    const email = parsed.data.email.toLowerCase();

    // Use live Supabase PostgreSQL when DATABASE_URL is configured
    if (process.env.DATABASE_URL) {
      const prisma = getPrisma();
      const pgUser = await prisma.user.findUnique({ where: { email } });
      if (pgUser) {
        if (
          !pgUser.isActive ||
          !verifyPassword(parsed.data.password, pgUser.passwordHash)
        ) {
          throw new AppError("UNAUTHORIZED", "Invalid email or password.", 401);
        }
        if (pgUser.restaurantId) {
          const rest = await prisma.restaurant.findUnique({
            where: { id: pgUser.restaurantId },
          });
          if (rest?.status === "SUSPENDED") {
            throw new AppError(
              "RESTAURANT_SUSPENDED",
              "This restaurant account is currently suspended.",
              403
            );
          }
        }
        await prisma.user.update({
          where: { id: pgUser.id },
          data: { lastLoginAt: new Date() },
        });
        await setStaffCookie({
          id: pgUser.id,
          restaurantId: pgUser.restaurantId,
          email: pgUser.email,
          name: pgUser.name,
          role: pgUser.role,
          passwordHash: pgUser.passwordHash,
          isActive: pgUser.isActive,
        });
        return ok({
          source: "supabase-postgres",
          user: {
            id: pgUser.id,
            name: pgUser.name,
            email: pgUser.email,
            role: pgUser.role,
            restaurantId: pgUser.restaurantId,
          },
        });
      }
    }

    // Fallback to local demo store accounts (kitchen/cashier/waiter quick-demo logins)
    const db = getRawStore();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === email && u.isActive
    );
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      throw new AppError("UNAUTHORIZED", "Invalid email or password.", 401);
    }

    if (user.restaurantId) {
      const rest = db.restaurants.find((r) => r.id === user.restaurantId);
      if (rest && rest.status === "SUSPENDED") {
        throw new AppError(
          "RESTAURANT_SUSPENDED",
          "This restaurant account is currently suspended.",
          403
        );
      }
    }

    await setStaffCookie(user);

    return ok({
      source: "local-demo-store",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        restaurantId: user.restaurantId,
      },
    });
  } catch (err) {
    return fail(err);
  }
}
