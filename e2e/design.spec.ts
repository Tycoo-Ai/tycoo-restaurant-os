import { test, expect } from "@playwright/test";
import path from "path";

const ARTIFACT_DIR =
  "C:/Users/acer/.gemini/antigravity/brain/1061060a-66ed-4e39-9599-60d532bb400b";

test("renders /design in single language, switches to Tamil, and captures screenshots", async ({
  page,
}, testInfo) => {
  await page.goto("/design", { waitUntil: "networkidle" });
  await expect(
    page.getByText("Component & Theme Showcase (/design)")
  ).toBeVisible();
  await expect(page.getByText("Customer Menu", { exact: true })).toBeVisible();
  await expect(page.getByText("Staff & Tycoo", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Disabled Field").first()).toHaveValue(
    "GSTIN: 00AAAAA0000A1Z0"
  );

  // Verify BottomSheet opens and closes cleanly
  await page.getByRole("button", { name: "Open BottomSheet" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  // Verify language toggle switches to Tamil and back to English
  await page.getByRole("button", { name: "தமிழ்" }).click();
  await expect(
    page.getByText("வாடிக்கையாளர் மெனு", { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByText("Customer Menu", { exact: true })).toBeVisible();

  const fileName =
    testInfo.project.name === "mobile"
      ? "design-phone.png"
      : "design-desktop.png";
  await page.screenshot({
    path: path.join(ARTIFACT_DIR, fileName),
    fullPage: true,
  });
});
