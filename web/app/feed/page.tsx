"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { useFormatter, useTranslations } from "next-intl";

import { PinIcon } from "@/components/Icons";
import { getFix } from "@/lib/geo";
import { fetchNearbyNotable, type EBirdObservation } from "@/lib/ebird";
import { tierFromProbability, TIER_STYLES } from "@/lib/rarity";
import { useBadgeText, useTierLabel } from "@/lib/i18nText";
import { getCachedSpeciesList } from "@/lib/sightings";
import { FeedBackdrop } from "@/components/FeedBackdrop";
import { firebaseAuth } from "@/lib/firebase";
import { fetchFriendsActivity, type FriendEvent } from "@/lib/cloudSync";
import { glassCard } from "@/lib/ui";
import { badgeById } from "@/lib/badges";
import { HexBadge } from "@/components/HexBadge";
import type { Hotspot } from "@/app/api/ebird/hotspots/route";
import { useSpeciesName } from "@/lib/useSpeciesName";

const HotspotsMap = dynamic(
  () => import("@/components/HotspotsMap").then((m) => m.HotspotsMap),
  {
    ssr: false,
    loading: () => <div className="h-56 w-full rounded-2xl bg-white/15 animate-pulse" />,
  },
);

const EXOTIC_LABELS: Record<"N" | "P" | "X", { label: "exoticN" | "exoticP" | "exoticX"; className: string }> = {
  N: { label: "exoticN", className: "bg-violet-100/90 text-violet-700 ring-violet-300" },
  P: { label: "exoticP", className: "bg-amber-100/90 text-amber-700 ring-amber-300" },
  X: { label: "exoticX", className: "bg-rose-100/90 text-rose-700 ring-rose-300" },
};

type FeedT = ReturnType<typeof useTranslations<"Feed">>;

function daysAgo(dateStr: string, t: FeedT): string {
  const d = new Date(dateStr.replace(" ", "T"));
  const diff = Math.round((Date.now() - d.getTime()) / 86_400_000);
  if (diff === 0) return t("today");
  if (diff === 1) return t("yesterday");
  return t("daysAgo", { count: diff });
}

