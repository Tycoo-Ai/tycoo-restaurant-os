import { test, expect } from "@playwright/test";
import path from "path";

const ARTIFACT_DIR =
  "C:/Users/acer/.gemini/antigravity/brain/1061060a-66ed-4e39-9599-60d532bb400b";

test("multi-restaurant SaaS portal, dual logos, QR generation and order flow", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const isDesktop = testInfo.project.name === "desktop";

  // 1. Launchpad
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(
    page.getByText("Open Tycoo Central Portal (All Shops)")
  ).toBeVisible();

  // 2. Customer Table 1 QR Scan
  await page.goto("/t/annapoorna-t1-demo", { waitUntil: "networkidle" });
  await expect(page.getByText("Annapoorna Tiffin House")).toBeVisible();
  const newGroupBtn = page.getByRole("button", {
    name: "Start Separate Group",
  });
  if (await newGroupBtn.isVisible().catch(() => false)) {
    await newGroupBtn.click();
  }
  await expect(page.getByText("Ghee Roast Dosa")).toBeVisible();
  await page.getByRole("button", { name: "+ Add" }).first().click();
  await page.getByRole("button", { name: "View Cart" }).click();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(
    page.getByText("Confirm you are at the restaurant")
  ).toBeVisible();
  await page.getByPlaceholder("e.g. 2468").fill("2468");
  await page.getByRole("button", { name: "Verify & Place Order" }).click();
  await expect(page.getByText(/Order #\d+ Confirmed/)).toBeVisible({
    timeout: 25_000,
  });

  // 3. Login as Tycoo Owner -> lands on /tycoo multi-restaurant SaaS portal!
  await page.goto("/staff/login", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Tycoo Owner/i }).click();
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByText("Tycoo Dining — All Restaurants")).toBeVisible();
  await expect(page.getByText("Annapoorna Tiffin House")).toBeVisible();
  await expect(page.getByText("Madurai Banana Leaf")).toBeVisible();
  if (isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-tycoo-portal.png"),
      fullPage: true,
    });
  }

  // 4. Click Annapoorna shop block -> opens its dedicated workspace with Dual Logos & QRs!
  await page.getByText("Annapoorna Tiffin House").first().click();
  await expect(page.getByText("Tables & QR Cards")).toBeVisible();
  await expect(page.getByText("+ Add Table & QR")).toBeVisible();
  if (isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-tycoo-shop.png"),
      fullPage: true,
    });
  }
});
