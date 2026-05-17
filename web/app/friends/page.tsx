"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import Link from "next/link";

import { firebaseAuth } from "@/lib/firebase";
import {
  getFollowing,
  getPublicProfile,
  unfollowUser,
  type FollowEntry,
} from "@/lib/cloudSync";
import { ChevronLeftIcon } from "@/components/Icons";
import { usePageCanvas } from "@/lib/usePageCanvas";

export default function FriendsPage() {
  usePageCanvas("#72A1C0");

  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [friends, setFriends] = useState<FollowEntry[] | null>(null);

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), setUser);
  }, []);

  useEffect(() => {
    if (!user) { setFriends(null); return; }
    (async () => {
      try {
        const list = await getFollowing(user.uid);
        const fresh = await Promise.all(
          list.map(async (f) => {
            const p = await getPublicProfile(f.uid);
            return p
              ? { ...f, displayName: p.displayName, photoURL: p.photoURL, totalSpecies: p.totalSpecies, totalSightings: p.totalSightings }
              : f;
          }),
        );
        setFriends(fresh);
      } catch {
        setFriends([]);
      }
    })();
  }, [user]);

  async function handleUnfollow(targetUid: string) {
    if (!user) return;
    await unfollowUser(user.uid, targetUid);
    setFriends((prev) => prev?.filter((f) => f.uid !== targetUid) ?? null);
  }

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

        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-4 space-y-3">
          <header className="flex items-baseline justify-between gap-2">
            <h1 className="font-semibold text-lg">Friends</h1>
            {friends && <span className="text-xs text-white/50">{friends.length}</span>}
          </header>

          {user === undefined || friends === null ? (
            <p className="text-sm text-white/50 py-4 text-center">Loading…</p>
          ) : user === null ? (
            <p className="text-sm text-white/60 py-4 text-center">
              Sign in on your profile to see your friends.
            </p>
          ) : friends.length === 0 ? (
            <p className="text-sm text-white/60 py-4 text-center">
              No friends yet. Share your profile link to invite some.
            </p>
          ) : (
            <ul className="space-y-2">
              {friends.map((f) => (
                <li key={f.uid} className="flex items-center gap-3">
                  <a href={`/users/${f.uid}`} className="flex items-center gap-3 flex-1 min-w-0">
                    {f.photoURL ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={f.photoURL} alt={f.displayName ?? ""} referrerPolicy="no-referrer" className="w-10 h-10 rounded-full ring-1 ring-white/30 shrink-0" />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-sm font-semibold text-white shrink-0">
                        {f.displayName?.[0] ?? "?"}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{f.displayName ?? "Birder"}</p>
                      <p className="text-xs text-white/50">
                        {f.totalSpecies} species · {f.totalSightings} sightings
                      </p>
                    </div>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleUnfollow(f.uid)}
                    className="shrink-0 text-xs text-white/40 hover:text-red-300 transition-colors"
                  >
                    Unfollow
                  </button>
                </li>
              ))}
            </ul>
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
