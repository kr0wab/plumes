import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { glassCard } from "@/lib/ui";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Meta");
  return {
    title: t("privacyTitle"),
    description: t("privacyDescription"),
    alternates: { canonical: "/privacy" },
  };
}

const EFFECTIVE = new Date("2026-05-20");

export default async function PrivacyPage() {
  const t = await getTranslations("Privacy");
  const locale = await getLocale();
  // Plain "en" would format US-style; keep the British day-month order.
  const effectiveDate = EFFECTIVE.toLocaleDateString(locale === "en" ? "en-GB" : locale, {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  const strong = (chunks: React.ReactNode) => <strong>{chunks}</strong>;

  return (
    <>
      <div
        aria-hidden
        className="fixed inset-0 z-0 pointer-events-none"
        style={{
          backgroundImage: "url(/backgrounds/credit-bg.svg)",
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundRepeat: "no-repeat",
        }}
      />

      <div className="relative z-10 flex-1 flex flex-col items-center px-5 max-w-md mx-auto w-full gap-6 pt-4 pb-16 text-white">
        <div className="text-center">
          <h1 className="text-2xl font-bold">{t("title")}</h1>
          <p className="text-xs text-white/40 mt-1">{t("effective", { date: effectiveDate })}</p>
        </div>

        <div className="h-16" />

        <Section title={t("collectTitle")}>
          <P>{t("collectP1")}</P>
          <P>{t.rich("collectP2", { strong })}</P>
        </Section>

        <Section title={t("useTitle")}>
          <P>{t("useP1")}</P>
          <P>{t("useP2")}</P>
          <P>{t("useP3")}</P>
        </Section>

        <Section title={t("thirdTitle")}>
          <ul className="space-y-2 text-sm text-white/80">
            <li><Pill>Firebase / Google</Pill> {t("thirdFirebase")}</li>
            <li><Pill>BirdNET</Pill> {t("thirdBirdnet")}</li>
            <li><Pill>eBird</Pill> {t("thirdEbird")}</li>
            <li><Pill>xeno-canto</Pill> {t("thirdXenocanto")}</li>
            <li><Pill>GBIF</Pill> {t("thirdGbif")}</li>
            <li><Pill>Wikipedia</Pill> {t("thirdWikipedia")}</li>
            <li><Pill>OpenStreetMap / Nominatim</Pill> {t("thirdOsm")}</li>
            <li><Pill>Vercel</Pill> {t("thirdVercel")}</li>
          </ul>
          <P>{t("thirdP")}</P>
        </Section>

        <Section title={t("rightsTitle")}>
          <P>{t("rightsP")}</P>
          <ul className="space-y-1.5 text-sm text-white/80 list-disc list-inside">
            <li>{t.rich("rightsAccess", { strong })}</li>
            <li>{t.rich("rightsDeletion", { strong })}</li>
            <li>{t.rich("rightsOptOut", { strong })}</li>
          </ul>
        </Section>

        <Section title={t("retentionTitle")}>
          <P>{t("retentionP")}</P>
        </Section>

        <Section title={t("childrenTitle")}>
          <P>{t("childrenP")}</P>
        </Section>

        <Section title={t("contactTitle")}>
          <P>
            {t.rich("contactP", {
              link: (chunks) => (
                <a
                  href="mailto:plumesapp@proton.me"
                  className="underline underline-offset-2 text-white"
                >
                  {chunks}
                </a>
              ),
            })}
          </P>
        </Section>

        <p className="text-xs text-white/30 text-center mt-4">
          {t("madeWith")}
        </p>
      </div>
    </>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`w-full ${glassCard} p-5 space-y-3`}>
      <p className="text-xs uppercase tracking-widest text-white/50 font-medium">
        {title}
      </p>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-white/80 leading-relaxed">{children}</p>;
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-block rounded-full bg-white/15 border border-white/25 px-2 py-0.5 text-xs font-medium text-white mr-1">
      {children}
    </span>
  );
}
