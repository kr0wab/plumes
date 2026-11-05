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
      <div role="radiogroup" aria-labelledby="language-label" className="grid grid-cols-3 gap-2">
        {LOCALES.map((locale) => {
          const selected = locale === current;
          return (
            <button
              key={locale}
              type="button"
              role="radio"
              aria-checked={selected}
              lang={locale}
              onClick={() => choose(locale)}
              className={`rounded-full py-2 text-sm font-medium transition-colors ${
                selected ? "bg-white text-gray-800 shadow" : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              {LOCALE_NAMES[locale]}
            </button>
          );
        })}
      </div>
    </section>
  );
}