export default function FeedPage() {
  const t = useTranslations("Feed");
  const speciesName = useSpeciesName();
  const tierLabel = useTierLabel();
  const [obs, setObs] = useState<EBirdObservation[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [locationDenied, setLocationDenied] = useState(false);
  const [probMap, setProbMap] = useState<Map<string, number> | null>(null);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);


  useEffect(() => {
    getFix()
      .then(async (fix) => {
        if (!fix) {
          setLocationDenied(true);
          setLoading(false);
          return;
        }
        // All three requests run in parallel.
        const [observations, species, hotspotsRes] = await Promise.all([
          fetchNearbyNotable(fix.lat, fix.lon),
          getCachedSpeciesList(fix.lat, fix.lon).catch(() => []),
          fetch(`/api/ebird/hotspots?lat=${fix.lat}&lon=${fix.lon}`)
            .then((r) => r.ok ? r.json() : [])
            .catch(() => []),
        ]);
        setHotspots(hotspotsRes);
        setObs(observations);
        const map = new Map<string, number>();
        for (const s of species) map.set(s.scientificName, s.probability);
        setProbMap(map);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="relative flex-1 overflow-hidden">
      <h1 className="sr-only">{t("title")}</h1>
      <FeedBackdrop />

      <div className="relative z-10 max-w-md mx-auto w-full px-5 flex flex-col gap-4">
        <div aria-hidden className="h-[34vh] sm:h-64" />

        {hotspots.length > 0 && (
          <section className="flex flex-col gap-3">
            <header className={`flex items-center justify-between rounded-2xl px-4 py-3 ${glassCard}`}>
              <h2 className="text-base font-semibold tracking-tight text-white/90">{t("topHotspots")}</h2>
              <span className="text-xs text-white/50">{t("spotsCount", { count: hotspots.length })}</span>
            </header>
            <div className="rounded-2xl overflow-hidden border border-white/30 shadow-lg">
              <HotspotsMap hotspots={hotspots} />
            </div>
          </section>
        )}

        <section className="flex flex-col gap-3">
          <header className={`flex items-center justify-between rounded-2xl px-4 py-3 ${glassCard}`}>
            <h2 className="text-base font-semibold tracking-tight text-white/90">{t("rareNearby")}</h2>
          </header>

          {loading && (
            <p className="text-sm text-white/50">{t("looking")}</p>
          )}

          {locationDenied && (
            <div className={`${glassCard} p-5 text-center space-y-2`}>
              <p className="text-sm font-medium">{t("locationRequired")}</p>
              <p className="text-xs text-white/60">
                {t("locationRequiredBody")}
              </p>
            </div>
          )}

          {!loading && !locationDenied && obs?.length === 0 && (
            <div className={`${glassCard} p-5 text-center space-y-2`}>
              <p className="text-sm font-medium">{t("allQuiet")}</p>
              <p className="text-xs text-white/60">
                {t("allQuietBody")}
              </p>
            </div>
          )}

          {obs && obs.map((o) => {
            const params = new URLSearchParams({
              from: "nearby",
              locName: o.locName,
              obsDt: o.obsDt,
              lat: String(o.lat),
              lng: String(o.lng),
              ...(o.howMany ? { howMany: String(o.howMany) } : {}),
              ...(o.imageUrl ? { imageUrl: o.imageUrl } : {}),
              ...(o.exoticCategory ? { exoticCategory: o.exoticCategory } : {}),
            });
            // Tier from BirdNET regional probability. probMap === null while
            // loading. Once loaded: probMap.get() returns undefined when the
            // species is absent from the regional list → tierFromProbability
            // maps undefined to "legendary" (wild sighting not expected here).
            const tier = probMap
              ? tierFromProbability(probMap.get(o.sciName))
              : null;
            const tierStyles = tier ? TIER_STYLES[tier] : null;
            return (
              <Link
                key={o.subId}
                href={`/birds/${encodeURIComponent(o.sciName)}?${params}`}
                className={`flex flex-col ${glassCard} overflow-hidden`}
              >
                <div className="relative">
                  {o.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={o.imageUrl}
                      alt={speciesName(o.sciName, o.comName)}
                      className="w-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-40 bg-foreground/5 flex items-center justify-center text-5xl">
                      🐦
                    </div>
                  )}
                  {tier && tierStyles && (
                    <span
                      className={`absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${tierStyles.bg} ${tierStyles.ring} ${tierStyles.text}`}
                    >
                      ★ {tierLabel(tier)}
                    </span>
                  )}
                  {o.exoticCategory && EXOTIC_LABELS[o.exoticCategory] && (
                    <span
                      className={`absolute top-2 right-2 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${EXOTIC_LABELS[o.exoticCategory].className}`}
                    >
                      {o.exoticCategory} · {t(EXOTIC_LABELS[o.exoticCategory].label)}
                    </span>
                  )}
                </div>
                <div className="flex flex-col px-4 py-3 gap-0.5 min-w-0">
                  <p className="font-medium text-sm truncate text-white">{speciesName(o.sciName, o.comName)}</p>
                  <p className="text-xs text-white/50 italic truncate">{o.sciName}</p>
                  <p className="text-xs text-white/60 flex items-center gap-1 mt-1"><PinIcon className="w-3 h-3 shrink-0" /><span className="truncate">{o.locName}</span></p>
                  <p className="text-xs text-white/40">
                    {daysAgo(o.obsDt, t)}{o.howMany ? ` · ${o.howMany}×` : ""}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>

        <FriendsActivitySection />
      </div>
    </div>
  );
}

function FriendsActivitySection() {
  const t = useTranslations("Feed");
  const [events, setEvents] = useState<FriendEvent[] | null>(null);
  const [hasFriends, setHasFriends] = useState<boolean | null>(null);

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), (u) => {
      if (!u) { setEvents(null); setHasFriends(false); return; }
      fetchFriendsActivity(u.uid, 10)
        .then((evs) => {
          setEvents(evs);
          setHasFriends(evs.length > 0);
        })
        .catch(() => { setEvents([]); setHasFriends(false); });
    });
  }, []);

  // Hide entirely when signed out, before load, or no friend activity at all.
  if (hasFriends === null) return null;
  if (!events || events.length === 0) return null;

  return (
    <section className="flex flex-col gap-3 pb-4">
      <header className={`flex items-center justify-between rounded-2xl px-4 py-3 ${glassCard}`}>
        <h2 className="text-base font-semibold tracking-tight text-white/90">{t("fromFriends")}</h2>
        <span className="text-xs text-white/50">{events.length}</span>
      </header>

      {events.map((ev, i) =>
        ev.kind === "species" ? (
          <FriendSpeciesCard key={`${ev.friend.uid}-${ev.at}-${i}`} ev={ev} />
        ) : (
          <FriendBadgeCard key={`${ev.friend.uid}-${ev.at}-${i}`} ev={ev} />
        ),
      )}
    </section>
  );
}

function FriendSpeciesCard({ ev }: { ev: Extract<FriendEvent, { kind: "species" }> }) {
  const tierLabel = useTierLabel();
  const speciesName = useSpeciesName();
  const relativeTime = useRelativeTime();
  const tier = TIER_STYLES[ev.species.rarityTier];
  return (
    <Link
      href={`/birds/${encodeURIComponent(ev.species.scientificName)}?from=friend`}
      className={`flex flex-col ${glassCard} overflow-hidden`}
    >
      <div className="relative">
        {ev.species.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ev.species.imageUrl} alt={speciesName(ev.species.scientificName, ev.species.commonName)} className="w-full object-cover" />
        ) : (
          <div className="w-full h-40 bg-foreground/5 flex items-center justify-center text-5xl">🐦</div>
        )}
        <span
          className={`absolute top-2 left-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${tier.bg} ${tier.ring} ${tier.text}`}
        >
          ★ {tierLabel(ev.species.rarityTier)}
        </span>
      </div>
      <div className="flex flex-col px-4 py-3 gap-0.5 min-w-0">
        <p className="font-medium text-sm truncate text-white">{speciesName(ev.species.scientificName, ev.species.commonName)}</p>
        <p className="text-xs text-white/50 italic truncate">{ev.species.scientificName}</p>
        <FriendByline friend={ev.friend} action="friendCaught" />
        <p className="text-xs text-white/40">{relativeTime(ev.at)}</p>
      </div>
    </Link>
  );
}

