"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { PinIcon } from "@/components/Icons";
import { getFix } from "@/lib/geo";
import { fetchNearbyNotable, type EBirdObservation } from "@/lib/ebird";

function daysAgo(dateStr: string): string {
  const d = new Date(dateStr.replace(" ", "T"));
  const diff = Math.round((Date.now() - d.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return `${diff} days ago`;
}

export default function FeedPage() {
  const [obs, setObs] = useState<EBirdObservation[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [locationDenied, setLocationDenied] = useState(false);

  useEffect(() => {
    getFix()
      .then((fix) => {
        if (!fix) {
          setLocationDenied(true);
          setLoading(false);
          return;
        }
        return fetchNearbyNotable(fix.lat, fix.lon).then((data) => {
          setObs(data);
          setLoading(false);
        });
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        aria-hidden
        className="fixed inset-0 z-0 flex justify-center pointer-events-none select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/feed.png" alt="" className="w-full max-w-md h-full object-cover block" />
      </div>

      <div className="relative z-10 max-w-md mx-auto w-full px-5 flex flex-col gap-4">
        <section className="flex flex-col gap-3">
          <header className="flex items-center justify-between rounded-2xl px-4 py-3 bg-white/20 backdrop-blur-xl border border-white/40 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5),0_4px_24px_rgba(0,0,0,0.08)]">
            <h1 className="text-base font-semibold tracking-tight text-foreground/90">Rare sightings near you</h1>
          </header>

          {loading && (
            <p className="text-sm text-foreground/50">Looking for nearby sightings…</p>
          )}

          {locationDenied && (
            <div className="rounded-2xl border border-border/60 bg-surface/80 p-5 text-center space-y-2">
              <p className="text-sm font-medium">Location required</p>
              <p className="text-xs text-foreground/60">
                Enable location access to see rare sightings near you.
              </p>
            </div>
          )}

          {!loading && !locationDenied && obs?.length === 0 && (
            <div className="rounded-2xl border border-border/60 bg-surface/80 p-5 text-center space-y-2">
              <p className="text-sm font-medium">All quiet nearby</p>
              <p className="text-xs text-foreground/60">
                No notable sightings reported within 25 km in the last 7 days.
              </p>
            </div>
          )}

          {obs && obs.map((o) => {
            const params = new URLSearchParams({
              from: "nearby",
              locName: o.locName,
              obsDt: o.obsDt,
              ...(o.howMany ? { howMany: String(o.howMany) } : {}),
              ...(o.imageUrl ? { imageUrl: o.imageUrl } : {}),
            });
            return (
              <Link
                key={o.subId}
                href={`/birds/${encodeURIComponent(o.sciName)}?${params}`}
                className="flex flex-col rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm overflow-hidden"
              >
                {o.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={o.imageUrl}
                    alt={o.comName}
                    className="w-full object-cover"
                  />
                ) : (
                  <div className="w-full h-40 bg-foreground/5 flex items-center justify-center text-5xl">
                    🐦
                  </div>
                )}
                <div className="flex flex-col px-4 py-3 gap-0.5 min-w-0">
                  <p className="font-medium text-sm truncate">{o.comName}</p>
                  <p className="text-xs text-foreground/50 italic truncate">{o.sciName}</p>
                  <p className="text-xs text-foreground/60 flex items-center gap-1 mt-1"><PinIcon className="w-3 h-3 shrink-0" /><span className="truncate">{o.locName}</span></p>
                  <p className="text-xs text-foreground/40">
                    {daysAgo(o.obsDt)}{o.howMany ? ` · ${o.howMany}×` : ""}
                  </p>
                </div>
              </Link>
            );
          })}
        </section>
      </div>
    </div>
  );
}
