/**
 * Client-side language preference: a cookie the server reads on each request
 * (see i18n/request.ts), mirrored to the user's synced meta so it follows a
 * signed-in user to other devices.
 */
import { isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/config";
import { getCloudMeta, syncMeta } from "@/lib/cloudSync";
import { setMeta } from "@/lib/db";

const META_KEY = "locale";
const ONE_YEAR = 60 * 60 * 24 * 365;

/** The language explicitly chosen on this device, if any. */
export function getSavedLocale(): Locale | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${LOCALE_COOKIE}=([^;]*)`));
  const value = match ? decodeURIComponent(match[1]) : null;
  return isLocale(value) ? value : null;
}

function writeCookie(locale: Locale) {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
}

/** Save the choice on this device and, when signed in, to the account. */
export async function saveLocale(locale: Locale): Promise<void> {
  writeCookie(locale);
  await setMeta(META_KEY, locale);
  syncMeta(META_KEY, locale);
}

/**
 * On sign-in: a device with no explicit choice adopts the account's language;
 * a device with one pushes it to an account that has none. Returns true when
 * the cookie changed and the page should re-render.
 */
export async function reconcileLocaleOnSignIn(uid: string): Promise<boolean> {
  const local = getSavedLocale();
  const cloud = await getCloudMeta<string>(uid, META_KEY);
  if (!local && isLocale(cloud)) {
    writeCookie(cloud);
    await setMeta(META_KEY, cloud);
    return true;
  }
  if (local && !isLocale(cloud)) syncMeta(META_KEY, local);
  return false;
}
