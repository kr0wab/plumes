import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { CreditBackdrop } from "./CreditBackdrop";
import { OnboardingReset } from "./OnboardingReset";
import { glassCard } from "@/lib/ui";
import { bookCoverUrl, bookLocale, bookUrl } from "@/lib/book";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Meta");
  return {
    title: t("creditsTitle"),
    description: t("creditsDescription"),
    alternates: { canonical: "/credits" },
  };
}

const RELEASE = new Date("2026-11-05");

export default async function CreditsPage() {
  const t = await getTranslations("Credits");
  const locale = await getLocale();
  // Plain "en" would format US-style; keep the British day-month order.
  const releaseDate = RELEASE.toLocaleDateString(locale === "en" ? "en-GB" : locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const italic = (chunks: React.ReactNode) => <span className="italic">{chunks}</span>;

  return (
    <>
      <CreditBackdrop />
      <div className="relative z-10 flex-1 flex flex-col items-center px-5 max-w-md mx-auto w-full gap-8 pt-4 pb-10 text-white">

        <div className="text-center">
          <h1 className="sr-only">{t("title")}</h1>
          <p className="text-sm text-white/60">{t.rich("version", { i: italic })}</p>
          <p className="text-xs text-white/40">{releaseDate}</p>
        </div>

        <div className="h-24" />

        <div className={`w-full ${glassCard} p-5 space-y-5`}>

          <CreditSection title={t("development")}>
            <p>Marc Wabnitz</p>
          </CreditSection>

          <CreditSection title={t("illustrations")}>
            <p>Unsplash</p>
            <p>Getty Images</p>
          </CreditSection>

          <CreditSection title={t("recognition")}>
            <p>BirdNET — Cornell Lab of Ornithology</p>
            <p className="text-xs font-normal text-white/60">
              {t.rich("birdnetLicense", {
                license: (chunks) => (
                  <a
                    href="https://creativecommons.org/licenses/by-nc-sa/4.0/"
                    target="_blank"
                    rel="noopener license"
                    className="underline underline-offset-4 decoration-white/40 hover:decoration-white transition-colors"
                  >
                    {chunks}
                  </a>
                ),
              })}
            </p>
          </CreditSection>

          <CreditSection title={t("birdData")}>
            <p>eBird — Cornell Lab of Ornithology</p>
            <p>GBIF — Global Biodiversity Information Facility</p>
            <p>xeno-canto</p>
          </CreditSection>

          <CreditSection title={t("speciesInfo")}>
            <p>Wikipedia / Wikimedia Commons</p>
          </CreditSection>

          <CreditSection title={t("maps")}>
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
            src={bookCoverUrl(locale)}
            width={360}
            height={262}
            loading="lazy"
            alt={t("bookCoverAlt")}
            className="w-24 h-auto rounded-md shrink-0"
          />
          <div className="space-y-2">
            <h2 id="book-title" className="text-xs uppercase tracking-widest text-white/50 font-medium">
              {t("bookHeading")}
            </h2>
            <p className="text-sm font-medium leading-snug">{t("bookTitle")}</p>
            <p className="text-sm text-white/70 leading-snug">
              {t("bookBody")}
            </p>
            <a
              href={bookUrl(locale)}
              hrefLang={bookLocale(locale)}
              target="_blank"
              rel="noopener"
              className="inline-block text-sm underline underline-offset-4 decoration-white/40 hover:decoration-white transition-colors"
            >
              {t("bookLink")}
            </a>
          </div>
        </section>

        <p className="text-center text-sm text-white/80 leading-relaxed px-4">
          {t.rich("thanks", { i: italic })}
        </p>

        <p className="text-sm text-white/50 mt-auto">{t("madeWith")}</p>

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
