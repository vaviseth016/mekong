import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { Inter, Noto_Sans_Khmer } from "next/font/google";
import "@/styles/globals.css";
import { TopHeader } from "@/components/layout/TopHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { Footer } from "@/components/layout/Footer";
import { PwaRegistrar } from "@/components/pwa/PwaRegistrar";
import { LanguageProvider } from "@/lib/i18n/LanguageProvider";
import { getServerLang } from "@/lib/i18n/server";
import { fetchCurrentUserSSR, fetchLocationsSSR } from "@/lib/api/server";

const notoSansKhmer = Noto_Sans_Khmer({
  subsets: ["khmer", "latin"],
  variable: "--font-noto-sans-khmer",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const envTheme = process.env.NEXT_PUBLIC_THEME;
const activeTheme =
  envTheme === "river-teal" ||
  envTheme === "retail-giant" ||
  envTheme === "lazada"
    ? envTheme
    : "river-teal";

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor:
    activeTheme === "lazada"
      ? [
          { media: "(prefers-color-scheme: light)", color: "#0F146D" },
          { media: "(prefers-color-scheme: dark)", color: "#131A33" },
        ]
      : activeTheme === "retail-giant"
        ? [
            { media: "(prefers-color-scheme: light)", color: "#232F3E" },
            { media: "(prefers-color-scheme: dark)", color: "#172554" },
          ]
        : [
            { media: "(prefers-color-scheme: light)", color: "#065F46" },
            { media: "(prefers-color-scheme: dark)", color: "#111827" },
          ],
};

export const metadata: Metadata = {
  metadataBase: new URL(
    (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
      /\/$/,
      ""
    )
  ),
  title: {
    default: "មេគង្គ (Mekong) — ទីផ្សារទិញ-លក់ទំនុកចិត្តខ្ពស់នៅកម្ពុជា",
    template: "%s | Mekong (មេគង្គ)",
  },
  description:
    "Cambodia's trust-first, mobile-first C2C classifieds marketplace. Buy and sell cars, phones, real estate, and more with verified contacts.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Mekong",
  },
  icons: {
    icon: [
      { url: "/icons/icon.svg?v=3", type: "image/svg+xml" },
      { url: "/icons/icon-192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/icon-192.png?v=3",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [lang, locations, user, cookieStore] = await Promise.all([
    getServerLang(),
    fetchLocationsSSR(),
    fetchCurrentUserSSR(),
    cookies(),
  ]);

  const isDark = cookieStore.get("mekong_color_mode")?.value === "dark";

  return (
    <html
      lang={lang}
      data-theme={activeTheme}
      className={`${notoSansKhmer.variable} ${inter.variable}${isDark ? " dark" : ""}`}
    >
      <body className="min-h-screen flex flex-col bg-background text-foreground antialiased">
        <LanguageProvider initialLang={lang}>
          <TopHeader locations={locations} user={user} initialDark={isDark} />
          <main className="mx-auto w-full max-w-7xl flex-1 px-3 sm:px-4 lg:px-6 py-4 sm:py-6">
            {children}
          </main>
          <Footer />
          <BottomNav />
          <PwaRegistrar />
        </LanguageProvider>
      </body>
    </html>
  );
}
