"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useDevUnlocked } from "@/lib/devMode";
import { CelebrationModal, type CaughtBird, type CelebrationData } from "@/components/CelebrationModal";
import { BadgeDetailModal } from "@/components/BadgeDetailModal";
import { SECRET_BADGES } from "@/lib/nonBirds";
import { BADGES, type BadgeDef } from "@/lib/badges";
import { HexBadge } from "@/components/HexBadge";
import { glassCard } from "@/lib/ui";
import type { RarityTier } from "@/lib/db";

// Fetch imageUrl via the app's own /api/species proxy (has proper Wikipedia headers)
async function fetchImage(scientific: string, common: string): Promise<string | undefined> {
  try {
    const res = await fetch(
      `/api/species?scientific=${encodeURIComponent(scientific)}&common=${encodeURIComponent(common)}`
    );
    if (!res.ok) return undefined;
    const data = await res.json() as { imageUrl?: string | null };
    return data.imageUrl ?? undefined;
  } catch {
    return undefined;
  }
}

const BASE_BIRDS: Array<{ scientificName: string; commonName: string; rarityTier: RarityTier; isNewSpecies: boolean; confidence: number }> = [
  { scientificName: "Sturnus unicolor", commonName: "Spotless Starling", rarityTier: "uncommon", isNewSpecies: true, confidence: 0.91 },
  { scientificName: "Myiopsitta monachus", commonName: "Monk Parakeet", rarityTier: "epic", isNewSpecies: true, confidence: 0.74 },
];

const BASE_EXOTIC_BIRDS: Array<{ scientificName: string; commonName: string; rarityTier: RarityTier; isNewSpecies: boolean; confidence: number }> = [
  { scientificName: "Alopochen aegyptiaca", commonName: "Egyptian Goose", rarityTier: "rare", isNewSpecies: true, confidence: 0.83 },
];

type NonBirdLabel =
  | "dog" | "humanVocal" | "humanNonVocal" | "humanWhistle" | "engine"
  | "fireworks" | "gun" | "powerTools" | "siren";

const BASE_NON_BIRDS: Array<{ scientificName: string; commonName: string; badgeIdx: number; label: NonBirdLabel }> = [
  { scientificName: "Dog", commonName: "Dog", badgeIdx: 0, label: "dog" },
  { scientificName: "Human vocal", commonName: "Human vocal", badgeIdx: 1, label: "humanVocal" },
  { scientificName: "Human non-vocal", commonName: "Human non-vocal", badgeIdx: 2, label: "humanNonVocal" },
  { scientificName: "Human whistle", commonName: "Human whistle", badgeIdx: 3, label: "humanWhistle" },
  { scientificName: "Engine", commonName: "Engine", badgeIdx: 4, label: "engine" },
  { scientificName: "Fireworks", commonName: "Fireworks", badgeIdx: 5, label: "fireworks" },
  { scientificName: "Gun", commonName: "Gun", badgeIdx: 6, label: "gun" },
  { scientificName: "Power tools", commonName: "Power tools", badgeIdx: 7, label: "powerTools" },
  { scientificName: "Siren", commonName: "Siren", badgeIdx: 8, label: "siren" },
];

