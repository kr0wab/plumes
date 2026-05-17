"use client";

import { OnboardingFlow } from "@/components/OnboardingFlow";

export default function OnboardingPage() {
  function complete() {
    localStorage.setItem("plumes_onboarded", "1");
    window.location.replace("/");
  }
  return <OnboardingFlow onComplete={complete} />;
}
