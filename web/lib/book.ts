import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";

/**
 * The Plumes picture book on the Tierra Books site, one edition per UI language.
 * The French edition is the original and lives at the bare /plumes path.
 */
const BOOK_SITE = "https://tierrabooks.vercel.app";

export function bookLocale(locale: string): Locale {
  return isLocale(locale) ? locale : DEFAULT_LOCALE;
}

export function bookUrl(locale: string): string {
  const lang = bookLocale(locale);
  return `${BOOK_SITE}/${lang === "fr" ? "plumes" : `plumes-${lang}`}`;
}

export function bookCoverUrl(locale: string): string {
  return `${BOOK_SITE}/img/plumes-cover-${bookLocale(locale)}-360.webp`;
}
