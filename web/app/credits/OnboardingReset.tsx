"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";

/** Near-invisible reset link — lets you replay the onboarding without clearing DevTools. */
export function OnboardingReset() {
  const router = useRouter();
  const t = useTranslations("Credits");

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
      {t("replayOnboarding")}
    </button>
  );
}
