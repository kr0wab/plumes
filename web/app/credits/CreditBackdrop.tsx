"use client";

import { usePageCanvas } from "@/lib/usePageCanvas";

export function CreditBackdrop() {
  usePageCanvas("#913c1c");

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
