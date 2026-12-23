import { test, expect } from "@playwright/test";
import path from "path";

const ARTIFACT_DIR =
  "C:/Users/acer/.gemini/antigravity/brain/1061060a-66ed-4e39-9599-60d532bb400b";

test("full customer order and staff operations flow", async ({
  page,
}, testInfo) => {
  const isDesktop = testInfo.project.name === "desktop";

  // 1. Launchpad
  await page.goto("/", { waitUntil: "networkidle" });
  await expect(
    page.getByText("Multi-Tenant QR Dine-In Platform")
  ).toBeVisible();
  if (isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-home.png"),
      fullPage: true,
    });
  }

  // 2. Customer Table 1 QR Scan (handles both empty and occupied tables cleanly)
  await page.goto("/t/annapoorna-t1-demo", { waitUntil: "networkidle" });
  await expect(page.getByText("Annapoorna Tiffin House")).toBeVisible();
  const newGroupBtn = page.getByRole("button", {
    name: "Start Separate Group",
  });
  if (await newGroupBtn.isVisible().catch(() => false)) {
    await newGroupBtn.click();
  }
  await expect(page.getByText("Ghee Roast Dosa")).toBeVisible();

  // Add Ghee Roast Dosa to private cart
  await page.getByRole("button", { name: "+ Add" }).first().click();
  await expect(page.getByText("View Cart")).toBeVisible();
  if (!isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-customer-phone.png"),
      fullPage: true,
    });
  }

  // Open Cart -> Place Order -> Counter Code fallback (only on Place Order)
  await page.getByRole("button", { name: "View Cart" }).click();
  await page.getByRole("button", { name: "Place Order" }).click();
  await expect(
    page.getByText("Confirm you are at the restaurant")
  ).toBeVisible();
  await page.getByPlaceholder("e.g. 2468").fill("2468");
  await page.getByRole("button", { name: "Verify & Place Order" }).click();
  await expect(page.getByText("Group Orders")).toBeVisible();
  await expect(page.getByText(/Order #\d+ Confirmed/)).toBeVisible();

  // 3. Staff Login as Tycoo Owner -> Admin & QR cards
  await page.goto("/staff/login", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Tycoo Owner/i }).click();
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page.getByText("Tycoo Control Centre")).toBeVisible();
  await expect(
    page.getByText("Table QR Cards (Table Number in Centre)")
  ).toBeVisible();
  if (isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-admin.png"),
      fullPage: true,
    });
  }

  // 4. Kitchen Display System
  await page.goto("/kitchen", { waitUntil: "networkidle" });
  await expect(page.getByText("Kitchen Display (KDS)")).toBeVisible();
  if (isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-kitchen.png"),
      fullPage: true,
    });
  }

  // 5. Cashier GST Billing
  await page.goto("/cashier", { waitUntil: "networkidle" });
  await expect(page.getByText("Cashier & GST Billing")).toBeVisible();
  if (isDesktop) {
    await page.screenshot({
      path: path.join(ARTIFACT_DIR, "app-cashier.png"),
      fullPage: true,
    });
  }
});
