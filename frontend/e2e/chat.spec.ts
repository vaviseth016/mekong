import { expect, test } from "@playwright/test";
import { loginAsDemoSeller } from "./helpers";

test.describe("In-App Chat MVP", () => {
  test("buyer starts chat, sends quick reply & text; seller sees unread badge, replies via delta polling; block/unblock works", async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const buyerContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const sellerContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const buyerPage = await buyerContext.newPage();
    const sellerPage = await sellerContext.newPage();

    const uniqueBuyerMsg = `E2E Chat Buyer ${Date.now()}`;
    const uniqueSellerReply = `E2E Chat Reply ${Date.now()}`;

    try {
      // 1. Buyer logs in (sokha) and opens a listing owned by bopha
      await loginAsDemoSeller(buyerPage, "sokha@mekong-demo.local", "DemoPass123!");
      await buyerPage.goto("/search?q=Prius");
      const firstCard = buyerPage.locator('a[href^="/l/"]').first();
      await expect(firstCard).toBeVisible();
      await firstCard.click();
      await expect(buyerPage).toHaveURL(/\/l\//);

      // Click "Chat with seller"
      const chatBtn = buyerPage.getByRole("button", {
        name: /ជជែកជាមួយអ្នកលក់|Chat with seller/i,
      });
      await expect(chatBtn).toBeVisible();
      await chatBtn.click();
      await expect(buyerPage).toHaveURL(/\/messages\?c=/, { timeout: 20_000 });

      // Quick-reply chip sends immediately (wait for network response so composer isn't busy)
      const quickReply = buyerPage
        .locator("section")
        .getByRole("button", {
          name: /ទំនិញនេះនៅមានទេ|Is this still available/i,
        });
      await expect(quickReply).toBeVisible();
      const [qrResp] = await Promise.all([
        buyerPage.waitForResponse(
          (r) => r.url().includes("/messages") && r.request().method() === "POST"
        ),
        quickReply.click(),
      ]);
      expect(qrResp.status()).toBe(201);

      // Send custom text message
      await buyerPage.fill("#chat-input", uniqueBuyerMsg);
      const [msgResp] = await Promise.all([
        buyerPage.waitForResponse(
          (r) => r.url().includes("/messages") && r.request().method() === "POST"
        ),
        buyerPage.locator('section form button[type="submit"]').click(),
      ]);
      expect(msgResp.status()).toBe(201);
      await expect(buyerPage.getByText(uniqueBuyerMsg).first()).toBeVisible({
        timeout: 10_000,
      });

      // 2. Seller logs in (bopha) -> sees unread badge in TopHeader
      await loginAsDemoSeller(sellerPage, "bopha@mekong-demo.local", "DemoPass123!");
      const badge = sellerPage.getByTestId("chat-unread-badge");
      await expect(badge).toBeVisible({ timeout: 15_000 });

      // Seller opens /messages and selects the conversation containing uniqueBuyerMsg
      await sellerPage.goto("/messages");
      const convItem = sellerPage
        .locator("aside button")
        .filter({ hasText: uniqueBuyerMsg })
        .first();
      await expect(convItem).toBeVisible({ timeout: 15_000 });
      await convItem.click();
      await expect(sellerPage.locator("section").getByText(uniqueBuyerMsg)).toBeVisible({
        timeout: 10_000,
      });

      // Seller replies
      await sellerPage.fill("#chat-input", uniqueSellerReply);
      await sellerPage
        .locator('section form button[type="submit"]')
        .click();
      await expect(sellerPage.getByText(uniqueSellerReply).first()).toBeVisible({
        timeout: 10_000,
      });

      // 3. Buyer receives Seller's reply via adaptive delta polling without reload!
      await expect(buyerPage.getByText(uniqueSellerReply).first()).toBeVisible({
        timeout: 15_000,
      });

      // 4. Seller blocks & unblocks cleanly
      sellerPage.once("dialog", (d) => d.accept());
      await sellerPage
        .getByRole("button", { name: /^បិទ \(Block\)$|^Block$/i })
        .click();
      await expect(
        sellerPage.getByText(/ការជជែកនេះត្រូវបានបិទ|This conversation is blocked/i)
      ).toBeVisible({ timeout: 10_000 });

      await sellerPage
        .getByRole("button", { name: /^បើកវិញ \(Unblock\)$|^Unblock$/i })
        .click();
      await expect(sellerPage.locator("#chat-input")).toBeVisible({ timeout: 10_000 });
    } finally {
      await buyerContext.close();
      await sellerContext.close();
    }
  });
});
