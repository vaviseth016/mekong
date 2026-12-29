import { expect, test } from "@playwright/test";

test.describe("Listing Detail & Contact Privacy", () => {
  test("masks contact info until reveal click, includes JSON-LD, and links to seller profile", async ({
    page,
  }) => {
    await page.goto("/");

    const firstCardLink = page.locator("article a").first();
    await expect(firstCardLink).toBeVisible();
    await firstCardLink.click();

    await expect(page).toHaveURL(/\/l\//);

    // JSON-LD Product structured data
    const jsonLdRaw = await page
      .locator('script[type="application/ld+json"]')
      .textContent();
    expect(jsonLdRaw).toBeTruthy();
    const jsonLd = JSON.parse(jsonLdRaw || "{}");
    expect(jsonLd["@type"]).toBe("Product");

    // Anti-scam safety banner
    await expect(
      page.getByText(/គន្លឹះសុវត្ថិភាពមុនទិញ-លក់|Safety tips before buying/i)
    ).toBeVisible();

    // Contact PII must be masked before Reveal Contact click
    await expect(page.locator('a[href^="tel:"]')).toHaveCount(0);
    await expect(page.locator('a[href^="https://t.me/"]:not([href*="share/url"])')).toHaveCount(0);

    const revealBtn = page.getByRole("button", {
      name: /បង្ហាញលេខទាក់ទង|Reveal contact/i,
    });
    await expect(revealBtn).toBeVisible();
    await revealBtn.click();

    // Phone or Telegram deep link appears after reveal
    const phoneLink = page.locator('a[href^="tel:"]');
    const tgLink = page.locator('a[href^="https://t.me/"]:not([href*="share/url"])');
    await expect(phoneLink.or(tgLink).first()).toBeVisible();

    // Seller profile trust card navigation
    await page
      .getByRole("link", { name: /មើលគណនីអ្នកលក់|View seller profile/i })
      .click();
    await expect(page).toHaveURL(/\/u\//);
    await expect(page.locator("h1")).toBeVisible();
    await expect(
      page.getByText(/កំពុងលក់|Active/i).first()
    ).toBeVisible();
    await expect(
      page.getByText(/លក់រួច|Sold/i).first()
    ).toBeVisible();
  });
});
