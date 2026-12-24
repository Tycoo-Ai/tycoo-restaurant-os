import { randomUUID } from "crypto";
import { AppError, fail, ok } from "@/lib/api";
import { createMenuItemSchema } from "@/lib/contracts";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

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
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const [categories, items] = await Promise.all([
            tx.menuCategory.findMany({
              where: { restaurantId, isActive: true },
              orderBy: { sortOrder: "asc" },
            }),
            tx.menuItem.findMany({
              where: { restaurantId, isActive: true },
              orderBy: { sortOrder: "asc" },
            }),
          ]);
          return { categories, items };
        })
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const categories = ctx.db.categories
          .filter((c) => c.restaurantId === ctx.restaurantId && c.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        const items = ctx.db.menuItems
          .filter((m) => m.restaurantId === ctx.restaurantId && m.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder);
        return { categories, items };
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
    const parsed = createMenuItemSchema.safeParse(body);
    if (!parsed.success) {
      throw new AppError("VALIDATION_ERROR", "Invalid menu item data.", 400);
    }

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const cat = await tx.menuCategory.findFirst({
            where: { restaurantId, id: parsed.data.categoryId },
          });
          if (!cat) {
            throw new AppError("NOT_FOUND", "Category not found.", 404);
          }
          const count = await tx.menuItem.count({ where: { restaurantId } });
          const item = await tx.menuItem.create({
            data: {
              restaurantId,
              categoryId: cat.id,
              nameEn: parsed.data.nameEn,
              nameTa: parsed.data.nameTa,
              descriptionEn: parsed.data.descriptionEn,
              descriptionTa: parsed.data.descriptionTa,
              dietaryType: parsed.data.dietaryType,
              dietaryTags: parsed.data.dietaryTags,
              mealTags: parsed.data.mealTags,
              pricePaise: parsed.data.pricePaise,
              isSoldOut: false,
              version: 1,
              isActive: true,
              sortOrder: count + 1,
            },
          });
          await tx.auditLog.create({
            data: {
              restaurantId,
              actorUserId: staff.userId,
              actorRole: staff.role,
              action: "MENU_ITEM_CREATED",
              entityType: "menu_item",
              entityId: item.id,
              newValue: { nameEn: item.nameEn, pricePaise: item.pricePaise },
            },
          });
          return item;
        }),
        201
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const cat = ctx.db.categories.find(
          (c) =>
            c.restaurantId === ctx.restaurantId &&
            c.id === parsed.data.categoryId
        );
        if (!cat) {
          throw new AppError("NOT_FOUND", "Category not found.", 404);
        }
        const item = {
          id: randomUUID(),
          restaurantId: ctx.restaurantId,
          categoryId: cat.id,
          nameEn: parsed.data.nameEn,
          nameTa: parsed.data.nameTa,
          descriptionEn: parsed.data.descriptionEn,
          descriptionTa: parsed.data.descriptionTa,
          dietaryType: parsed.data.dietaryType,
          dietaryTags: parsed.data.dietaryTags,
          mealTags: parsed.data.mealTags,
          pricePaise: parsed.data.pricePaise,
          isSoldOut: false,
          version: 1,
          isActive: true,
          sortOrder: ctx.db.menuItems.length + 1,
        };
        ctx.db.menuItems.push(item);
        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "MENU_ITEM_CREATED",
          entityType: "menu_item",
          entityId: item.id,
          oldValue: null,
          newValue: { nameEn: item.nameEn, pricePaise: item.pricePaise },
        });
        return item;
      }),
      201
    );
  } catch (err) {
    return fail(err);
  }
}
