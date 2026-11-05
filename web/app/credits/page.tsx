import type { Metadata } from "next";

import { CreditBackdrop } from "./CreditBackdrop";
import { OnboardingReset } from "./OnboardingReset";
import { glassCard } from "@/lib/ui";

export const metadata: Metadata = {
  title: "Credits — plumes",
  description: "The people, data sources and open projects behind plumes, the bird recognition game.",
  alternates: { canonical: "/credits" },
};

const RELEASE_DATE = new Date("2026-05-20").toLocaleDateString("en-GB", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

export default function CreditsPage() {
  return (
    <>
      <CreditBackdrop />
      <div className="relative z-10 flex-1 flex flex-col items-center px-5 max-w-md mx-auto w-full gap-8 pt-4 pb-10 text-white">

        <div className="text-center">
          <h1 className="sr-only">Credits</h1>
          <p className="text-sm text-white/60">Version 1.0 — <span className="italic">Acanthis cabaret</span></p>
          <p className="text-xs text-white/40">{RELEASE_DATE}</p>
        </div>

        <div className="h-24" />

        <div className={`w-full ${glassCard} p-5 space-y-5`}>

          <CreditSection title="Development">
            <p>Marc Wabnitz</p>
          </CreditSection>

          <CreditSection title="Illustrations">
            <p>Unsplash</p>
            <p>Getty Images</p>
          </CreditSection>

          <CreditSection title="Bird Recognition">
            <p>BirdNET — Cornell Lab of Ornithology</p>
          </CreditSection>

          <CreditSection title="Bird Data">
            <p>eBird — Cornell Lab of Ornithology</p>
            <p>xeno-canto</p>
          </CreditSection>

          <CreditSection title="Species Info & Images">
            <p>Wikipedia / Wikimedia Commons</p>
          </CreditSection>

          <CreditSection title="Maps">
            <p>OpenStreetMap</p>
            <p>OpenFreeMap</p>
            <p>OpenMapTiles</p>
            <p>MapLibre</p>
          </CreditSection>

        </div>

        <section
          aria-labelledby="book-title"
          className={`w-full ${glassCard} p-5 flex items-center gap-4`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- cover hosted on the book site */}
          <img
            src="https://tierrabooks.vercel.app/img/plumes-cover-en-360.webp"
            width={360}
            height={262}
            loading="lazy"
            alt="Cover of the picture book Plumes: a gull on a post by the sea"
            className="w-24 h-auto rounded-md shrink-0"
          />
          <div className="space-y-2">
            <h2 id="book-title" className="text-xs uppercase tracking-widest text-white/50 font-medium">
              The book
            </h2>
            <p className="text-sm font-medium leading-snug">Plumes is also a children’s book</p>
            <p className="text-sm text-white/70 leading-snug">
              A gull travels the world in search of the bird without feathers. A picture book for ages 4–8, in
              English, French and Spanish.
            </p>
            <a
              href="https://tierrabooks.vercel.app/plumes-en"
              hrefLang="en"
              target="_blank"
              rel="noopener"
              className="inline-block text-sm underline underline-offset-4 decoration-white/40 hover:decoration-white transition-colors"
            >
              Discover the book →
            </a>
          </div>
        </section>

        <p className="text-center text-sm text-white/80 leading-relaxed px-4">
          Special thanks to my wife Andrea —{" "}
          <span className="italic">you will always be my little bird.</span>
        </p>

        <p className="text-sm text-white/50 mt-auto">Made with ♥ in Madrid</p>

        <OnboardingReset />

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
