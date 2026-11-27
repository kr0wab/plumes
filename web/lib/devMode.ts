"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "plumes_dev_mode";
const UNLOCK_KEY = "plumes_dev_unlocked";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function readUnlocked(): boolean {
  try {
    return localStorage.getItem(UNLOCK_KEY) === "1" || localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/** Whether dev mode is on (false on the server and during hydration). */
export function useDevMode(): [boolean, (v: boolean) => void] {
  const enabled = useSyncExternalStore(subscribe, readEnabled, () => false);

  const set = useCallback((v: boolean) => {
    try {
      if (v) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch {
      // Storage blocked — the toggle can't persist.
    }
    listeners.forEach((cb) => cb());
  }, []);

  return [enabled, set];
}

function readEnabled(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Whether the dev-mode toggle has been revealed on this device. Unlocked by
 * tapping the app name on the profile page 7 times. Anyone who already has dev
 * mode switched on counts as unlocked. `null` on the server and during
 * hydration, so callers can avoid acting on a not-yet-known value.
 */
export function useDevUnlocked(): [boolean | null, () => void] {
  const unlocked = useSyncExternalStore<boolean | null>(subscribe, readUnlocked, () => null);

  const unlock = useCallback(() => {
    try {
      localStorage.setItem(UNLOCK_KEY, "1");
    } catch {
      // Storage blocked — can't persist the unlock.
    }
    listeners.forEach((cb) => cb());
  }, []);

  return [unlocked, unlock];
}
