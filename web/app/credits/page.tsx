"use client";

import { useEffect } from "react";

function CreditBackdrop() {
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--page-canvas", "#913c1c");
    return () => { root.style.removeProperty("--page-canvas"); };
  }, []);

  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 pointer-events-none select-none"
      style={{
        backgroundImage: "url(/credit-bg.svg)",
        backgroundSize: "100% auto",
        backgroundRepeat: "repeat-y",
      }}
    />
  );
}

export default function CreditsPage() {
  return (
    <>
      <CreditBackdrop />
      <div className="relative z-10 flex-1 flex flex-col items-center px-5 max-w-md mx-auto w-full gap-8 pt-4 pb-10 text-white">

        <p className="text-sm text-white/60">Version 0.1</p>

        <div className="h-24" />

        <div className="w-full rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-5 space-y-5">

          <CreditSection title="Development">
            <p>Marc Wabnitz</p>
          </CreditSection>

          <CreditSection title="Illustrations">
            <p>Unsplash</p>
            <p>Getty Images</p>
          </CreditSection>

          <CreditSection title="Bird Recognition">
            <p>BirdNET</p>
          </CreditSection>

        </div>

        <p className="text-center text-sm text-white/80 leading-relaxed px-4">
          Special thanks to my wife Andrea —{" "}
          <span className="italic">you will always be my little bird.</span>
        </p>

        <p className="text-sm text-white/50 mt-auto">Made with ♥ in Madrid</p>

      </div>
    </>
  );
}

function CreditSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs uppercase tracking-widest text-white/50 font-medium">
        {title}
      </p>
      <div className="text-sm font-medium space-y-0.5">{children}</div>
    </div>
  );
}
