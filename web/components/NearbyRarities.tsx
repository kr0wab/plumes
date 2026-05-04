"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getFix } from "@/lib/geo";
import { fetchNearbyNotable, type EBirdObservation } from "@/lib/ebird";

function daysAgo(dateStr: string): string {
  const d = new Date(dateStr.replace(" ", "T"));
  const diff = Math.round((Date.now() - d.getTime()) / 86_400_000);
  if (diff === 0) return "today";
  if (diff === 1) return "yesterday";
  return `${diff}d ago`;
}

export function NearbyRarities() {
  const [obs, setObs] = useState<EBirdObservation[] | null>(null);

  useEffect(() => {
    getFix().then((fix) => {
      if (!fix) return;
      fetchNearbyNotable(fix.lat, fix.lon).then(setObs);
    });
  }, []);

  if (!obs || obs.length === 0) return null;

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-semibold text-foreground/60 px-1">
        Rare sightings near you
      </h2>
      <div className="flex gap-3 overflow-x-auto pb-1 -mx-5 px-5 snap-x snap-mandatory">
        {obs.map((o) => {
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
            className="snap-start shrink-0 w-44 rounded-2xl border border-border/60 bg-background/85 backdrop-blur-sm overflow-hidden"
          >
            {o.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={o.imageUrl}
                alt={o.comName}
                className="w-full h-28 object-cover"
              />
            ) : (
              <div className="w-full h-28 bg-foreground/5 flex items-center justify-center">
                <span className="text-3xl">🐦</span>
              </div>
            )}
            <div className="px-3 py-2 space-y-0.5">
              <p className="font-medium text-sm leading-tight truncate">{o.comName}</p>
              <p className="text-xs text-foreground/50 italic truncate">{o.sciName}</p>
              <p className="text-xs text-foreground/60 truncate pt-1">{o.locName}</p>
              <p className="text-xs text-foreground/40">
                {daysAgo(o.obsDt)}{o.howMany ? ` · ${o.howMany}×` : ""}
              </p>
            </div>
          </Link>
          );
        })}
      </div>
    </section>
  );
}
