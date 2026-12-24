import { PrismaClient } from "@prisma/client";
import { randomBytes, scryptSync } from "crypto";

const prisma = new PrismaClient();

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

const DEMO_RESTAURANT_ID = "11111111-1111-4111-8111-111111111111";
const SECOND_RESTAURANT_ID = "22222222-2222-4222-8222-222222222222";
const OWNER_USER_ID = "00000000-0000-4000-8000-000000000001";

async function main() {
  const today = new Date();

  // 1. Seed 2 isolated restaurants
  await prisma.restaurant.upsert({
    where: { slug: "annapoorna-tiffin-house" },
    update: {},
    create: {
      id: DEMO_RESTAURANT_ID,
      slug: "annapoorna-tiffin-house",
      nameEn: "Annapoorna Tiffin House",
      nameTa: "அன்னபூர்ணா டிபன் ஹவுஸ்",
      status: "ACTIVE",
      timezone: "Asia/Kolkata",
      latitude: 13.0418,
      longitude: 80.2341,
      dailyCounterCode: "2468",
      dailyCounterCodeDate: today,
    },
  });

  await prisma.restaurant.upsert({
    where: { slug: "madurai-banana-leaf" },
    update: {},
    create: {
      id: SECOND_RESTAURANT_ID,
      slug: "madurai-banana-leaf",
      nameEn: "Madurai Banana Leaf",
      nameTa: "மதுரை வாழை இலை",
      status: "ACTIVE",
      timezone: "Asia/Kolkata",
      latitude: 9.9252,
      longitude: 78.1198,
      dailyCounterCode: "1357",
      dailyCounterCodeDate: today,
    },
  });

  // 2. Seed Tycoo Owner + Staff accounts
  const users = [
    {
      id: OWNER_USER_ID,
      restaurantId: null,
      email: "owner@tycoo.local",
      name: "Tycoo Owner",
      role: "TYCOO_OWNER",
      passwordHash: hashPassword("TycooOwner!2026"),
    },
    {
      id: "00000000-0000-4000-8000-000000000002",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "admin@annapoorna.local",
      name: "Karthik Admin",
      role: "RESTAURANT_ADMIN",
      passwordHash: hashPassword("Admin!2026"),
    },
    {
      id: "00000000-0000-4000-8000-000000000003",
      restaurantId: SECOND_RESTAURANT_ID,
      email: "admin@madurai.local",
      name: "Selvam Admin",
      role: "RESTAURANT_ADMIN",
      passwordHash: hashPassword("Admin!2026"),
    },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: u,
    });
  }

  // 3. Seed tables & permanent QRs for both restaurants inside tenant context
  for (const [restId, count, prefix] of [
    [DEMO_RESTAURANT_ID, 6, "annapoorna"],
    [SECOND_RESTAURANT_ID, 4, "madurai"],
  ]) {
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${restId}, true)`;
        for (let i = 1; i <= count; i++) {
          const table = await tx.diningTable.upsert({
            where: {
              restaurantId_tableNumber: {
                restaurantId: restId,
                tableNumber: i,
              },
            },
            update: {},
            create: {
              restaurantId: restId,
              tableNumber: i,
              label: `Table ${i}`,
              capacity: i <= 2 ? 2 : 4,
            },
          });
          await tx.qrCode.upsert({
            where: { token: `${prefix}-t${i}-demo` },
            update: {},
            create: {
              restaurantId: restId,
              tableId: table.id,
              token: `${prefix}-t${i}-demo`,
              status: "ACTIVE",
              createdBy: OWNER_USER_ID,
            },
          });
        }
      },
      { timeout: 30000 }
    );
  }

  // 4. Seed starter menu categories & dishes for both tenants
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${DEMO_RESTAURANT_ID}, true)`;
    const cat = await tx.menuCategory.upsert({
      where: {
        restaurantId_id: {
          restaurantId: DEMO_RESTAURANT_ID,
          id: "33333333-3333-4333-8333-333333333301",
        },
      },
      update: {},
      create: {
        id: "33333333-3333-4333-8333-333333333301",
        restaurantId: DEMO_RESTAURANT_ID,
        nameEn: "Tiffin & Dosa",
        nameTa: "டிபன் & தோசை",
        sortOrder: 1,
      },
    });
    await tx.menuItem.upsert({
      where: {
        restaurantId_id: {
          restaurantId: DEMO_RESTAURANT_ID,
          id: "44444444-4444-4444-8444-444444444401",
        },
      },
      update: {},
      create: {
        id: "44444444-4444-4444-8444-444444444401",
        restaurantId: DEMO_RESTAURANT_ID,
        categoryId: cat.id,
        nameEn: "Ghee Roast Dosa",
        nameTa: "நெய் ரோஸ்ட் தோசை",
        descriptionEn: "Crisp golden dosa roasted in pure cow ghee.",
        descriptionTa: "சுத்தமான நெய்யில் சுட்ட மொறுமொறுப்பான தோசை.",
        dietaryType: "VEG",
        mealTags: ["ALL_DAY", "BREAKFAST", "DINNER"],
        pricePaise: 12000,
      },
    });
  });

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${SECOND_RESTAURANT_ID}, true)`;
    const cat = await tx.menuCategory.upsert({
      where: {
        restaurantId_id: {
          restaurantId: SECOND_RESTAURANT_ID,
          id: "33333333-3333-4333-8333-333333333302",
        },
      },
      update: {},
      create: {
        id: "33333333-3333-4333-8333-333333333302",
        restaurantId: SECOND_RESTAURANT_ID,
        nameEn: "Madurai Specials",
        nameTa: "மதுரை சிறப்பு",
        sortOrder: 1,
      },
    });
    await tx.menuItem.upsert({
      where: {
        restaurantId_id: {
          restaurantId: SECOND_RESTAURANT_ID,
          id: "44444444-4444-4444-8444-444444444402",
        },
      },
      update: {},
      create: {
        id: "44444444-4444-4444-8444-444444444402",
        restaurantId: SECOND_RESTAURANT_ID,
        categoryId: cat.id,
        nameEn: "Madurai Kari Dosa",
        nameTa: "மதுரை கறி தோசை",
        descriptionEn: "Thick layered dosa topped with spiced mutton keema.",
        descriptionTa: "மட்டன் கைமா மசாலாவுடன் தடிமனான மதுரை கறி தோசை.",
        dietaryType: "NON_VEG",
        mealTags: ["ALL_DAY", "DINNER"],
        pricePaise: 26000,
      },
    });
  });

  console.log(
    "SEED_COMPLETE: 2 restaurants, 3 users, 10 tables & permanent QRs, starter menus."
  );
}

main()
  .catch((err) => {
    console.error("SEED_ERROR:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
