"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { saveLocale } from "@/lib/locale";
import { glassCard } from "@/lib/ui";

/** Profile setting: pick the app language (overrides the browser's). */
export function LanguagePicker() {
  const t = useTranslations("Profile");
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function choose(locale: Locale) {
    if (locale === current) return;
    await saveLocale(locale);
    // Re-render server components with the new cookie.
    startTransition(() => router.refresh());
  }

  return (
    <section className={`${glassCard} px-4 py-3 space-y-2`} aria-busy={pending}>
      <h2 id="language-label" className="text-sm font-medium text-white">
        {t("language")}
      </h2>
      <div className="relative">
        <select
          aria-labelledby="language-label"
          value={current}
          disabled={pending}
          onChange={(e) => choose(e.target.value as Locale)}
          className="w-full appearance-none rounded-full bg-white/15 py-2.5 pl-4 pr-10 text-sm font-medium text-white transition-colors hover:bg-white/25 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60"
        >
          {LOCALES.map((locale) => (
            <option key={locale} value={locale} lang={locale} className="bg-white text-gray-800">
              {LOCALE_NAMES[locale]}
            </option>
          ))}
        </select>
        <svg
          aria-hidden
          width="12"
          height="8"
          viewBox="0 0 12 8"
          fill="none"
          className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-white/70"
        >
          <path d="M1 1.5l5 5 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    </section>
  );
}
