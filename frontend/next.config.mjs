/** @type {import('next').NextConfig} */
const internalApiOrigin =
  process.env.INTERNAL_API_ORIGIN || "http://127.0.0.1:8000";

const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  images: {
    unoptimized: true,
    remotePatterns: [
      { protocol: "http", hostname: "127.0.0.1", port: "8000" },
      { protocol: "http", hostname: "localhost", port: "8000" },
      { protocol: "https", hostname: "**.r2.dev" },
      { protocol: "https", hostname: "**.mekong.market" },
    ],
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
