"use client";

import { usePageCanvas } from "@/lib/usePageCanvas";

/** Full-screen feed.png background. Sets --page-canvas and theme-color to match. */
export function FeedBackdrop() {
  usePageCanvas("#BDD7EB");
  return (
    <div
      aria-hidden
      className="fixed inset-0 z-0 flex justify-center pointer-events-none select-none"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/backgrounds/feed.png"
        alt=""
        className="w-full max-w-md h-full object-cover block"
      />
    </div>
  );
}
