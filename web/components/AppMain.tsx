"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * Wraps page content in <main>. On routes that own their own chrome
 * (e.g. the public landing page), the bottom-nav padding is removed.
 */
export function AppMain({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const ownsChrome = pathname === "/landing";

  return (
    <main
      id="main-content"
      className={
        ownsChrome
          ? "flex-1 flex flex-col"
          : "flex-1 flex flex-col pb-[calc(env(safe-area-inset-bottom)+5rem)]"
      }
    >
      {children}
    </main>
  );
}
