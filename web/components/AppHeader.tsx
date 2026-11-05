"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * Centered wordmark header rendered above every route — except the public
 * landing page, which owns its own chrome.
 */
export function AppHeader() {
  const pathname = usePathname();
  const t = useTranslations("Nav");
  if (pathname === "/landing") return null;

  return (
    <header className="relative z-10 px-5 pt-[calc(env(safe-area-inset-top)+2rem)] pb-2 flex items-center justify-center">
      <Link
        href="/"
        aria-label={t("home")}
        className="select-none text-[2.5rem] font-bold tracking-[0.25em] text-white uppercase [font-family:var(--font-bungee-hairline)]"
      >
        plumes
      </Link>
    </header>
  );
}
