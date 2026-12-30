import { test, expect, type Page } from "@playwright/test";
import * as fs from "node:fs";
import * as path from "node:path";

const SAVE_SHOTS = process.env.SAVE_RESPONSIVE_SHOTS === "1";
const SHOTS_DIR =
  "C:/Users/vavis/.gemini/antigravity/brain/f4fdab9e-2643-4ebd-a933-351ca761a47b/scratch/responsive";

interface MatrixCase {
  name: string;
  width: number;
  height: number;
  dark: boolean;
  isMobile: boolean;
  savePrefix?: string;
}

const MATRIX: MatrixCase[] = [
  { name: "mobile-small-light", width: 360, height: 800, dark: false, isMobile: true },
  {
    name: "mobile-iphone-light",
    width: 390,
    height: 844,
    dark: false,
    isMobile: true,
    savePrefix: "iphone-light",
  },
  {
    name: "mobile-iphone-dark",
    width: 390,
    height: 844,
    dark: true,
    isMobile: true,
    savePrefix: "iphone-dark",
  },
  {
    name: "tablet-light",
    width: 768,
    height: 1024,
    dark: false,
    isMobile: false,
    savePrefix: "tablet-light",
  },
  {
    name: "desktop-light",
    width: 1440,
    height: 900,
    dark: false,
    isMobile: false,
    savePrefix: "desktop-light",
  },
  {
    name: "desktop-dark",
    width: 1440,
    height: 900,
    dark: true,
    isMobile: false,
    savePrefix: "desktop-dark",
  },
];

function parseAlpha(bg: string): number {
  const rgba = bg.match(/rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(?:,\s*([\d.]+))?\s*\)/);
  if (rgba) return rgba[1] === undefined ? 1 : Number(rgba[1]);
  const modern = bg.match(/rgba?\(\s*[\d.]+\s+[\d.]+\s+[\d.]+\s*(?:\/\s*([\d.]+%?))?\s*\)/);
  if (modern) {
    if (!modern[1]) return 1;
    return modern[1].endsWith("%") ? Number(modern[1].slice(0, -1)) / 100 : Number(modern[1]);
  }
  return bg === "transparent" ? 0 : 1;
}

async function saveShot(page: Page, filename: string) {
  if (!SAVE_SHOTS) return;
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS_DIR, filename), fullPage: false });
}

