import { DEFAULT_LOCALE, isLocale, type Locale } from "@/i18n/config";

/**
 * The Plumes picture book on the Tierra Books site, one edition per UI language.
 * The French edition is the original and lives at the bare /plumes path.
 */
const BOOK_SITE = "https://tierrabooks.vercel.app";

// Editions that exist; other UI languages (German for now) link to the English one.
const BOOK_EDITIONS: readonly Locale[] = ["en", "es", "fr"];

export function bookLocale(locale: string): Locale {
  if (!isLocale(locale)) return DEFAULT_LOCALE;
  return BOOK_EDITIONS.includes(locale) ? locale : DEFAULT_LOCALE;
}

export function bookUrl(locale: string): string {
  const lang = bookLocale(locale);
  return `${BOOK_SITE}/${lang === "fr" ? "plumes" : `plumes-${lang}`}`;
}

export function bookCoverUrl(locale: string): string {
  return `${BOOK_SITE}/img/plumes-cover-${bookLocale(locale)}-360.webp`;
}
