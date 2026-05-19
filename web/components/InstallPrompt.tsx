"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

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

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallPrompt() {
  const pathname = usePathname();
  const [mode, setMode] = useState<Mode>("none");
  const [dismissed, setDismissed] = useState(true);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    // Already dismissed in this browser? Don't show again.
    if (localStorage.getItem(DISMISSED_KEY)) return;

    // Already installed (running as PWA)? Don't show.
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true;
    if (standalone) return;

    const ua = navigator.userAgent;
    const isIOS = /iPad|iPhone|iPod/.test(ua);
    // CriOS = Chrome on iOS, FxiOS = Firefox, EdgiOS = Edge.
    const isIOSSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    const isIOSOther = isIOS && !isIOSSafari;
    const isMac = /Macintosh/.test(ua);
    const isMacSafari = isMac && /Safari/.test(ua) && !/Chrome|Edg|Firefox/.test(ua);

    if (isIOSSafari) {
      setMode("ios-safari");
      setDismissed(false);
      return;
    }
    if (isIOSOther) {
      setMode("ios-other");
      setDismissed(false);
      return;
    }
    if (isMacSafari) {
      setMode("desktop-safari");
      setDismissed(false);
      return;
    }

    // Chromium-based browsers: wait for the event before showing.
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setMode("native");
      setDismissed(false);
    };
    window.addEventListener("beforeinstallprompt", handler);
    // If the app gets installed via the browser's own UI, clear the banner.
    const installed = () => {
      localStorage.setItem(DISMISSED_KEY, "1");
      setDismissed(true);
    };
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", handler);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  const dismiss = useCallback(() => {
    localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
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
          <p className="text-sm font-semibold leading-tight">Install plumes</p>
          <p className="text-xs text-white/65 leading-snug mt-0.5">
            {mode === "native" && "Add the app to your device for faster access and offline use."}
            {mode === "ios-safari" && (
              <>
                Tap the <span className="font-medium text-white/90">Share</span> icon, then{" "}
                <span className="font-medium text-white/90">Add to Home Screen</span>.
              </>
            )}
            {mode === "ios-other" && "Open this page in Safari to add it to your Home Screen."}
            {mode === "desktop-safari" && (
              <>
                In Safari, choose <span className="font-medium text-white/90">File → Add to Dock</span>.
              </>
            )}
          </p>
        </div>

        {mode === "native" && (
          <button
            type="button"
            onClick={triggerNative}
            className="shrink-0 rounded-full bg-leaf text-white text-xs font-semibold py-1.5 px-4 active:scale-95 transition-transform"
          >
            Install
          </button>
        )}

        <button
          type="button"
          onClick={dismiss}
          aria-label="Dismiss install prompt"
          className="shrink-0 w-7 h-7 flex items-center justify-center rounded-full text-white/50 hover:text-white hover:bg-white/10 text-lg leading-none transition-colors"
        >
          ×
        </button>
      </div>
    </div>
  );
}
