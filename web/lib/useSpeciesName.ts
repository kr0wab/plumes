"use client";

/**
 * Localized bird common names for client components.
 *
 *   const speciesName = useSpeciesName();
 *   speciesName(sp.scientificName, sp.commonName) // "Mirlo común" in Spanish
 *
 * Returns the English fallback (the name stored with the sighting) until the
 * localized name is known. Lookups are batched into one /api/species-names
 * request and cached per locale in memory and localStorage. Cached names are
 * applied only after hydration so the first client render matches the server.
 */
import { useLocale } from "next-intl";
import { useCallback, useSyncExternalStore } from "react";

import type { Locale } from "@/i18n/config";

const STORAGE_PREFIX = "plumes-species-names:";
const BATCH_DELAY_MS = 30;

/** locale → scientific name → common name (null = looked up, no translation). */
const names = new Map<Locale, Map<string, string | null>>();
const queued = new Map<Locale, Set<string>>();
const listeners = new Set<() => void>();
let version = 0;
let hydrated = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function notify() {
  version++;
  for (const l of listeners) l();
}

function namesFor(locale: Locale): Map<string, string | null> {
  let m = names.get(locale);
  if (!m) {
    m = new Map();
    names.set(locale, m);
  }
  return m;
}

function loadStored(locale: Locale) {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + locale);
    if (!raw) return;
    const m = namesFor(locale);
    for (const [sci, name] of Object.entries(JSON.parse(raw) as Record<string, string>)) {
      if (!m.has(sci)) m.set(sci, name);
    }
  } catch {
    // storage unavailable or corrupt — names are fetched again
  }
}

function persist(locale: Locale) {
  try {
    const found = Object.fromEntries(
      [...namesFor(locale)].filter((e): e is [string, string] => e[1] !== null),
    );
    localStorage.setItem(STORAGE_PREFIX + locale, JSON.stringify(found));
  } catch {
    // storage full or blocked — in-memory cache still works
  }
}

async function flush() {
  flushTimer = null;
  const batches = [...queued].map(([locale, set]) => [locale, [...set]] as const);
  queued.clear();
  await Promise.all(
    batches.map(async ([locale, sciNames]) => {
      const m = namesFor(locale);
      try {
        const qs = new URLSearchParams({ locale, sci: sciNames.join(",") });
        const res = await fetch(`/api/species-names?${qs}`);
        const found = res.ok ? ((await res.json()).names as Record<string, string>) : {};
        for (const sci of sciNames) m.set(sci, found[sci] ?? null);
        persist(locale);
      } catch {
        // Offline: keep the English fallback for this session (entries stay
        // null, so re-renders don't refetch in a loop). Not persisted.
      }
    }),
  );
  notify();
}

function request(locale: Locale, sci: string) {
  let set = queued.get(locale);
  if (!set) {
    set = new Set();
    queued.set(locale, set);
  }
  set.add(sci);
  flushTimer ??= setTimeout(flush, BATCH_DELAY_MS);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!hydrated) {
    hydrated = true;
    // Load cached names now that we're past hydration, then re-render.
    queueMicrotask(() => {
      for (const locale of ["es", "fr"] as Locale[]) loadStored(locale);
      notify();
    });
  }
  return () => listeners.delete(listener);
}

const getSnapshot = () => version;
const getServerSnapshot = () => 0;

export function useSpeciesName(): (scientificName: string, fallback: string) => string {
  const locale = useLocale();
  const v = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  return useCallback(
    (scientificName: string, fallback: string) => {
      if (locale === "en" || !hydrated) return fallback;
      const m = namesFor(locale);
      if (!m.has(scientificName)) {
        m.set(scientificName, null); // mark as pending so it's requested once
        request(locale, scientificName);
        return fallback;
      }
      return m.get(scientificName) ?? fallback;
    },
    // `v` re-creates the function when new names arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, v],
  );
}
