import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { AppError, fail, ok } from "@/lib/api";
import { withPgTenantContext } from "@/lib/prisma";
import { requireStaffRoles } from "@/lib/session";
import { withTenantContext } from "@/lib/store";
import type { DietaryType } from "@/components/ui/types";
import type { MealTag } from "@/lib/types";

const DEFAULT_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_CSV = [
  "nameEn,nameTa,priceRupees,dietaryType,mealTags,descriptionEn",
  "Masala Dosa,மசாலா தோசை,110,VEG,ALL_DAY,Crisp dosa filled with spiced potato masala.",
  "Podi Idli,பொடி இட்லி,80,VEG,BREAKFAST|ALL_DAY,Mini idlis tossed in house ghee and gun powder.",
  "Egg Dosa,முட்டை தோசை,130,EGG,ALL_DAY,Savory dosa topped with spiced egg.",
  "Pepper Chicken Fry,மிளகு சிக்கன் வறுவல்,220,NON_VEG,LUNCH|DINNER,Fiery Chettinad black pepper chicken.",
].join("\n");

export async function GET() {
  return new NextResponse(SAMPLE_CSV, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition":
        'attachment; filename="tycoo-dish-library-template.csv"',
    },
  });
}

export async function POST(req: Request) {
  try {
    const staff = await requireStaffRoles([
      "RESTAURANT_ADMIN",
      "TYCOO_OWNER",
      "TYCOO_SUPPORT",
    ]);
    const isTycoo =
      staff.role === "TYCOO_OWNER" || staff.role === "TYCOO_SUPPORT";
    const restaurantId =
      staff.restaurantId ?? (isTycoo ? DEFAULT_RESTAURANT_ID : null);
    if (!restaurantId) {
      throw new AppError("VALIDATION_ERROR", "Missing restaurant scope.", 400);
    }

    const body = (await req.json()) as { csv?: string };
    const csv = body.csv?.trim() ?? "";
    if (!csv) {
      throw new AppError("VALIDATION_ERROR", "CSV content is empty.", 400);
    }

    const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) {
      throw new AppError(
        "VALIDATION_ERROR",
        "CSV must contain a header and at least one dish row.",
        400
      );
    }

    const validDiet = new Set<DietaryType>(["VEG", "EGG", "NON_VEG"]);
    const validMeal = new Set<MealTag>([
      "BREAKFAST",
      "LUNCH",
      "DINNER",
      "ALL_DAY",
    ]);

    if (process.env.DATABASE_URL) {
      return ok(
        await withPgTenantContext(restaurantId, async (tx) => {
          const defaultCat = await tx.menuCategory.findFirst({
            where: { restaurantId, isActive: true },
            orderBy: { sortOrder: "asc" },
          });
          if (!defaultCat) {
            throw new AppError(
              "NOT_FOUND",
              "Create a menu category first.",
              404
            );
          }
          const existingCount = await tx.menuItem.count({
            where: { restaurantId },
          });
          const imported: string[] = [];
          const skipped: string[] = [];

          for (let i = 1; i < lines.length; i++) {
            const cols = lines[i]!.split(",").map((c) => c.trim());
            const [nameEn, nameTa, priceRupeesRaw, dietRaw, mealRaw, descEn] =
              cols;
            const pricePaise = Math.round(Number(priceRupeesRaw) * 100);
            const dietaryType = (dietRaw?.toUpperCase() ||
              "VEG") as DietaryType;

            if (
              !nameEn ||
              !Number.isInteger(pricePaise) ||
              pricePaise < 0 ||
              !validDiet.has(dietaryType)
            ) {
              skipped.push(`Row ${i + 1}`);
              continue;
            }

            const mealTags = (mealRaw || "ALL_DAY")
              .split("|")
              .map((m) => m.trim().toUpperCase() as MealTag)
              .filter((m) => validMeal.has(m));

            await tx.menuItem.create({
              data: {
                restaurantId,
                categoryId: defaultCat.id,
                nameEn,
                nameTa: nameTa || nameEn,
                descriptionEn: descEn || "",
                descriptionTa: "",
                dietaryType,
                dietaryTags: [],
                mealTags: mealTags.length > 0 ? mealTags : ["ALL_DAY"],
                pricePaise,
                isSoldOut: false,
                version: 1,
                isActive: true,
                sortOrder: existingCount + imported.length + 1,
              },
            });
            imported.push(nameEn);
          }

          await tx.auditLog.create({
            data: {
              restaurantId,
              actorUserId: staff.userId,
              actorRole: staff.role,
              action: "MENU_CSV_IMPORTED",
              entityType: "menu_item",
              entityId: restaurantId,
              newValue: {
                importedCount: imported.length,
                skippedCount: skipped.length,
              },
            },
          });

          return { importedCount: imported.length, imported, skipped };
        }),
        201
      );
    }

    return ok(
      withTenantContext(restaurantId, (ctx) => {
        const defaultCat = ctx.db.categories.find(
          (c) => c.restaurantId === ctx.restaurantId && c.isActive
        );
        if (!defaultCat) {
          throw new AppError("NOT_FOUND", "Create a menu category first.", 404);
        }

        const imported: string[] = [];
        const skipped: string[] = [];

        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i]!.split(",").map((c) => c.trim());
          const [nameEn, nameTa, priceRupeesRaw, dietRaw, mealRaw, descEn] =
            cols;
          const pricePaise = Math.round(Number(priceRupeesRaw) * 100);
          const dietaryType = (dietRaw?.toUpperCase() || "VEG") as DietaryType;

          if (
            !nameEn ||
            !Number.isInteger(pricePaise) ||
            pricePaise < 0 ||
            !validDiet.has(dietaryType)
          ) {
            skipped.push(`Row ${i + 1}`);
            continue;
          }

          const mealTags = (mealRaw || "ALL_DAY")
            .split("|")
            .map((m) => m.trim().toUpperCase() as MealTag)
            .filter((m) => validMeal.has(m));

          ctx.db.menuItems.push({
            id: randomUUID(),
            restaurantId: ctx.restaurantId,
            categoryId: defaultCat.id,
            nameEn,
            nameTa: nameTa || nameEn,
            descriptionEn: descEn || "",
            descriptionTa: "",
            dietaryType,
            dietaryTags: [],
            mealTags: mealTags.length > 0 ? mealTags : ["ALL_DAY"],
            pricePaise,
            isSoldOut: false,
            version: 1,
            isActive: true,
            sortOrder: ctx.db.menuItems.length + 1,
          });
          imported.push(nameEn);
        }

        ctx.appendAudit({
          actorUserId: staff.userId,
          actorRole: staff.role,
          action: "MENU_CSV_IMPORTED",
          entityType: "menu_item",
          entityId: ctx.restaurantId,
          oldValue: null,
          newValue: {
            importedCount: imported.length,
            skippedCount: skipped.length,
          },
        });

        return { importedCount: imported.length, imported, skipped };
      }),
      201
    );
  } catch (err) {
    return fail(err);
  }
}
