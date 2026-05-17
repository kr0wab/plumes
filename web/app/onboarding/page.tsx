"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const STORAGE_KEY = "plumes_onboarded";

const SCREENS = [
  {
    index: 0,
    bg: "/backgrounds/record-bg-10.svg",
    headline: "Every sound\nis a clue",
    body: "The air around you is alive with movement you have never noticed. Birds are constant travelers — passing through, nesting, vanishing. This is where you start paying attention.",
    cta: "Step outside",
  },
  {
    index: 1,
    bg: "/backgrounds/record-bg-7.svg",
    headline: "Raise your\ndevice. Listen.",
    body: "Plumes reads the soundscape around you and names what it finds. Each encounter is dated, placed on the map, and added to your field log — a record of where you were and what was there.",
    cta: "Continue",
  },
  {
    index: 2,
    bg: "/backgrounds/record-bg-8.svg",
    headline: "Build your atlas,\none song at a time",
    body: "Rare finds earn marks of distinction. Each week, your survey is measured against fellow travelers — a quiet contest of patience, distance, and luck.",
    cta: "Enter the field",
  },
] as const;

export default function OnboardingPage() {
  const router = useRouter();
  const [current, setCurrent] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const touchStartX = useRef<number | null>(null);

  // Only show on localhost — redirect away immediately in production
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.hostname !== "localhost") {
      router.replace("/");
    }
  }, [router]);

  function advance() {
    if (current < SCREENS.length - 1) {
      setDirection("forward");
      setExiting(true);
      setTimeout(() => {
        setCurrent((c) => c + 1);
        setExiting(false);
      }, 220);
    } else {
      finish();
    }
  }

  function back() {
    if (current > 0) {
      setDirection("back");
      setExiting(true);
      setTimeout(() => {
        setCurrent((c) => c - 1);
        setExiting(false);
      }, 220);
    }
  }

  function finish() {
    localStorage.setItem(STORAGE_KEY, "1");
    router.replace("/");
  }

  function handleTouchStart(e: React.TouchEvent) {
    touchStartX.current = e.touches[0].clientX;
  }

  function handleTouchEnd(e: React.TouchEvent) {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (delta < -50) advance();
    else if (delta > 50) back();
  }

  const screen = SCREENS[current];

  const contentTransform = exiting
    ? direction === "forward"
      ? "translateX(-32px)"
      : "translateX(32px)"
    : "translateX(0)";

  return (
    <div
      className="fixed inset-0 overflow-hidden select-none"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Backgrounds — stacked, crossfade via opacity */}
      {SCREENS.map((s) => (
        <div
          key={s.bg}
          aria-hidden
          className="absolute inset-0"
          style={{
            backgroundImage: `url(${s.bg})`,
            backgroundSize: "cover",
            backgroundPosition: "center top",
            opacity: s.index === current ? 1 : 0,
            transition: "opacity 650ms ease-in-out",
          }}
        />
      ))}

      {/* Atmospheric overlay — gradient darkens toward the bottom */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(to bottom, rgba(4,14,30,0.18) 0%, rgba(4,14,30,0.55) 45%, rgba(4,14,30,0.88) 100%)",
        }}
      />

      {/* Skip — top right, only on first two screens */}
      {current < SCREENS.length - 1 && (
        <button
          type="button"
          onClick={finish}
          className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-5 z-20 text-xs tracking-[0.18em] uppercase text-white/40 hover:text-white/70 transition-colors"
        >
          Skip
        </button>
      )}

      {/* Content */}
      <div
        className="absolute inset-x-0 bottom-0 z-10 flex flex-col px-8 pb-[calc(env(safe-area-inset-bottom)+3.5rem)]"
        style={{
          opacity: exiting ? 0 : 1,
          transform: contentTransform,
          transition: exiting
            ? "opacity 200ms ease-in, transform 220ms ease-in"
            : "opacity 260ms ease-out, transform 260ms ease-out",
        }}
      >
        {/* Dot indicators */}
        <div className="flex items-center gap-2 mb-10">
          {SCREENS.map((s) => (
            <button
              key={s.index}
              type="button"
              aria-label={`Screen ${s.index + 1}`}
              onClick={() => {
                if (s.index < current) back();
                else if (s.index > current) advance();
              }}
              className="h-[2px] rounded-full transition-all duration-300"
              style={{
                width: s.index === current ? "28px" : "10px",
                backgroundColor:
                  s.index === current
                    ? "rgba(255,255,255,0.9)"
                    : "rgba(255,255,255,0.25)",
              }}
            />
          ))}
        </div>

        {/* Headline */}
        <h1
          className="text-white mb-5 leading-[1.08] whitespace-pre-line"
          style={{
            fontFamily: "var(--font-bungee-hairline)",
            fontSize: "clamp(2.6rem, 10vw, 3.8rem)",
            letterSpacing: "0.04em",
            fontWeight: 400,
          }}
        >
          {screen.headline}
        </h1>

        {/* Body */}
        <p className="text-white/65 text-sm leading-relaxed tracking-wide mb-10 max-w-xs">
          {screen.body}
        </p>

        {/* CTA */}
        <button
          type="button"
          onClick={advance}
          className="self-start flex items-center gap-4 group"
        >
          <span
            className="text-xs tracking-[0.22em] uppercase text-white/90 group-hover:text-white transition-colors"
          >
            {screen.cta}
          </span>
          {/* Arrow line */}
          <span
            aria-hidden
            className="flex items-center gap-1"
          >
            <span
              className="block h-[1px] bg-white/50 group-hover:bg-white transition-all duration-300"
              style={{ width: current === SCREENS.length - 1 ? "48px" : "32px" }}
            />
            <svg
              width="6"
              height="10"
              viewBox="0 0 6 10"
              fill="none"
              className="text-white/50 group-hover:text-white transition-colors"
            >
              <path
                d="M1 1l4 4-4 4"
                stroke="currentColor"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </button>
      </div>
    </div>
  );
}
