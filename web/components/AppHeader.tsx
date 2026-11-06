"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

/**
 * Centered wordmark header rendered above every route — except the public
 * landing page, which owns its own chrome.
 */
/** Routes whose background illustration is light: the wordmark goes dark there. */
const LIGHT_BACKGROUND_ROUTES = new Set(["/profile"]);

export function AppHeader() {
  const pathname = usePathname();
  const t = useTranslations("Nav");
  if (pathname === "/landing") return null;
  const tone = LIGHT_BACKGROUND_ROUTES.has(pathname) ? "text-[#232021]" : "text-white";

  return (
    <header className="relative z-10 px-5 pt-[calc(env(safe-area-inset-top)+2rem)] pb-2 flex items-center justify-center">
      <Link
        href="/"
        aria-label={t("home")}
        className={`select-none text-[2.5rem] font-bold tracking-[0.25em] ${tone} uppercase [font-family:var(--font-bungee-hairline)]`}
      >
        plumes
      </Link>
    </header>
  );
}
