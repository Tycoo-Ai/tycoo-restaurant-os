import { AppError, fail, ok } from "@/lib/api";
import { loginSchema } from "@/lib/contracts";
import { verifyPassword } from "@/lib/crypto";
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

    const db = getRawStore();
    const user = db.users.find(
      (u) =>
        u.email.toLowerCase() === parsed.data.email.toLowerCase() && u.isActive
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
