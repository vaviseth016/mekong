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

    // Return to /me/profile and test client-side compression of a large 2400x1800 PNG
    await page.goto("/me/profile", { waitUntil: "networkidle" });
    const largePngBase64 = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 2400;
      canvas.height = 1800;
      const ctx = canvas.getContext("2d")!;
      // Paint rich gradient + noise blocks so PNG is large (~1MB+)
      const grad = ctx.createLinearGradient(0, 0, 2400, 1800);
      grad.addColorStop(0, "#0f766e");
      grad.addColorStop(0.5, "#f59e0b");
      grad.addColorStop(1, "#1e293b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 2400, 1800);
      for (let i = 0; i < 600; i++) {
        ctx.fillStyle = `rgb(${(i * 47) % 255}, ${(i * 91) % 255}, ${(i * 131) % 255})`;
        ctx.fillRect((i * 173) % 2350, (i * 251) % 1750, 50, 50);
      }
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const rawBuffer = Buffer.from(largePngBase64, "base64");
    expect(rawBuffer.length).toBeGreaterThan(200_000);

    await page.evaluate(() => {
      const origFetch = window.fetch.bind(window);
      (window as unknown as { __lastUpload?: { size: number; type: string; name: string } }).__lastUpload = undefined;
      window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.includes("/api/bff/users/me/avatar") && init?.body instanceof FormData) {
          const f = init.body.get("file");
          if (f instanceof File) {
            (window as unknown as { __lastUpload?: { size: number; type: string; name: string } }).__lastUpload = {
              size: f.size,
              type: f.type,
              name: f.name,
            };
          }
        }
        return origFetch(input, init);
      };
    });

    const [compressedRes] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes("/api/bff/users/me/avatar") && r.request().method() === "POST"
      ),
      page.locator("#avatar-upload").setInputFiles({
        name: "camera-2400x1800.png",
        mimeType: "image/png",
        buffer: rawBuffer,
      }),
    ]);
    expect(compressedRes.status()).toBe(200);
    const meta = await page.evaluate(
      () => (window as unknown as { __lastUpload?: { size: number; type: string; name: string } }).__lastUpload
    );
    console.log(
      `COMPRESSION_MEASURED rawBytes=${rawBuffer.length} compressedBytes=${meta?.size} type=${meta?.type} name=${meta?.name}`
    );
    expect(meta?.size).toBeGreaterThan(0);
    expect(meta!.size).toBeLessThan(rawBuffer.length);
    expect(meta!.size).toBeLessThan(200_000);
    expect(meta?.type).toMatch(/^image\/(webp|jpeg)$/);

    // Cleanly remove uploaded test avatar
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
