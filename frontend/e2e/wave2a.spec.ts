import { expect, test } from "@playwright/test";
import { loginAsDemoSeller } from "./helpers";

test.describe("Phase 2 Wave 2A features", () => {
  test("PWA manifest, service worker, and offline fallback are reachable", async ({
    request,
    page,
  }) => {
    const manifestRes = await request.get("/manifest.json");
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#0F766E");
    const sizes = (manifest.icons || []).map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    const swText = await swRes.text();
    expect(swText).toContain("/offline");

    const offlineRes = await page.goto("/offline");
    expect(offlineRes?.status()).toBe(200);
    await expect(page.locator("main h1")).toBeVisible();
  });

  test("unauthenticated /admin returns 404", async ({ request }) => {
    const res = await request.get("/admin");
    expect(res.status()).toBe(404);
  });

  test("admin can view all 6 /admin tabs cleanly", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    await loginAsDemoSeller(page, "admin@mekong-demo.local", "AdminPass123!");
    const adminRes = await page.goto("/admin", { waitUntil: "networkidle" });
    expect(adminRes?.status()).toBe(200);

    const navButtons = page.locator("main nav button");
    await expect(navButtons).toHaveCount(6);

    // Tab 0: Overview & Audit Logs (default)
    await expect(
      page
        .locator("main section h2")
        .filter({ hasText: /Audit Logs|កំណត់ហេតុ/ })
    ).toBeVisible();

    // Tab 1: Users Management
    await navButtons.nth(1).click();
    await expect(navButtons.nth(1)).toHaveAttribute("aria-pressed", "true");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").getByText(/admin@mekong-demo\.local/)).toBeVisible();

    // Tab 2: Listings Moderation
    await navButtons.nth(2).click();
    await expect(navButtons.nth(2)).toHaveAttribute("aria-pressed", "true");
    await page.waitForLoadState("networkidle");

    // Tab 3: Reports Queue
    await navButtons.nth(3).click();
    await expect(navButtons.nth(3)).toHaveAttribute("aria-pressed", "true");
    await page.waitForLoadState("networkidle");

    // Tab 4: Boost KHQR Approvals
    await navButtons.nth(4).click();
    await expect(navButtons.nth(4)).toHaveAttribute("aria-pressed", "true");
    await page.waitForLoadState("networkidle");

    // Tab 5: Blocklist Manager
    await navButtons.nth(5).click();
    await expect(navButtons.nth(5)).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator("#blk-value")).toBeVisible();

    expect(consoleErrors, "Unexpected page errors on /admin").toEqual([]);
  });

  test("saved search can be created from /search and deleted from /me/profile", async ({
    page,
  }) => {
    await loginAsDemoSeller(page, "sokha@mekong-demo.local", "DemoPass123!");
    await page.goto("/search?q=Prius", { waitUntil: "networkidle" });

    const saveBtn = page
      .locator("main")
      .getByRole("button", { name: /Save search|រក្សាទុកការស្វែងរក/ });
    await expect(saveBtn).toBeVisible();

    const [saveRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/bff/me/saved-searches") &&
          res.request().method() === "POST"
      ),
      saveBtn.click(),
    ]);
    expect(saveRes.status()).toBe(201);

    await page.goto("/me/profile", { waitUntil: "networkidle" });
    const priusLink = page.locator("main a", { hasText: "Prius" }).first();
    await expect(priusLink).toBeVisible();

    const row = priusLink.locator("xpath=ancestor::div[contains(@class,'py-3')][1]");
    const deleteBtn = row.getByRole("button", { name: /Delete|លុប/ });
    const [delRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes("/api/bff/me/saved-searches/") &&
          res.request().method() === "DELETE"
      ),
      deleteBtn.click(),
    ]);
    expect(delRes.status()).toBe(200);
  });

  test("silent SSR token refresh restores /admin when access cookie is missing", async ({
    page,
    context,
  }) => {
    await loginAsDemoSeller(page, "admin@mekong-demo.local", "AdminPass123!");
    // Drop short-lived access cookie while keeping HttpOnly refresh cookie
    await context.clearCookies({ name: "mekong_access" });
    const adminRes = await page.goto("/admin", { waitUntil: "networkidle" });
    expect(adminRes?.status()).toBe(200);
    await expect(page.locator("main nav button")).toHaveCount(6);
  });
});