test.describe("Responsive UI/UX across Mobile, Tablet, and Desktop", () => {
  for (const vp of MATRIX) {
    test(`${vp.name} (${vp.width}x${vp.height}, ${vp.dark ? "dark" : "light"})`, async ({
      browser,
    }) => {
      const baseURL = process.env.E2E_BASE_URL || "http://127.0.0.1:3000";
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        colorScheme: vp.dark ? "dark" : "light",
        baseURL,
      });

      await context.addCookies([
        {
          name: "mekong_color_mode",
          value: vp.dark ? "dark" : "light",
          url: baseURL,
        },
        {
          name: "mekong_lang",
          value: "km",
          url: baseURL,
        },
      ]);

      const page = await context.newPage();
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      page.on("pageerror", (err) => pageErrors.push(err.message));
      const missingMediaUrls: string[] = [];
      page.on("response", (res) => {
        if (res.status() === 404 && res.url().includes("/media/listings/bulk/")) {
          missingMediaUrls.push(res.url());
        }
      });
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          const text = msg.text();
          // Ignore expected aborted autocomplete or missing local bulk demo media files
          if (
            !text.includes("ERR_ABORTED") &&
            !(
              text.includes("Failed to load resource: the server responded with a status of 404") &&
              missingMediaUrls.length > 0
            )
          ) {
            consoleErrors.push(text);
          }
        }
      });

      try {
        // 1. Homepage
        await page.goto("/", { waitUntil: "networkidle" });

        // Confirm theme mode applied
        const hasDarkClass = await page.evaluate(() =>
          document.documentElement.classList.contains("dark")
        );
        expect(hasDarkClass).toBe(vp.dark);

        // No horizontal overflow
        const homeOverflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(homeOverflow.scrollWidth).toBeLessThanOrEqual(homeOverflow.innerWidth + 1);

        // MekongLogo wave visibility (stroke !== fill)
        const logoColors = await page.evaluate(() => {
          const svg = document.querySelector("header svg[role='img']");
          if (!svg) return null;
          const rect = svg.querySelector("rect");
          const paths = svg.querySelectorAll("path");
          if (!rect || paths.length < 2) return null;
          return {
            fill: getComputedStyle(rect).fill,
            waveStroke: getComputedStyle(paths[1]).stroke,
          };
        });
        expect(logoColors).not.toBeNull();
        expect(logoColors!.waveStroke).not.toBe(logoColors!.fill);

        // HeaderSearchBar input usability on mobile
        if (vp.isMobile) {
          const searchBox = await page.locator("header input[type='search']").boundingBox();
          expect(searchBox).not.toBeNull();
          expect(searchBox!.width).toBeGreaterThanOrEqual(220);

          // Category grid compactness (4 cols x 2 rows on mobile)
          const catSection = page.locator("section[aria-labelledby='categories-heading']");
          if ((await catSection.count()) > 0) {
            const catBox = await catSection.boundingBox();
            expect(catBox).not.toBeNull();
            expect(catBox!.height).toBeLessThanOrEqual(285);
          }

          // BottomNav visible, frosted/solid, pinned at bottom, all touch targets >= 44px
          const nav = page.locator("nav[aria-label='Mobile Navigation']");
          await expect(nav).toBeVisible();

          const navStats = await nav.evaluate((el) => {
            const cs = getComputedStyle(el);
            const r = el.getBoundingClientRect();
            const links = Array.from(el.querySelectorAll("a")).map((a) => ({
              text: a.textContent?.trim() || "",
              h: a.getBoundingClientRect().height,
              w: a.getBoundingClientRect().width,
            }));
            return {
              bg: cs.backgroundColor,
              bottom: r.bottom,
              innerHeight: window.innerHeight,
              links,
            };
          });
          expect(parseAlpha(navStats.bg)).toBeGreaterThanOrEqual(0.85);
          expect(Math.abs(navStats.bottom - navStats.innerHeight)).toBeLessThanOrEqual(2);
          expect(navStats.links.length).toBeGreaterThanOrEqual(5);
          for (const link of navStats.links) {
            expect(link.h).toBeGreaterThanOrEqual(44);
          }

          if (vp.savePrefix) {
            await saveShot(page, `${vp.savePrefix}-home.png`);
          }

          // Scroll down and verify BottomNav stays pinned at bottom
          await page.evaluate(() => window.scrollTo(0, 650));
          await page.waitForTimeout(200);
          const scrolledBottom = await nav.evaluate((el) => ({
            bottom: el.getBoundingClientRect().bottom,
            innerHeight: window.innerHeight,
          }));
          expect(Math.abs(scrolledBottom.bottom - scrolledBottom.innerHeight)).toBeLessThanOrEqual(2);

          if (vp.savePrefix === "iphone-light") {
            await saveShot(page, `${vp.savePrefix}-scrolled.png`);
          }
          await page.evaluate(() => window.scrollTo(0, 0));
        } else {
          // Tablet & Desktop: BottomNav hidden
          await expect(page.locator("nav[aria-label='Mobile Navigation']")).toBeHidden();
          if (vp.savePrefix) {
            await saveShot(page, `${vp.savePrefix}-home.png`);
          }
        }

        // Capture first listing link if present
        const firstDetailHref = await page
          .locator("main a[href^='/l/']")
          .first()
          .getAttribute("href")
          .catch(() => null);

        // 2. Search page
        await page.goto("/search", { waitUntil: "networkidle" });
        const searchOverflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(searchOverflow.scrollWidth).toBeLessThanOrEqual(searchOverflow.innerWidth + 1);
        if (vp.savePrefix === "desktop-light") {
          await saveShot(page, `${vp.savePrefix}-search.png`);
        }

        // 3. Login page
        await page.goto("/login", { waitUntil: "networkidle" });
        const loginOverflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          innerWidth: window.innerWidth,
        }));
        expect(loginOverflow.scrollWidth).toBeLessThanOrEqual(loginOverflow.innerWidth + 1);

        // 4. First listing detail page (if available)
        if (firstDetailHref) {
          await page.goto(firstDetailHref, { waitUntil: "networkidle" });
          const detailOverflow = await page.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
          }));
          expect(detailOverflow.scrollWidth).toBeLessThanOrEqual(detailOverflow.innerWidth + 1);
          if (vp.savePrefix === "iphone-light") {
            await saveShot(page, `${vp.savePrefix}-detail.png`);
          }
        }

        expect(pageErrors, `pageerror on ${vp.name}`).toEqual([]);
        expect(consoleErrors, `console.error on ${vp.name}`).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});
