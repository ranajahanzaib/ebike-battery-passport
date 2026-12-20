import { expect, test } from "@playwright/test";
test("workspace displays seeded inventory and navigation", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Operations overview" }),
  ).toBeVisible();
  await expect(page.getByText("100", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Import batteries" }).click();
  await expect(page.getByRole("heading", { name: "CSV import" })).toBeVisible();
});
