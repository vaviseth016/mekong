import { expect, test } from "@playwright/test";

test.describe("Home & Discovery", () => {
  test("renders homepage cleanly with theme, categories, and seeded listings", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 500) {
        serverErrors.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.goto("/");

    await expect(page.locator("html")).toHaveAttribute("data-theme", "river-teal");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator("article").first()).toBeVisible();
    const cardCount = await page.locator("article").count();
    expect(cardCount).toBeGreaterThanOrEqual(1);

    expect(pageErrors, `Page errors: ${pageErrors.join("; ")}`).toEqual([]);
    expect(serverErrors, `Server 5xx errors: ${serverErrors.join("; ")}`).toEqual([]);
  });

  test("toggles Khmer/English language and persists across reload", async ({
    page,
  }) => {
    await page.goto("/");

    const langBtn = page.getByRole("button", {
      name: /Switch to English|ប្តូរទៅភាសាខ្មែរ/i,
    });
    await expect(langBtn).toBeVisible();
    await langBtn.click();

    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    await expect(
      page.getByRole("heading", { name: /Buy and sell with confidence/i })
    ).toBeVisible();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");

    // Toggle back to Khmer default
    await page
      .getByRole("button", { name: /Switch to English|ប្តូរទៅភាសាខ្មែរ/i })
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "km");
  });

  test("toggles Light/Dark mode and persists across reload", async ({
    page,
  }) => {
    await page.goto("/");

    const toggle = page.getByRole("button", {
      name: /Toggle light\/dark mode|ប្តូរពណ៌ភ្លឺ\/ងងឹត/i,
    });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();

    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(toggle).toHaveAttribute("aria-pressed", "true");

    // Restore light mode
    await toggle.click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });

  test("searches bilingual Khmer alias, shows autocomplete, updates query, and handles empty results", async ({
    page,
  }) => {
    await page.goto("/");

    const searchInput = page.locator('header form[role="search"] input[type="search"]');
    await searchInput.fill("ព្រុស");

    // Debounced live autocomplete dropdown
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeVisible();
    await expect(listbox).toContainText(/Toyota Prius 2010/i);

    await searchInput.press("Enter");

    await expect(page).toHaveURL(/\/search\?q=/);
    await expect(
      page.getByRole("heading", { name: /Toyota Prius 2010/i }).first()
    ).toBeVisible();

    // Searching a second query on /search updates results immediately (no stale state)
    await searchInput.fill("iPhone");
    await searchInput.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=iPhone/i);
    await expect(
      page.getByRole("heading", { name: /iPhone 15 Pro Max/i }).first()
    ).toBeVisible();

    // Empty results state
    await page.goto("/search?q=zzzz_no_match_99999");
    await expect(
      page.getByText(/រកមិនឃើញទំនិញ|No matching listings found/i)
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /សម្អាតតម្រង|Reset filters/i }).first()
    ).toBeVisible();
  });

  test("serves category, legal, robots, and dynamic sitemap routes", async ({
    page,
    request,
  }) => {
    const routes = [
      { path: "/c/smartphones", text: /iPhone|Smartphones|ទូរស័ព្ទ/i },
      { path: "/terms", text: /Terms of Service|លក្ខខណ្ឌប្រើប្រាស់/i },
      { path: "/privacy", text: /Privacy Policy|គោលការណ៍ឯកជនភាព/i },
      { path: "/safety", text: /Safety Tips|គន្លឹះសុវត្ថិភាព/i },
    ];

    for (const r of routes) {
      const res = await page.goto(r.path);
      expect(res?.status(), `${r.path} status`).toBe(200);
      await expect(page.locator("body")).toContainText(r.text);
    }

    const robotsRes = await request.get("/robots.txt");
    expect(robotsRes.status()).toBe(200);
    expect(await robotsRes.text()).toContain("Sitemap:");

    const sitemapRes = await request.get("/sitemap.xml");
    expect(sitemapRes.status()).toBe(200);
    const xml = await sitemapRes.text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("/c/smartphones");
  });
});
