import { randomUUID } from "crypto";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { hashPassword } from "@/lib/crypto";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const createStaffSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email(),
  password: z.string().min(6).max(80),
  role: z.enum(["KITCHEN", "CASHIER", "WAITER"]),
});

export async function GET() {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const users = ctx.db.users
          .filter((u) => u.restaurantId === ctx.restaurantId)
          .map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email,
            role: u.role,
            isActive: u.isActive,
          }));
        return { users };
      })
    );
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const restaurantId =
      staff.restaurantId ??
      (staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT"
        ? "11111111-1111-4111-8111-111111111111"
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }
    const body = await req.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Please fill valid staff details.",
        400
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const exists = ctx.db.users.find(
          (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase()
        );
        if (exists) {
          throw new AppError(
            "VALIDATION_ERROR",
            "An account with this email already exists.",
            409
          );
        }
        const user = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          name: parsed.data.name,
          email: parsed.data.email.toLowerCase(),
          role: parsed.data.role,
          passwordHash: hashPassword(parsed.data.password),
          isActive: true,
        };
        ctx.db.users.push(user);
        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "STAFF_CREATED",
          entityType: "user",
          entityId: user.id,
          oldValue: null,
          newValue: { email: user.email, role: user.role },
        });
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        };
      }),
      201
    );
  } catch (err) {
    return fail(err);
  }
}
