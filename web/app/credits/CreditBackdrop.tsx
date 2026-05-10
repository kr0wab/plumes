"use client";

import { useEffect } from "react";
import { useThemeColor } from "@/lib/useThemeColor";

export function CreditBackdrop() {
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--page-canvas", "#913c1c");
    return () => { root.style.removeProperty("--page-canvas"); };
  }, []);
  useThemeColor("#913c1c");

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 pointer-events-none select-none"
      style={{
        backgroundImage: "url(/backgrounds/credit-bg.svg)",
        backgroundSize: "100% auto",
        backgroundRepeat: "repeat-y",
      }}
    />
  );
}
