import type { Metadata, Viewport } from "next";
import { Bungee_Hairline, Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { BottomNav } from "@/components/BottomNav";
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

export const metadata: Metadata = {
  title: "plumes — pocket birding",
  description:
    "Record bird sounds, identify them with BirdNET, and grow your personal Pokédex of feathered friends.",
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

export const viewport: Viewport = {
  themeColor: "#2f6b3a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${bungeeHairline.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="relative z-10 px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2 flex items-center justify-center bg-[var(--page-canvas)] transition-colors duration-300">
          <Link
            href="/"
            aria-label="plumes"
            className="select-none text-[2.5rem] font-bold tracking-[0.25em] text-white uppercase [font-family:var(--font-bungee-hairline)]"
          >
            plumes
          </Link>
        </header>
        <main className="flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+5rem)]">
          {children}
        </main>
        <BottomNav />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}

