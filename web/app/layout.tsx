import type { Metadata, Viewport } from "next";
import { Bungee_Hairline, Geist, Geist_Mono } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { AppHeader } from "@/components/AppHeader";
import { AppMain } from "@/components/AppMain";
import { BottomNav } from "@/components/BottomNav";
import { InstallPrompt } from "@/components/InstallPrompt";
import { BASE_OPEN_GRAPH, SITE_URL } from "@/lib/site";
import "./globals.css";

const bungeeHairline = Bungee_Hairline({
  variable: "--font-bungee-hairline",
  weight: "400",
  subsets: ["latin"],
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Meta");
  return {
    metadataBase: new URL(SITE_URL),
    title: t("rootTitle"),
    description: t("rootDescription"),
    openGraph: { ...BASE_OPEN_GRAPH, locale: t("ogLocale"), title: t("rootTitle") },
    twitter: { card: "summary_large_image" },
    verification: { google: "s6jOoUR52tMcqwtLzZ0QIafQEc8H2C6ggBl1F1EzNOU" },
    manifest: "/manifest.webmanifest",
    icons: {
      icon: [
        { url: "/icon.svg", type: "image/svg+xml" },
        { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: "/icon-512.png",
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "plumes",
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#2f6b3a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  const t = await getTranslations("Layout");
  return (
    <html
      lang={locale}
      className={`${bungeeHairline.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[9999] focus:rounded-full focus:bg-leaf focus:text-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
          >
            {t("skipToContent")}
          </a>
          <AppHeader />
          <AppMain>{children}</AppMain>
          <InstallPrompt />
          <BottomNav />
          <Analytics />
          <SpeedInsights />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}

