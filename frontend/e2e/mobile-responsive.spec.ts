import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 375, height: 812 } });

test.describe("Mobile Responsive (375x812)", () => {
  test("has no horizontal overflow and shows 5-tab BottomNav with >=44px targets", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("article").first()).toBeVisible();

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1
    );
    expect(overflow, "Mobile homepage should not overflow horizontally").toBe(
      true
    );

    const nav = page.locator('nav[aria-label="Mobile Navigation"]');
    await expect(nav).toBeVisible();

    const links = nav.locator("a");
    await expect(links).toHaveCount(5);

    for (let i = 0; i < 5; i++) {
      const box = await links.nth(i).boundingBox();
      expect(box, `BottomNav link ${i} boundingBox`).not.toBeNull();
      expect(box!.height, `BottomNav link ${i} height >= 44px`).toBeGreaterThanOrEqual(
        44
      );
    }
  });

  test("opens and closes mobile FilterSheet drawer on /search", async ({
    page,
  }) => {
    await page.goto("/search");

    const filterBtn = page
      .getByRole("button", { name: /តម្រង|Filters/i })
      .first();
    await expect(filterBtn).toBeVisible();
    await filterBtn.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: "Close" }).click();
    await expect(dialog).toBeHidden();
  });
});
