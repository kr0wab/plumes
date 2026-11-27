"use client";

import { useTranslations } from "next-intl";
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
import { ChevronLeftIcon, ShareIcon } from "@/components/Icons";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { glassCard } from "@/lib/ui";

export default function FriendsPage() {
  usePageCanvas("#127592");
  const t = useTranslations("Friends");

  const [user, setUser] = useState<User | null | undefined>(undefined);
  // Friends list tagged with the account it was loaded for, so signing out or
  // switching accounts never shows the previous list.
  const [loaded, setLoaded] = useState<{ uid: string; list: FollowEntry[] } | null>(null);
  const friends = user && loaded?.uid === user.uid ? loaded.list : null;

  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), setUser);
  }, []);

  useEffect(() => {
    if (!user) return;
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
        setLoaded({ uid: user.uid, list: fresh });
      } catch {
        setLoaded({ uid: user.uid, list: [] });
      }
    })();
  }, [user]);

  // Share sheet where available; otherwise copy the link and say so.
  const tProfile = useTranslations("Profile");
  const [copied, setCopied] = useState(false);
  function shareProfile(uid: string) {
    const url = `${window.location.origin}/users/${uid}`;
    if (navigator.share) {
      navigator.share({ title: tProfile("share.title"), text: tProfile("share.text"), url }).catch(() => {});
      return;
    }
    navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => {});
  }

  async function handleUnfollow(targetUid: string) {
    if (!user) return;
    await unfollowUser(user.uid, targetUid);
    setLoaded((prev) => (prev ? { ...prev, list: prev.list.filter((f) => f.uid !== targetUid) } : prev));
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
          {t("back")}
        </Link>

        <section className={`${glassCard} p-4 space-y-3`}>
          <header className="flex items-baseline justify-between gap-2">
            <h1 className="font-semibold text-lg">{t("title")}</h1>
            {friends && <span className="text-xs text-white/50">{friends.length}</span>}
          </header>

          {user === undefined || friends === null ? (
            <p className="text-sm text-white/50 py-4 text-center">{t("loading")}</p>
          ) : user === null ? (
            <p className="text-sm text-white/60 py-4 text-center">
              {t("signedOut")}
            </p>
          ) : friends.length === 0 ? (
            <p className="text-sm text-white/60 py-4 text-center">
              {t("empty")}
            </p>
          ) : (
            <ul className="space-y-4">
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
                      <p className="text-sm font-medium text-white truncate">{f.displayName ?? t("birder")}</p>
                      <p className="text-xs text-white/50">
                        {t("stats", { species: f.totalSpecies, sightings: f.totalSightings })}
                      </p>
                    </div>
                  </a>
                  <button
                    type="button"
                    onClick={() => handleUnfollow(f.uid)}
                    className="shrink-0 text-xs text-white/40 hover:text-red-300 transition-colors"
                  >
                    {t("unfollow")}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {user && (
          <section className={`${glassCard} p-4 space-y-3`}>
            <h2 className="font-semibold">{t("howTitle")}</h2>
            <p className="text-sm text-white/70 leading-relaxed">
              {t.rich("howBody", { b: (chunks) => <span className="font-semibold text-white">{chunks}</span> })}
            </p>
            <p className="text-sm text-white/70 leading-relaxed">{t("howBody2")}</p>
            <button
              type="button"
              onClick={() => shareProfile(user.uid)}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-leaf text-white font-semibold py-3 active:scale-95 transition-transform"
            >
              <ShareIcon className="w-4 h-4" />
              {t("shareCta")}
            </button>
            {copied && (
              <p role="status" className="text-xs text-white/60 text-center">{t("linkCopied")}</p>
            )}
          </section>
        )}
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
        src="/backgrounds/friends.svg"
        alt=""
        className="w-full max-w-md h-full object-cover object-top block"
      />
    </div>
  );
}
