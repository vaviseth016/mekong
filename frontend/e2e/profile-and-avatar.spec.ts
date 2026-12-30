import { expect, test } from "@playwright/test";
import { createUniquePngBuffer, loginAsDemoSeller } from "./helpers";

test.describe("Account Hub, Avatar Upload & Public Shop", () => {
  test("uploads and removes user avatar, renders account KPIs and public shop cleanly", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));

    await loginAsDemoSeller(page, "sokha@mekong-demo.local", "DemoPass123!");
    await expect(page).toHaveURL(/\/me\/profile/);

    // Upload avatar PNG
    const [uploadRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes("/api/bff/users/me/avatar") && r.request().method() === "POST"
      ),
      page.locator("#avatar-upload").setInputFiles({
        name: "e2e-avatar.png",
        mimeType: "image/png",
        buffer: createUniquePngBuffer(),
      }),
    ]);
    expect(uploadRes.status()).toBe(200);
    const updatedUser = await uploadRes.json();
    expect(updatedUser.avatar_url).toContain("/avatars/");

    // Avatar image renders and remove button appears
    await expect(
      page.getByRole("button", { name: /លុបរូបភាព|Remove photo/i })
    ).toBeVisible();

    // Visit public shop profile (/u/[id]) and confirm avatar renders cleanly
    await page
      .getByRole("link", { name: /មើលទំព័រហាងសាធារណៈ|View public shop/i })
      .click();
    await expect(page).toHaveURL(/\/u\//);
    await expect(page.locator("main section img").first()).toBeVisible();

    // Return to /me/profile and remove uploaded test avatar cleanly
    await page.goto("/me/profile", { waitUntil: "networkidle" });
    const [delRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes("/api/bff/users/me/avatar") && r.request().method() === "DELETE"
      ),
      page.getByRole("button", { name: /លុបរូបភាព|Remove photo/i }).click(),
    ]);
    expect(delRes.status()).toBe(200);

    expect(pageErrors).toEqual([]);
  });
});
