import { expect, test } from "@playwright/test";
import { createUniquePngBuffer, loginAsDemoSeller } from "./helpers";

test.describe("Auth BFF Cookies & Seller Lifecycle", () => {
  test("logs in via HttpOnly cookies, publishes a listing, marks sold, deletes, and logs out", async ({
    page,
  }) => {
    const uniqueTitle = `E2E Test Lamp ${Date.now()}`;

    await loginAsDemoSeller(page, "bopha@mekong-demo.local", "DemoPass123!");

    // Confirm raw auth tokens are NOT exposed to client JS (HttpOnly cookies A-01)
    const jsCookies = await page.evaluate(() => document.cookie);
    expect(jsCookies).not.toContain("mekong_access");
    expect(jsCookies).not.toContain("mekong_refresh");

    // 4-step /sell wizard
    await page.goto("/sell");

    // Step 1: Upload valid unique PNG image
    await page.locator("#photo-upload").setInputFiles({
      name: "e2e-lamp.png",
      mimeType: "image/png",
      buffer: createUniquePngBuffer(),
    });
    await expect(
      page.locator('main form img').first()
    ).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: /^បន្ត$|^Next$/i }).click();

    // Step 2: Select a category without mandatory dynamic attributes
    const catSelect = page.locator("#sell-category");
    const catValue = await catSelect.evaluate((el) => {
      const sel = el as HTMLSelectElement;
      const match = Array.from(sel.options).find((o) =>
        /appliances|ម៉ាស៊ីន|general|ទំនិញទូទៅ/i.test(o.text)
      );
      return match?.value || sel.options[1]?.value || "";
    });
    expect(catValue).not.toBe("");
    await catSelect.selectOption(catValue);
    await page.getByRole("button", { name: /^បន្ត$|^Next$/i }).click();

    // Step 3: Fill title, description, and Khmer-digit price
    await page.locator("#sell-title").fill(uniqueTitle);
    await page
      .locator("#sell-desc")
      .fill("Automated headless Playwright E2E test listing.");
    await page.locator("#sell-currency").selectOption("USD");
    await page.locator("#sell-price").fill("១៥០");
    await expect(page.locator("main form").getByText(/≈\s*[\d,]+\s*៛/)).toBeVisible();
    await page.getByRole("button", { name: /^បន្ត$|^Next$/i }).click();

    // Step 4: Location + contact switch + publish
    const locSelect = page.locator("#sell-location");
    const currentLoc = await locSelect.inputValue();
    if (!currentLoc) {
      const firstLoc = await locSelect.evaluate((el) => {
        const sel = el as HTMLSelectElement;
        return sel.options[1]?.value || "";
      });
      await locSelect.selectOption(firstLoc);
    }

    const phoneSwitch = page.locator("#switch-phone");
    const tgSwitch = page.locator("#switch-telegram");
    const phoneChecked =
      (await phoneSwitch.getAttribute("data-state")) === "checked";
    const tgChecked =
      (await tgSwitch.getAttribute("data-state")) === "checked";
    if (!phoneChecked && !tgChecked) {
      if (await phoneSwitch.isEnabled()) await phoneSwitch.click();
      else if (await tgSwitch.isEnabled()) await tgSwitch.click();
    }

    await page.locator('main form button[type="submit"]').click();

    await expect(
      page.getByText(/ដាក់លក់ទំនិញបានជោគជ័យ|Listing published successfully/i)
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByRole("link", { name: /មើលទំនិញ|View listing/i })
    ).toBeVisible();

    // Manage in /me/listings: Mark Sold -> verify in Sold tab -> Delete (cleanup)
    await page.goto("/me/listings");
    const activeItemCard = page
      .locator("div.flex.flex-col.gap-2")
      .filter({ hasText: uniqueTitle })
      .first();
    await expect(activeItemCard).toBeVisible();

    await activeItemCard
      .getByRole("button", { name: /សម្គាល់ថាលក់រួច|Mark as sold/i })
      .click();
    await expect(page.getByText(uniqueTitle)).toHaveCount(0);

    // Switch to Sold tab
    await page.getByRole("button", { name: /^លក់រួច$|^Sold$/i }).click();
    const soldItemCard = page
      .locator("div.flex.flex-col.gap-2")
      .filter({ hasText: uniqueTitle })
      .first();
    await expect(soldItemCard).toBeVisible();

    // Delete created test listing cleanly
    page.once("dialog", (dialog) => dialog.accept());
    await soldItemCard
      .getByRole("button", { name: /លុបទំនិញ|Delete/i })
      .click();
    await expect(page.getByText(uniqueTitle)).toHaveCount(0);

    // Logout & verify protected route requires login again
    await page.goto("/me/profile");
    await page.getByRole("button", { name: /ចាកចេញ|Log out/i }).click();
    await expect(page).toHaveURL(/\/$/);

    await page.goto("/me/profile");
    await expect(
      page.getByRole("link", { name: /ចូលគណនី|Log in/i }).first()
    ).toBeVisible();
  });
});
