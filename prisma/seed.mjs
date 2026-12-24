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

  // 2. Seed ALL 6 roles (Tycoo Owner + Annapoorna Admin/Kitchen/Cashier/Waiter + Madurai Admin)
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
    {
      id: "00000000-0000-4000-8000-000000000004",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "kitchen@annapoorna.local",
      name: "Murugan Chef",
      role: "KITCHEN",
      passwordHash: hashPassword("Kitchen!2026"),
    },
    {
      id: "00000000-0000-4000-8000-000000000005",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "cashier@annapoorna.local",
      name: "Priya Cashier",
      role: "CASHIER",
      passwordHash: hashPassword("Cashier!2026"),
    },
    {
      id: "00000000-0000-4000-8000-000000000006",
      restaurantId: DEMO_RESTAURANT_ID,
      email: "waiter@annapoorna.local",
      name: "Suresh Waiter",
      role: "WAITER",
      passwordHash: hashPassword("Waiter!2026"),
    },
  ];
  for (const u of users) {
    await prisma.user.upsert({
      where: { email: u.email },
      update: { isActive: true, role: u.role, restaurantId: u.restaurantId },
      create: u,
    });
  }

  // 3. Seed restaurant settings (distinct GSTINs for each tenant)
  for (const [restId, entries] of [
    [
      DEMO_RESTAURANT_ID,
      [
        ["restaurant.gstin", "00AAAAA0000A1Z0"],
        ["restaurant.legal_name", "Annapoorna Foods Pvt Ltd (Demo)"],
        ["restaurant.address", "12 Anna Salai, T. Nagar, Chennai 600017"],
        ["restaurant.fssai", "00000000000000"],
        ["billing.gst_rate_bps", 500],
      ],
    ],
    [
      SECOND_RESTAURANT_ID,
      [
        ["restaurant.gstin", "00BBBBB0000B1Z0"],
        ["restaurant.legal_name", "Madurai Leaf Dining (Demo)"],
        ["restaurant.address", "45 West Masi St, Madurai 625001"],
        ["restaurant.fssai", "00000000000000"],
        ["billing.gst_rate_bps", 500],
      ],
    ],
  ]) {
    await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${restId}, true)`;
        for (const [key, value] of entries) {
          await tx.restaurantSetting.upsert({
            where: { restaurantId_key: { restaurantId: restId, key } },
            update: { value },
            create: { restaurantId: restId, key, value },
          });
        }
      },
      { timeout: 30000 }
    );
  }

  // 4. Seed Annapoorna categories & all 9 rich South Indian dishes
  const catTiffin = "33333333-3333-4333-8333-333333333301";
  const catMeals = "33333333-3333-4333-8333-333333333303";
  const catDrinks = "33333333-3333-4333-8333-333333333304";

  await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_restaurant_id', ${DEMO_RESTAURANT_ID}, true)`;
      for (const c of [
        {
          id: catTiffin,
          nameEn: "Tiffin & Dosa",
          nameTa: "டிபன் & தோசை",
          sortOrder: 1,
        },
        {
          id: catMeals,
          nameEn: "Meals & Parotta",
          nameTa: "சாப்பாடு & பரோட்டா",
          sortOrder: 2,
        },
        {
          id: catDrinks,
          nameEn: "Filter Coffee & Drinks",
          nameTa: "பில்டர் காபி & பானங்கள்",
          sortOrder: 3,
        },
      ]) {
        await tx.menuCategory.upsert({
          where: {
            restaurantId_id: { restaurantId: DEMO_RESTAURANT_ID, id: c.id },
          },
          update: {},
          create: { restaurantId: DEMO_RESTAURANT_ID, ...c },
        });
      }

      const dishes = [
        {
          id: "44444444-4444-4444-8444-444444444401",
          categoryId: catTiffin,
          nameEn: "Ghee Roast Dosa",
          nameTa: "நெய் ரோஸ்ட் தோசை",
          descriptionEn:
            "Crisp golden dosa roasted in pure cow ghee, served with sambar & 3 chutneys.",
          descriptionTa:
            "சுத்தமான நெய்யில் சுட்ட மொறுமொறுப்பான தோசை, சாம்பார் மற்றும் 3 சட்னியுடன்.",
          dietaryType: "VEG",
          dietaryTags: ["GLUTEN_FREE"],
          mealTags: ["ALL_DAY", "BREAKFAST", "DINNER"],
          pricePaise: 12000,
          isSoldOut: false,
          sortOrder: 1,
        },
        {
          id: "44444444-4444-4444-8444-444444444403",
          categoryId: catTiffin,
          nameEn: "Mallipoo Idli (2 pcs)",
          nameTa: "மல்லிப்பூ இட்லி (2)",
          descriptionEn:
            "Soft steamed jasmine idlis with hot sambar and fresh coconut chutney.",
          descriptionTa:
            "பஞ்சு போன்ற ஆவியில் வேக வைத்த இட்லி, சூடான சாம்பாருடன்.",
          dietaryType: "VEG",
          dietaryTags: ["JAIN", "NO_ONION_GARLIC"],
          mealTags: ["ALL_DAY", "BREAKFAST"],
          pricePaise: 6000,
          isSoldOut: false,
          sortOrder: 2,
        },
        {
          id: "44444444-4444-4444-8444-444444444404",
          categoryId: catTiffin,
          nameEn: "Ven Pongal",
          nameTa: "வெண் பொங்கல்",
          descriptionEn:
            "Slow-cooked rice & moong dal tempered with black pepper, cumin & ghee.",
          descriptionTa:
            "மிளகு, சீரகம், முந்திரி மற்றும் நெய் தாளித்த சூடான வெண் பொங்கல்.",
          dietaryType: "VEG",
          dietaryTags: ["SATTVIC", "NO_ONION_GARLIC"],
          mealTags: ["ALL_DAY", "BREAKFAST"],
          pricePaise: 8500,
          isSoldOut: false,
          sortOrder: 3,
        },
        {
          id: "44444444-4444-4444-8444-444444444405",
          categoryId: catTiffin,
          nameEn: "Crispy Medu Vada (2 pcs)",
          nameTa: "மெது வடை (2)",
          descriptionEn:
            "Golden urad dal fritters crisp outside and fluffy inside.",
          descriptionTa:
            "வெளியே மொறுமொறுப்பாகவும் உள்ளே மென்மையாகவும் இருக்கும் உளுந்து வடை.",
          dietaryType: "VEG",
          dietaryTags: ["NO_ONION_GARLIC"],
          mealTags: ["ALL_DAY", "BREAKFAST"],
          pricePaise: 6500,
          isSoldOut: false,
          sortOrder: 4,
        },
        {
          id: "44444444-4444-4444-8444-444444444406",
          categoryId: catMeals,
          nameEn: "Egg Kothu Parotta",
          nameTa: "முட்டை கொத்து பரோட்டா",
          descriptionEn:
            "Minced flaky parotta tossed with spiced eggs, onions, and salna.",
          descriptionTa:
            "மசாலா முட்டை, வெங்காயம் மற்றும் சால்னாவுடன் கொத்திய பரோட்டா.",
          dietaryType: "EGG",
          dietaryTags: ["SPICY"],
          mealTags: ["ALL_DAY", "LUNCH", "DINNER"],
          pricePaise: 16000,
          isSoldOut: false,
          sortOrder: 5,
        },
        {
          id: "44444444-4444-4444-8444-444444444407",
          categoryId: catMeals,
          nameEn: "Seeraga Samba Chicken Biryani",
          nameTa: "சீரக சம்பா சிக்கன் பிரியாணி",
          descriptionEn:
            "Aromatic Dindigul-style seeraga samba biryani with raita & brinjal gravy.",
          descriptionTa:
            "திண்டுக்கல் சுவையில் மணமணக்கும் சீரக சம்பா சிக்கன் பிரியாணி.",
          dietaryType: "NON_VEG",
          dietaryTags: ["SIGNATURE"],
          mealTags: ["ALL_DAY", "LUNCH", "DINNER"],
          pricePaise: 24000,
          isSoldOut: false,
          sortOrder: 6,
        },
        {
          id: "44444444-4444-4444-8444-444444444408",
          categoryId: catMeals,
          nameEn: "Full South Indian Veg Meals",
          nameTa: "சைவ முழு சாப்பாடு",
          descriptionEn:
            "Rice, sambar, rasam, kara kuzhambu, poriyal, kootu, curd & appalam.",
          descriptionTa:
            "சாதம், சாம்பார், ரசம், கார குழம்பு, பொரியல், கூட்டு, தயிர் மற்றும் அப்பளம்.",
          dietaryType: "VEG",
          dietaryTags: ["VALUE"],
          mealTags: ["ALL_DAY", "LUNCH"],
          pricePaise: 15000,
          isSoldOut: false,
          sortOrder: 7,
        },
        {
          id: "44444444-4444-4444-8444-444444444409",
          categoryId: catDrinks,
          nameEn: "Degree Filter Coffee",
          nameTa: "டிகிரி பில்டர் காபி",
          descriptionEn:
            "Classic brass-tumbler frothy South Indian chicory-blend filter coffee.",
          descriptionTa:
            "பாரம்பரிய பித்தளை டவரா டம்ளரில் நுரை பொங்கும் பில்டர் காபி.",
          dietaryType: "VEG",
          dietaryTags: ["HOT"],
          mealTags: ["ALL_DAY"],
          pricePaise: 4500,
          isSoldOut: false,
          sortOrder: 8,
        },
        {
          id: "44444444-4444-4444-8444-444444444410",
          categoryId: catDrinks,
          nameEn: "Special Jigarthanda",
          nameTa: "ஸ்பெஷல் ஜிகர்தண்டா",
          descriptionEn:
            "Chilled almond gum, nannari syrup, reduced milk, and house ice cream.",
          descriptionTa:
            "பாதாம் பிசின், நன்னாரி மற்றும் சுண்டக் காய்ச்சிய பாலுடன் குளிர் ஜிகர்தண்டா.",
          dietaryType: "VEG",
          dietaryTags: ["COLD"],
          mealTags: ["ALL_DAY"],
          pricePaise: 9500,
          isSoldOut: true,
          sortOrder: 9,
        },
      ];

      for (const d of dishes) {
        await tx.menuItem.upsert({
          where: {
            restaurantId_id: { restaurantId: DEMO_RESTAURANT_ID, id: d.id },
          },
          update: {},
          create: { restaurantId: DEMO_RESTAURANT_ID, ...d },
        });
      }
    },
    { timeout: 30000 }
  );

  console.log(
    "SEED_COMPLETE: 2 restaurants (distinct GSTINs), 6 users (ALL roles), 3 categories, 9 dishes."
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
