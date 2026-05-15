"use client";

import { use, useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import Link from "next/link";

import { firebaseAuth } from "@/lib/firebase";
import {
  getPublicProfile,
  followUser,
  unfollowUser,
  isFollowing,
  type PublicProfile,
} from "@/lib/cloudSync";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { ChevronLeftIcon } from "@/components/Icons";

interface Props {
  params: Promise<{ uid: string }>;
}

export default function PublicProfilePage({ params }: Props) {
  const { uid: targetUid } = use(params);
  usePageCanvas("#5e9156");

  const [viewer, setViewer] = useState<User | null | undefined>(undefined);
  const [profile, setProfile] = useState<PublicProfile | null | undefined>(undefined);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);

  // Load viewer auth state.
  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), setViewer);
  }, []);

  // Load target profile.
  useEffect(() => {
    getPublicProfile(targetUid).then(setProfile);
  }, [targetUid]);

  // Check if already following.
  useEffect(() => {
    if (!viewer) return;
    isFollowing(viewer.uid, targetUid).then(setFollowing);
  }, [viewer, targetUid]);

  const isSelf = viewer?.uid === targetUid;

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
          <p className="text-white/60">This profile doesn&apos;t exist or hasn&apos;t been set up yet.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex-1 flex flex-col">
      <Backdrop />
      <div className="relative z-10 px-5 max-w-md mx-auto w-full text-white flex flex-col gap-4 pt-4">
        <BackButton />

        {/* Profile card */}
        <section className="rounded-2xl bg-white/10 backdrop-blur-2xl border border-white/30 shadow-xl shadow-black/10 p-5 space-y-4">
          <div className="flex items-center gap-4">
            {profile.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.photoURL}
                alt={profile.displayName ?? ""}
                className="w-16 h-16 rounded-full ring-2 ring-white/30 shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center text-2xl font-semibold shrink-0">
                {profile.displayName?.[0] ?? "?"}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-xl font-semibold truncate">{profile.displayName ?? "Birder"}</h1>
              <div className="flex gap-4 mt-1">
                <Stat value={profile.totalSpecies} label="species" />
                <Stat value={profile.totalSightings} label="sightings" />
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
                {busy ? "…" : following ? "Following ✓" : "Follow"}
              </button>
            ) : (
              <Link
                href="/profile"
                className="block w-full rounded-full bg-white text-gray-800 text-sm font-semibold py-2.5 text-center"
              >
                Sign in to follow
              </Link>
            )
          )}

          {isSelf && (
            <p className="text-xs text-white/40 text-center">This is your profile</p>
          )}
        </section>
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
  return (
    <Link
      href="/profile"
      className="inline-flex items-center gap-1 text-sm text-white/60 hover:text-white transition-colors py-1 -ml-1"
    >
      <ChevronLeftIcon className="w-4 h-4" />
      Back
    </Link>
  );
}

function Backdrop() {
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 z-0 flex justify-center pointer-events-none select-none">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/backgrounds/golden-pheasant.svg" alt="" className="w-full max-w-md h-auto block" />
    </div>
  );
}
