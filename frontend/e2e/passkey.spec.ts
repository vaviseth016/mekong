import { expect, test } from "@playwright/test";
import { loginAsDemoSeller } from "./helpers";

test.describe("Passkey (WebAuthn) end-to-end", () => {
  test("registers a real virtual passkey, logs in passwordlessly, and deletes it", async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000);
    const cdp = await context.newCDPSession(page);
    await cdp.send("WebAuthn.enable");
    const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });

    try {
      // 1. Sign in via password and register a passkey on /me/profile
      await loginAsDemoSeller(page, "sokha@mekong-demo.local", "DemoPass123!");
      await page.locator("#passkey-device-name").fill("E2E Virtual Passkey");

      const addBtn = page
        .locator("main")
        .getByRole("button", { name: /Add Passkey|បន្ថែម Passkey/ });
      await expect(addBtn).toBeVisible();

      const [regRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/bff/users/me/passkeys/register/verify") &&
            res.request().method() === "POST"
        ),
        addBtn.click(),
      ]);
      expect(regRes.status()).toBe(201);
      await expect(page.locator("main").getByText("E2E Virtual Passkey")).toBeVisible();

      // 2. Log out
      const logoutBtn = page
        .locator("main")
        .getByRole("button", { name: /Log out|ចាកចេញ/ });
      await logoutBtn.click();
      await expect(page).toHaveURL(/\/$/);

      // 3. Passwordless Passkey login on /login
      await page.goto("/login", { waitUntil: "networkidle" });
      const passkeyBtn = page
        .locator("main")
        .getByRole("button", { name: /Sign in with Passkey|ចូលដោយ Passkey/ });
      await expect(passkeyBtn).toBeVisible();

      const [authRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/auth/passkey/verify") &&
            res.request().method() === "POST"
        ),
        passkeyBtn.click(),
      ]);
      expect(authRes.status()).toBe(200);
      await expect(page).toHaveURL(/\/me\/profile/, { timeout: 20_000 });
      await expect(page.locator("main").getByText("E2E Virtual Passkey")).toBeVisible();

      // 4. Clean up passkey so local DB stays spotless
      const deleteBtn = page
        .locator("main")
        .getByRole("button", { name: /Delete passkey|លុប Passkey/ })
        .first();
      const [delRes] = await Promise.all([
        page.waitForResponse(
          (res) =>
            res.url().includes("/api/bff/users/me/passkeys/") &&
            res.request().method() === "DELETE"
        ),
        deleteBtn.click(),
      ]);
      expect(delRes.status()).toBe(200);
      await expect(page.locator("main").getByText("E2E Virtual Passkey")).toHaveCount(0);
    } finally {
      await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId }).catch(() => {});
      await cdp.send("WebAuthn.disable").catch(() => {});
    }
  });
});
