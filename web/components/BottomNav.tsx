"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";

import { BadgeIcon, BinocularsIcon, BirdIcon, MicIcon } from "@/components/Icons";

function useIsNight() {
  const [isNight, setIsNight] = useState(false);
  useEffect(() => {
    const check = () => {
      const h = new Date().getHours();
      setIsNight(h >= 22 || h < 6);
    };
    check();
    // Re-check every minute so it transitions at the boundary.
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, []);
  return isNight;
}

export function BottomNav() {
  const isNight = useIsNight();
  const pathname = usePathname();
  const t = useTranslations("Nav");

  // Hide on the public landing page — it owns the whole viewport.
  if (pathname === "/landing") return null;

  return (
    <nav
      aria-label={t("main")}
      className={`fixed bottom-0 inset-x-0 z-30 transform-gpu backdrop-blur supports-[backdrop-filter]:bg-opacity-80 transition-colors duration-500 ${
        isNight
          ? "border-t border-white/10 bg-zinc-950/90"
          : "border-t border-border/70 bg-surface/95"
      }`}
    >
      <div className="max-w-md mx-auto flex justify-around pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <NavLink href="/" label={t("record")} icon={<MicIcon className="w-6 h-6" />} isNight={isNight} />
        <NavLink href="/collection" label={t("collection")} icon={<BirdIcon className="w-6 h-6" />} isNight={isNight} />
        <NavLink href="/profile" label={t("badges")} icon={<BadgeIcon className="w-6 h-6" />} isNight={isNight} />
        <NavLink href="/feed" label={t("feed")} icon={<BinocularsIcon className="w-6 h-6" />} isNight={isNight} />
      </div>
    </nav>
  );
}

function NavLink({ href, label, icon, isNight }: { href: string; label: string; icon: ReactNode; isNight: boolean }) {
  const pathname = usePathname();
  const active = pathname === href;

  return (
    <Link
      href={href}
      aria-label={label}
      className="flex flex-col items-center gap-1 p-2 rounded-md active:scale-95 transition"
    >
      <span
        className={
          active
            ? "text-leaf"
            : isNight
              ? "text-white/50 hover:text-white/80"
              : "text-foreground/80 hover:text-accent-strong"
        }
      >
        {icon}
      </span>
      <span className={`h-0.5 w-6 rounded-full transition-colors ${active ? "bg-leaf" : "bg-transparent"}`} />
    </Link>
  );
}
