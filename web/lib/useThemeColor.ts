import { useEffect } from "react";

/**
 * Dynamically updates <meta name="theme-color"> to match the page's background.
 * Restores the previous value on unmount.
 *
 * Works on Android Chrome (browser chrome + status bar) and in PWA mode on iOS
 * (status bar is translucent, so it inherits the content colour behind it).
 * Pass null to skip the update (e.g. conditional flows).
 */
export function useThemeColor(color: string | null) {
  useEffect(() => {
    if (!color) return;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]',
    );
    if (!meta) return;
    const prev = meta.content;
    meta.content = color;
    return () => {
      meta.content = prev;
    };
  }, [color]);
}