export default function PreviewPage() {
  const t = useTranslations("Preview");
  const router = useRouter();
  const [devUnlocked] = useDevUnlocked();
  // Internal test page: send regular users back home.
  useEffect(() => {
    if (devUnlocked === false) router.replace("/");
  }, [devUnlocked, router]);
  const [active, setActive] = useState<CelebrationData | null>(null);
  const [birds, setBirds] = useState<CaughtBird[]>([]);
  const [exoticBirds, setExoticBirds] = useState<CaughtBird[]>([]);
  const [nonBirds, setNonBirds] = useState<CaughtBird[]>([]);
  const [selectedBadge, setSelectedBadge] = useState<BadgeDef | null>(null);

  useEffect(() => {
    Promise.all(
      BASE_BIRDS.map(async (b) => ({
        ...b,
        imageUrl: await fetchImage(b.scientificName, b.commonName),
        isNonBird: false as const,
      }))
    ).then(setBirds);

    Promise.all(
      BASE_EXOTIC_BIRDS.map(async (b) => ({
        ...b,
        imageUrl: await fetchImage(b.scientificName, b.commonName),
        isNonBird: false as const,
      }))
    ).then(setExoticBirds);

    Promise.all(
      BASE_NON_BIRDS.map(async (b) => ({
        scientificName: b.scientificName,
        commonName: b.commonName,
        rarityTier: "unknown" as RarityTier,
        isNewSpecies: false as const,
        isNonBird: true as const,
        imageUrl: await fetchImage(b.scientificName, b.commonName),
      }))
    ).then(setNonBirds);
  }, []);

  // `ready` gates scenarios whose bird images are still loading.
  const scenarios: Array<{ label: string; data: CelebrationData; ready: boolean }> = [
    {
      label: t("twoNewBirds"),
      data: { caught: birds, newBadges: [] },
      ready: birds.length > 0,
    },
    {
      label: t("exotic"),
      data: { caught: exoticBirds, newBadges: [] },
      ready: exoticBirds.length > 0,
    },
    ...BASE_NON_BIRDS.map((b, i) => ({
      label: t(b.label),
      data: {
        caught: nonBirds[i] ? [nonBirds[i]] : [],
        newBadges: [SECRET_BADGES[b.badgeIdx]],
      },
      ready: !!nonBirds[i],
    })),
    {
      label: t("badgeUnlock"),
      data: {
        caught: birds.slice(0, 1),
        newBadges: [BADGES[0], BADGES[1]],
      },
      ready: birds.length > 0,
    },
    {
      // Mirrors the alpha-tester unlock on the home page: badges, no birds.
      label: t("badgeOnly"),
      data: {
        caught: [],
        newBadges: SECRET_BADGES.filter((b) => b.id === "acanthis_cabaret"),
      },
      ready: true,
    },
  ];

  return (
    <>
      {/* Profile-style backdrop */}
      <div
        aria-hidden
        className="fixed inset-0 z-0 flex justify-center pointer-events-none select-none"
        style={{ backgroundColor: "#72A1C0" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/backgrounds/profile-bg.svg"
          alt=""
          className="w-full max-w-md h-full object-cover object-top block"
        />
      </div>

      <div className="relative z-10 px-5 max-w-md mx-auto w-full flex flex-col gap-4 py-6 text-white">
      <h1 className="text-xl font-bold">{t("title")}</h1>

      <section className={`${glassCard} p-4 space-y-3`}>
        <h2 className="font-semibold text-sm uppercase tracking-wide">{t("celebration")}</h2>
        <div className="flex flex-wrap gap-2">
          {scenarios.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setActive(s.data)}
              disabled={!s.ready}
              className="rounded-full bg-leaf text-white text-sm font-medium py-2 px-4 disabled:opacity-40"
            >
              {s.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-white/50">{t("imagesHint")}</p>
      </section>

      <section className={`${glassCard} p-4 space-y-4`}>
        <h2 className="font-semibold text-sm uppercase tracking-wide">{t("secretBadges")}</h2>
        <ul className="grid grid-cols-3 gap-5">
          {SECRET_BADGES.map((b) => (
            <HexBadge key={b.id} badge={b} earned idPrefix="prev-secret" onClick={() => setSelectedBadge(b)} />
          ))}
        </ul>
      </section>

      <section className={`${glassCard} p-4 space-y-4`}>
        <h2 className="font-semibold text-sm uppercase tracking-wide">{t("regularBadges")}</h2>
        <ul className="grid grid-cols-3 gap-5">
          {BADGES.filter((b) => !b.hidden).map((b) => (
            <HexBadge key={b.id} badge={b} earned idPrefix="prev-badge" onClick={() => setSelectedBadge(b)} />
          ))}
        </ul>
      </section>

      <section className={`${glassCard} p-4 space-y-4`}>
        <h2 className="font-semibold text-sm uppercase tracking-wide">{t("hiddenBadges")}</h2>
        <ul className="grid grid-cols-3 gap-5">
          {BADGES.filter((b) => b.hidden).map((b) => (
            <HexBadge key={b.id} badge={b} earned idPrefix="prev-hidden" onClick={() => setSelectedBadge(b)} />
          ))}
        </ul>
      </section>

      <CelebrationModal data={active} onClose={() => setActive(null)} />
      {selectedBadge && (
        <BadgeDetailModal badge={selectedBadge} earned onClose={() => setSelectedBadge(null)} />
      )}
    </div>
    </>
  );
}
