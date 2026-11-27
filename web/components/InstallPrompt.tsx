"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

import { noopSubscribe } from "@/lib/clientValue";

/**
 * Cross-platform install prompt.
 *
 * Three flows depending on the user's environment:
 *   - "native"        Chrome/Edge/etc. fired `beforeinstallprompt`. One-tap install.
 *   - "ios-safari"    iOS Safari — show Share → Add to Home Screen instructions.
 *   - "ios-other"     iOS in Chrome/Firefox/etc. — must reopen in Safari.
 *   - "desktop-safari" macOS Safari — File → Add to Dock.
 *
 * Hidden when already installed (standalone), on routes that own their own
 * chrome (/landing, /onboarding), or after the user dismisses it.
 */

const DISMISSED_KEY = "plumes-install-dismissed";

type Mode = "native" | "ios-safari" | "ios-other" | "desktop-safari" | "none";

/**
 * Which flow this browser gets: a fixed instructions flow, "chromium" to wait
 * for `beforeinstallprompt`, or "hidden" (dismissed before, already installed,
 * or on the server).
 */
type Platform = "ios-safari" | "ios-other" | "desktop-safari" | "chromium" | "hidden";

function detectPlatform(): Platform {
  try {
    if (localStorage.getItem(DISMISSED_KEY)) return "hidden";
  } catch {
    return "hidden";
  }
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as { standalone?: boolean }).standalone === true;
  if (standalone) return "hidden";

  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua);
  // CriOS = Chrome on iOS, FxiOS = Firefox, EdgiOS = Edge.
  const isIOSSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  const isMac = /Macintosh/.test(ua);
  const isMacSafari = isMac && /Safari/.test(ua) && !/Chrome|Edg|Firefox/.test(ua);
  if (isIOSSafari) return "ios-safari";
  if (isIOS) return "ios-other";
  if (isMacSafari) return "desktop-safari";
  return "chromium";
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const t = useTranslations("Install");
  const pathname = usePathname();
  const platform = useSyncExternalStore(noopSubscribe, detectPlatform, () => "hidden" as const);
  const [dismissedNow, setDismissedNow] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const mode: Mode = platform === "chromium" ? (deferred ? "native" : "none") : platform === "hidden" ? "none" : platform;
  const dismissed = dismissedNow;

  useEffect(() => {
    if (platform !== "chromium") return;
    // Chromium-based browsers: wait for the event before showing.
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    // If the app gets installed via the browser's own UI, clear the banner.
    const installed = () => {
      localStorage.setItem(DISMISSED_KEY, "1");
      setDismissedNow(true);
    };
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installed);
    };
  }, [platform]);

  const dismiss = useCallback(() => {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissedNow(true);
  }, []);

  const triggerNative = useCallback(async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* user cancelled / browser swallowed it — fine */
    }
    dismiss();
  }, [deferred, dismiss]);

  if (dismissed || mode === "none") return null;
  if (pathname === "/landing" || pathname === "/onboarding") return null;

  return (
    <div
      className="fixed inset-x-0 z-40 px-4 pointer-events-none"
      style={{
        bottom: "calc(env(safe-area-inset-bottom) + 5.25rem)",
      }}
    >
      <div className="max-w-md mx-auto pointer-events-auto rounded-2xl bg-gray-900/85 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/40 px-4 py-3 flex items-center gap-3 text-white">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold leading-tight">{t("title")}</p>
          <p className="text-xs text-white/65 leading-snug mt-0.5">
            {mode === "native" && t("native")}
            {mode === "ios-safari" && t.rich("iosSafari", { b: highlight })}
            {mode === "ios-other" && t("iosOther")}
            {mode === "desktop-safari" && t.rich("desktopSafari", { b: highlight })}
          </p>
        </div>

        {mode === "native" && (
          <button
            type="button"
            onClick={triggerNative}
            className="shrink-0 rounded-full bg-leaf text-white text-xs font-semibold py-1.5 px-4 active:scale-95 transition-transform"
          >
            {t("install")}
          </button>
        )}

        <button
          type="button"
          onClick={dismiss}
          aria-label={t("dismiss")}
          className="shrink-0 w-7 h-7 flex items-center justify-center rounded-full text-white/50 hover:text-white hover:bg-white/10 text-lg leading-none transition-colors"
        >
          ×
        </button>
      </div>
    </div>
  );
}

function highlight(chunks: React.ReactNode) {
  return <span className="font-medium text-white/90">{chunks}</span>;
}
