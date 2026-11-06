"use client";

import { useTranslations } from "next-intl";
import { use, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { collection, doc, getDoc, getDocs, orderBy, query } from "firebase/firestore";
import Link from "next/link";

import { firebaseAuth, firebaseDB } from "@/lib/firebase";
import {
  getPublicProfile,
  followUser,
  unfollowUser,
  isFollowing,
  type PublicProfile,
} from "@/lib/cloudSync";
import { TIER_STYLES } from "@/lib/rarity";
import { useTierLabel } from "@/lib/i18nText";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { ChevronLeftIcon } from "@/components/Icons";
import { HexBadge } from "@/components/HexBadge";
import { BADGES } from "@/lib/badges";
import type { Species } from "@/lib/db";
import { glassCard } from "@/lib/ui";
import { clearPendingFollow, getPendingFollow, setPendingFollow } from "@/lib/pendingFollow";
import { useSpeciesName } from "@/lib/useSpeciesName";

interface Props {
  params: Promise<{ uid: string }>;
}

export default function PublicProfilePage({ params }: Props) {
  const { uid: targetUid } = use(params);
  usePageCanvas("#72A1C0");
  const t = useTranslations("User");
  const speciesName = useSpeciesName();
  const tierLabel = useTierLabel();

  const [viewer, setViewer] = useState<User | null | undefined>(undefined);
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);
  const [species, setSpecies] = useState<Species[] | null>(null);
  const [earnedBadgeIds, setEarnedBadgeIds] = useState<Set<string>>(new Set());
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);

  // Load viewer auth state.
  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), setViewer);
  }, []);

  // Load target profile + species + badges.
  useEffect(() => {
    getPublicProfile(targetUid).then(setProfile).catch(() => setProfile(null));

    getDocs(query(
      collection(firebaseDB(), "users", targetUid, "species"),
      orderBy("firstCaughtAt", "desc"),
    ))
      .then((snap) => setSpecies(snap.docs.map((d) => d.data() as Species)))
      .catch(() => setSpecies([]));

    getDoc(doc(firebaseDB(), "users", targetUid, "meta", "earnedBadges"))
      .then((snap) => {
        if (snap.exists()) {
          const ids: string[] = (snap.data() as { key: string; value: string[] }).value ?? [];
          setEarnedBadgeIds(new Set(ids));
        }
      })
      .catch(() => {});
  }, [targetUid]);

  // Check if already following — and finish a "Sign in to follow" that sent
  // the visitor through sign-in and back here.
  useEffect(() => {
    if (!viewer || !profile) return;
    let alive = true;
    isFollowing(viewer.uid, targetUid).then(async (already) => {
      if (!alive) return;
      setFollowing(already);
      if (getPendingFollow() !== targetUid) return;
      clearPendingFollow();
      if (already || viewer.uid === targetUid) return;
      await followUser(viewer.uid, { uid: targetUid, ...profile });
      if (alive) setFollowing(true);
    });
    return () => { alive = false; };
  }, [viewer, profile, targetUid]);

  const isSelf = viewer?.uid === targetUid;
  const visibleBadges = BADGES.filter((b) => !b.hidden && earnedBadgeIds.has(b.id));

  async function handleFollow() {
    if (!viewer || !profile) return;
    setBusy(true);
    try {
      if (following) {
        await unfollowUser(viewer.uid, targetUid);
        setFollowing(false);
      } else {
        await followUser(viewer.uid, { uid: targetUid, ...profile });
        setFollowing(true);
      }
    } finally {
      setBusy(false);
    }
  }

  // Still loading.
  if (profile === undefined || viewer === undefined) {
    return (
      <div className="relative flex-1 flex flex-col">
        <Backdrop />
        <div className="relative z-10 px-5 max-w-md mx-auto w-full pt-4">
          <div className="h-32 rounded-2xl bg-white/10 animate-pulse" />
        </div>
      </div>
    );
  }

  if (profile === null) {
    return (
      <div className="relative flex-1 flex flex-col">
        <Backdrop />
        <div className="relative z-10 px-5 max-w-md mx-auto w-full text-white pt-4 space-y-3">
          <BackButton />
          <p className="text-white/60">{t("notFound")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col">
      <Backdrop />
      <div className="relative z-10 px-5 max-w-md mx-auto w-full text-white flex flex-col gap-4 pt-4 pb-6">
        <BackButton />

        {/* Profile card */}
        <section className={`${glassCard} p-5 space-y-4`}>
          <div className="flex items-center gap-4">
            {profile.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.photoURL}
                alt={profile.displayName ?? ""}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full ring-2 ring-white/30 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center text-2xl font-semibold shrink-0">
                {profile.displayName?.[0] ?? "?"}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-semibold truncate">{profile.displayName ?? t("birder")}</h1>
              <div className="flex gap-4 mt-1">
                <Stat value={profile.totalSpecies} label={t("species", { count: profile.totalSpecies })} />
                <Stat value={profile.totalSightings} label={t("sightings", { count: profile.totalSightings })} />
              </div>
            </div>
          </div>

          {/* Follow / sign-in prompt */}
          {!isSelf && (
            viewer ? (
              <button
                type="button"
                onClick={handleFollow}
                disabled={busy}
                className={`w-full rounded-full text-sm font-semibold py-2.5 transition-colors disabled:opacity-50 ${
                  following
                    ? "bg-white/20 border border-white/30 text-white"
                    : "bg-leaf text-white"
                }`}
              >
                {busy ? "…" : following ? t("following") : t("follow")}
              </button>
            ) : (
              <Link
                href="/profile"
                onClick={() => setPendingFollow(targetUid)}
                className="block w-full rounded-full bg-white text-gray-800 text-sm font-semibold py-2.5 text-center"
              >
                {t("signInToFollow")}
              </Link>
            )
          )}

          {isSelf && (
            <p className="text-xs text-white/40 text-center">{t("isSelf")}</p>
          )}
        </section>

        {/* Badges */}
        {visibleBadges.length > 0 && (
          <section className={`${glassCard} p-4 space-y-4`}>
            <header className="flex items-baseline justify-between">
              <h2 className="font-semibold">{t("badges")}</h2>
              <span className="text-xs text-white/60">{visibleBadges.length}</span>
            </header>
            <ul className="grid grid-cols-3 gap-5">
              {visibleBadges.map((b) => (
                <HexBadge
                  key={b.id}
                  badge={b}
                  earned
                  idPrefix={`pub-${targetUid.slice(0, 6)}`}
                />
              ))}
            </ul>
          </section>
        )}

        {/* Collection grid */}
        {species === null ? (
          <div className="grid grid-cols-3 gap-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="rounded-2xl aspect-[3/4] bg-white/10 animate-pulse" />
            ))}
          </div>
        ) : species.length === 0 ? (
          <p className="text-sm text-white/50 text-center py-4">{t("noBirds")}</p>
        ) : (
          <>
            <h2 className="font-semibold text-white px-1">{t("collection", { count: species.length })}</h2>
            <div className="grid grid-cols-3 gap-3">
              {species.map((s) => {
                const tier = TIER_STYLES[s.rarityTier];
                return (
                  <div key={s.scientificName} className="block rounded-2xl overflow-hidden bg-neutral-950/45 backdrop-blur-sm border border-white/15 shadow-md">
                    <div className="aspect-square bg-white/5 relative">
                      {s.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.imageUrl} alt={speciesName(s.scientificName, s.commonName)} className="w-full h-full object-cover" />
                      ) : (
                        <div className="flex items-center justify-center h-full text-3xl">🐦</div>
                      )}
                      <span className={`absolute top-1.5 left-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full ring-1 ${tier.bg} ${tier.ring} ${tier.text}`}>
                        ★ {tierLabel(s.rarityTier)}
                      </span>
                    </div>
                    <div className="px-2 py-1.5">
                      <p className="text-[11px] font-medium leading-tight line-clamp-2 text-white">{speciesName(s.scientificName, s.commonName)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <span className="text-sm text-white/70">
      <span className="font-semibold text-white">{value}</span> {label}
    </span>
  );
}

function BackButton() {
  const t = useTranslations("User");
  return (
    <Link
      href="/profile"
      className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white transition-colors py-1 -ml-1"
    >
      <ChevronLeftIcon className="w-4 h-4" />
      {t("back")}
    </Link>
  );
}

function Backdrop() {
  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 flex justify-center pointer-events-none select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/backgrounds/profile-bg.svg"
        alt=""
        className="w-full max-w-md h-full object-cover object-top block"
      />
    </div>
  );
}
