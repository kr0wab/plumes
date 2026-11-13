import type { Viewport } from "next";
import type { ReactNode } from "react";

// First onboarding screen's top edge, server-rendered so the status bar is
// right before hydration (the root layout's green would show otherwise).
export const viewport: Viewport = { themeColor: "#315460" };

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <style>{":root{--page-canvas:#315460}"}</style>
      {children}
    </>
  );
}