function FriendBadgeCard({ ev }: { ev: Extract<FriendEvent, { kind: "badge" }> }) {
  const badgeText = useBadgeText();
  const relativeTime = useRelativeTime();
  const badge = badgeById(ev.badgeId);
  if (!badge) return null;
  const text = badgeText(badge);
  return (
    <Link
      href={`/users/${ev.friend.uid}`}
      className={`flex flex-col ${glassCard} overflow-hidden`}
    >
      <div className="py-6">
        <ul className="flex justify-center">
          <HexBadge
            badge={badge}
            earned
            R={60}
            idPrefix={`feed-${ev.friend.uid.slice(0, 6)}`}
            showTitle={false}
          />
        </ul>
      </div>
      <div className="flex flex-col px-4 py-3 gap-0.5 min-w-0">
        <p className="font-medium text-sm truncate text-white">{text.title}</p>
        {text.description && (
          <p className="text-xs text-white/50 italic truncate">{text.description}</p>
        )}
        <FriendByline friend={ev.friend} action="friendUnlocked" />
        <p className="text-xs text-white/40">{relativeTime(ev.at)}</p>
      </div>
    </Link>
  );
}

function FriendByline({ friend, action }: { friend: FriendEvent["friend"]; action: "friendCaught" | "friendUnlocked" }) {
  const t = useTranslations("Feed");
  return (
    <p className="text-xs text-white/60 flex items-center gap-1.5 min-w-0 mt-1">
      {friend.photoURL ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={friend.photoURL} alt="" referrerPolicy="no-referrer" className="w-3.5 h-3.5 rounded-full shrink-0" />
      ) : (
        <span className="w-3.5 h-3.5 rounded-full bg-foreground/20 shrink-0" />
      )}
      <span className="truncate">
        {t.rich(action, {
          name: friend.displayName ?? t("birderFallback"),
          b: (chunks) => <span className="font-medium text-white/80">{chunks}</span>,
        })}
      </span>
    </p>
  );
}

function useRelativeTime(): (iso: string) => string {
  const t = useTranslations("Feed");
  const format = useFormatter();
  return (iso) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const minutes = Math.round(diffMs / 60_000);
    if (minutes < 1) return t("justNow");
    if (minutes < 60) return t("minutesAgo", { count: minutes });
    const hours = Math.round(minutes / 60);
    if (hours < 24) return t("hoursAgo", { count: hours });
    const days = Math.round(hours / 24);
    if (days < 7) return t("daysAgoShort", { count: days });
    return format.dateTime(new Date(iso), { year: "numeric", month: "numeric", day: "numeric" });
  };
}
