import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Inter, Noto_Sans_Khmer } from "next/font/google";
import "@/styles/globals.css";
import { TopHeader } from "@/components/layout/TopHeader";
import { BottomNav } from "@/components/layout/BottomNav";
import { Footer } from "@/components/layout/Footer";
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

export const metadata: Metadata = {
  title: {
    default: "មេគង្គ (Mekong) — ទីផ្សារទិញ-លក់ទំនុកចិត្តខ្ពស់នៅកម្ពុជា",
    template: "%s | Mekong (មេគង្គ)",
  },
  description:
    "Cambodia's trust-first, mobile-first C2C classifieds marketplace. Buy and sell cars, phones, real estate, and more with verified contacts.",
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

  const theme =
    process.env.NEXT_PUBLIC_THEME === "retail-giant"
      ? "retail-giant"
      : "river-teal";

  return (
    <html
      lang={lang}
      data-theme={theme}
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
        </LanguageProvider>
      </body>
    </html>
  );
}
