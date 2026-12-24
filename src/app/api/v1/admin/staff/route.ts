import { randomUUID } from "crypto";
import { z } from "zod";
import { AppError, fail, ok } from "@/lib/api";
import { hashPassword } from "@/lib/crypto";
import { getPrisma, withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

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
        ? DEFAULT_RESTAURANT_ID
        : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    if (process.env.DATABASE_URL) {
      const prisma = getPrisma();
      const users = await prisma.user.findMany({
        where: { restaurantId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
        },
      });
      return ok({ users });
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
        ? DEFAULT_RESTAURANT_ID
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

    if (process.env.DATABASE_URL) {
      const email = parsed.data.email.toLowerCase();
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const exists = await tx.user.findUnique({ where: { email } });
          if (exists) {
            throw new AppError(
              "VALIDATION_ERROR",
              "An account with this email already exists.",
              409
            );
          }
          const user = await tx.user.create({
            data: {
              restaurantId,
              name: parsed.data.name,
              email,
              role: parsed.data.role,
              passwordHash: hashPassword(parsed.data.password),
              isActive: true,
            },
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              isActive: true,
            },
          });
          await tx.auditLog.create({
            data: {
              restaurantId,
              actorUserId: staff.userId,
              actorRole: staff.role,
              action: "STAFF_CREATED",
              entityType: "user",
              entityId: user.id,
              newValue: { email: user.email, role: user.role },
            },
          });
          return user;
        }),
        201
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
