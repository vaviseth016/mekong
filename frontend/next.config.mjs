/** @type {import('next').NextConfig} */
const internalApiOrigin =
  process.env.INTERNAL_API_ORIGIN || "http://127.0.0.1:8000";

const isDev = process.env.NODE_ENV !== "production";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https://challenges.cloudflare.com https://telegram.org`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${isDev ? " http://127.0.0.1:8000 http://localhost:8000" : ""} https://*.r2.dev https://*.mekong.market https://t.me https://*.telegram.org`,
  `media-src 'self' blob:${isDev ? " http://127.0.0.1:8000 http://localhost:8000" : ""} https://*.r2.dev https://*.mekong.market`,
  "font-src 'self' data:",
  "connect-src 'self' https://challenges.cloudflare.com",
  "frame-src 'self' https://challenges.cloudflare.com https://oauth.telegram.org",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "http", hostname: "127.0.0.1", port: "8000" },
      { protocol: "http", hostname: "localhost", port: "8000" },
      { protocol: "https", hostname: "**.r2.dev" },
      { protocol: "https", hostname: "**.mekong.market" },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()",
          },
          { key: "Content-Security-Policy", value: cspDirectives },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/media/:path*",
        destination: `${internalApiOrigin}/media/:path*`,
      },
    ];
  },
};

export default nextConfig;
