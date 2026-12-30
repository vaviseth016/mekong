import { expect, test } from "@playwright/test";

test.describe("User Registration & Error Localization", () => {
  test("shows clear localized validation errors and never generic Request failed messages", async ({
    page,
  }) => {
    await page.goto("/register");

    await page.fill("#reg-name", "Audit User");
    await page.fill("#reg-email", "bopha@mekong-demo.local");
    await page.fill("#reg-password", "StrongPass#2026");

    // 1. Unchecked ToS -> button is clickable and surfaces clear error
    await page.locator('main form button[type="submit"]').click();
    const tosAlert = page.locator('main [role="alert"]').first();
    await expect(tosAlert).toBeVisible();
    const tosText = (await tosAlert.textContent()) || "";
    expect(tosText).not.toMatch(/Request failed/i);
    expect(tosText).toMatch(/លក្ខខណ្ឌប្រើប្រាស់|Terms of Service/i);

    // 2. Check ToS, test numeric-only password
    await page.locator('main form input[type="checkbox"]').check();
    await page.fill("#reg-password", "12345678");
    await page.locator('main form button[type="submit"]').click();
    const pwAlert = page.locator('main [role="alert"]').first();
    await expect(pwAlert).toBeVisible();
    const pwText = (await pwAlert.textContent()) || "";
    expect(pwText).not.toMatch(/Request failed/i);
    expect(pwText).toMatch(/លេខសុទ្ធ|entirely numeric/i);

    // 3. Test invalid phone format
    await page.fill("#reg-password", "StrongPass#2026");
    await page.fill("#reg-phone", "12345");
    await page.locator('main form button[type="submit"]').click();
    const phoneAlert = page.locator('main [role="alert"]').first();
    await expect(phoneAlert).toBeVisible();
    const phoneText = (await phoneAlert.textContent()) || "";
    expect(phoneText).not.toMatch(/Request failed/i);
    expect(phoneText).toMatch(/លេខទូរស័ព្ទ|phone number/i);

    // 4. Test duplicate email against backend (409 EMAIL_TAKEN)
    await page.fill("#reg-phone", "012345678");
    const [dupResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/auth/register")),
      page.locator('main form button[type="submit"]').click(),
    ]);
    expect(dupResp.status()).toBe(409);
    const dupAlert = page.locator('main [role="alert"]').first();
    await expect(dupAlert).toBeVisible();
    const dupText = (await dupAlert.textContent()) || "";
    expect(dupText).not.toMatch(/Request failed/i);
    expect(dupText).toMatch(/អ៊ីមែលនេះត្រូវបានចុះឈ្មោះរួចហើយ|already exists/i);
  });

  test("registers a new user, resends verification, logs in via HttpOnly cookies, and deletes account", async ({
    page,
  }) => {
    const uniqueEmail = `e2e.reg.${Date.now()}@example.com`;
    const password = "MekongReg#2026!";

    await page.goto("/register");
    await page.fill("#reg-name", "E2E Reg Tester");
    await page.fill("#reg-email", uniqueEmail);
    await page.fill("#reg-password", password);
    await page.fill("#reg-phone", "012345678");
    await page.fill("#reg-tg", "@mekong_reg_e2e");
    await page.locator('main form input[type="checkbox"]').check();

    // Verify password visibility toggle works
    const pwInput = page.locator("#reg-password");
    await expect(pwInput).toHaveAttribute("type", "password");
    await page
      .locator('main form button[aria-label]')
      .filter({ has: page.locator("svg") })
      .first()
      .click();
    await expect(pwInput).toHaveAttribute("type", "text");

    const [regResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/auth/register")),
      page.locator('main form button[type="submit"]').click(),
    ]);
    expect(regResp.status()).toBe(201);

    // Success card shows registered email + resend button
    await expect(
      page.getByText(/បង្កើតគណនីបានជោគជ័យ|Account created successfully/i)
    ).toBeVisible();
    await expect(page.getByText(uniqueEmail)).toBeVisible();

    const [resendResp] = await Promise.all([
      page.waitForResponse((r) =>
        r.url().includes("/api/auth/resend-verification")
      ),
      page
        .getByRole("button", {
          name: /ផ្ញើតំណផ្ទៀងផ្ទាត់ម្តងទៀត|Resend verification email/i,
        })
        .click(),
    ]);
    expect(resendResp.status()).toBe(200);

    // Log in with the newly registered account
    await page.getByRole("link", { name: /ចូលគណនី|Log in/i }).first().click();
    await expect(page).toHaveURL(/\/login/);
    await page.fill("#login-email", uniqueEmail);
    await page.fill("#login-password", password);
    await page.locator('main form button[type="submit"]').click();
    await expect(page).toHaveURL(/\/me\/profile/, { timeout: 20_000 });

    // Confirm tokens are HttpOnly (never exposed in document.cookie)
    const jsCookies = await page.evaluate(() => document.cookie);
    expect(jsCookies).not.toContain("mekong_access");
    expect(jsCookies).not.toContain("mekong_refresh");

    // Clean up test account cleanly
    const delResult = await page.evaluate(async () => {
      const r = await fetch("/api/bff/users/me", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: "DELETE" }),
      });
      return { status: r.status };
    });
    expect(delResult.status).toBe(200);
  });
});
