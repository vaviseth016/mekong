import { deflateSync } from "node:zlib";
import { expect, type Page } from "@playwright/test";

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a valid 64x64 RGB PNG with randomized high-contrast blocks
 * so Pillow magic-byte validation passes and 64-bit dHash never collides.
 */
export function createUniquePngBuffer(seed = Date.now()): Buffer {
  const width = 64;
  const height = 64;
  let state = (seed >>> 0) || 123456789;
  const nextRand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state;
  };

  // Create distinct block grid colors for high perceptual hash entropy
  const blocks: Array<[number, number, number]> = [];
  for (let i = 0; i < 64; i++) {
    blocks.push([
      nextRand() % 256,
      nextRand() % 256,
      nextRand() % 256,
    ]);
  }

  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0; // filter byte: None
    const by = Math.floor(y / 8);
    for (let x = 0; x < width; x++) {
      const bx = Math.floor(x / 8);
      const [r, g, b] = blocks[by * 8 + bx];
      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", deflateSync(raw)),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function loginAsDemoSeller(
  page: Page,
  email: string,
  password: string
): Promise<void> {
  await page.goto("/login", { waitUntil: "networkidle" });
  const emailInput = page.locator("#login-email");
  const passwordInput = page.locator("#login-password");
  await expect(emailInput).toBeVisible();
  await emailInput.fill(email);
  await passwordInput.fill(password);

  const [loginRes] = await Promise.all([
    page.waitForResponse(
      (res) =>
        res.url().includes("/api/auth/login") &&
        res.request().method() === "POST",
      { timeout: 45_000 }
    ),
    page.locator('main button[type="submit"]').click(),
  ]);
  expect(loginRes.status(), "Login response status").toBe(200);
  await expect(page).toHaveURL(/\/me\/profile/, { timeout: 20_000 });
}
