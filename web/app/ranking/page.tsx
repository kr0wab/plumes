"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import Link from "next/link";

import { firebaseAuth } from "@/lib/firebase";
import { fetchWeeklyRareLeaderboard, type LeaderboardEntry } from "@/lib/cloudSync";
import { ChevronLeftIcon } from "@/components/Icons";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { glassCard } from "@/lib/ui";

export default function RankingPage() {
  usePageCanvas("#72A1C0");

  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [entries, setEntries] = useState<LeaderboardEntry[] | null>(null);

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), setUser);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchWeeklyRareLeaderboard(user.uid)
      .then((rows) => { if (!cancelled) setEntries(rows); })
      .catch(() => { if (!cancelled) setEntries([]); });
    return () => { cancelled = true; };
  }, [user]);

  // English ordinal — 1st, 2nd, 3rd, 4th, … 21st, 22nd, …
  const ordinal = (n: number) => {
    const s = ["th", "st", "nd", "rd"];
    const v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  return (
    <div className="relative flex-1 flex flex-col">
      <Backdrop />
      <div className="relative z-10 px-5 max-w-md mx-auto w-full text-white flex flex-col gap-4 pt-4 pb-6">
        <Link
          href="/profile"
          className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white transition-colors py-1 -ml-1 self-start"
        >
          <ChevronLeftIcon className="w-4 h-4" />
          Back
        </Link>

        <section className={`${glassCard} p-4 space-y-3`}>
          <header className="flex items-baseline justify-between gap-2">
            <h1 className="font-semibold text-lg">Weekly ranking</h1>
            <span className="text-xs text-white/50">Resets Monday</span>
          </header>
          <p className="text-[11px] text-white/40 -mt-1">
            1 · 2 · 3 · 5 · 10 pts per sighting — ×2 for first-ever catches
          </p>

          {user === undefined || entries === null ? (
            <p className="text-sm text-white/50 py-4 text-center">Loading…</p>
          ) : user === null ? (
            <p className="text-sm text-white/60 py-4 text-center">
              Sign in on your profile to see the leaderboard.
            </p>
          ) : entries.length === 0 ? (
            <p className="text-sm text-white/60 py-4 text-center">
              Follow some birders to start a ranking.
            </p>
          ) : (
            <ol className="space-y-2">
              {entries.map((e, i) => (
                <li
                  key={e.uid}
                  className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${e.isSelf ? "bg-white/10 ring-1 ring-white/20" : ""}`}
                >
                  <span className="w-9 text-center text-sm font-semibold text-white/70 shrink-0 tabular-nums">
                    {ordinal(i + 1)}
                  </span>
                  {e.photoURL ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.photoURL} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full shrink-0 ring-1 ring-white/30" />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-semibold shrink-0">
                      {e.displayName?.[0] ?? "?"}
                    </div>
                  )}
                  {e.isSelf ? (
                    <span className="flex-1 min-w-0 truncate text-sm">
                      <span className="font-medium">You</span>
                    </span>
                  ) : (
                    <a
                      href={`/users/${e.uid}`}
                      className="flex-1 min-w-0 truncate text-sm hover:underline"
                    >
                      {e.displayName ?? "Birder"}
                    </a>
                  )}
                  <span className="shrink-0 text-sm tabular-nums">
                    <span className="font-semibold">{e.score}</span>
                    <span className="text-white/50 text-xs ml-1">pts</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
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
