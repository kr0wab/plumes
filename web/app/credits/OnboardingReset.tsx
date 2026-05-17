"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/** Shown only on localhost — lets you replay the onboarding without clearing DevTools. */
export function OnboardingReset() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(
      typeof window !== "undefined" && window.location.hostname === "localhost"
    );
  }, []);

  if (!visible) return null;

  function reset() {
    localStorage.removeItem("plumes_onboarded");
    router.push("/onboarding");
  }

  return (
    <button
      type="button"
      onClick={reset}
      className="text-xs tracking-[0.16em] uppercase text-white/20 hover:text-white/50 transition-colors mt-2"
    >
      Replay onboarding
    </button>
  );
}
