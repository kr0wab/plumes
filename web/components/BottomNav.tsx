"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { BadgeIcon, BinocularsIcon, BirdIcon, MicIcon } from "@/components/Icons";

export function BottomNav() {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-border/70 bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/80">
      <div className="max-w-md mx-auto flex justify-around pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <NavLink href="/" label="Record" icon={<MicIcon className="w-6 h-6" />} />
        <NavLink href="/collection" label="Collection" icon={<BirdIcon className="w-6 h-6" />} />
        <NavLink href="/profile" label="Badges" icon={<BadgeIcon className="w-6 h-6" />} />
        <NavLink href="/feed" label="Feed" icon={<BinocularsIcon className="w-6 h-6" />} />
      </div>
    </nav>
  );
}

function NavLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;

  return (
    <Link
      href={href}
      aria-label={label}
      className="flex flex-col items-center gap-1 p-2 rounded-md active:scale-95 transition"
    >
      <span className={active ? "text-leaf" : "text-foreground/80 hover:text-accent-strong"}>
        {icon}
      </span>
      <span className={`h-0.5 w-6 rounded-full transition-colors ${active ? "bg-leaf" : "bg-transparent"}`} />
    </Link>
  );
}
