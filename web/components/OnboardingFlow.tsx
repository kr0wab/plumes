"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";

import type { RarityTier } from "@/lib/db";
import { useTierLabel } from "@/lib/i18nText";
import { usePageCanvas } from "@/lib/usePageCanvas";

// Text for each screen lives in the "Onboarding" namespace: screen0..screen2.
// statusColor: each background's top edge under the overlay gradient, as
// rendered; the status bar follows the current screen.
const SCREENS = [
  {
    index: 0,
    bg: "/backgrounds/record-bg-10.svg",
    statusColor: "#315460",
    key: "screen0",
  },
  {
    index: 1,
    bg: "/backgrounds/record-bg-7.svg",
    statusColor: "#7999a3",
    key: "screen1",
  },
  {
    index: 2,
    bg: "/backgrounds/record-bg-8.svg",
    statusColor: "#b8c2c8",
    key: "screen2",
  },
] as const;

export interface OnboardingFlowProps {
  /** Called when the user finishes or skips. The host decides what to do (set localStorage, unmount, etc.). */
  onComplete: () => void;
}

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const t = useTranslations("Onboarding");
  const [current, setCurrent] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const touchStartX = useRef<number | null>(null);

  function advance() {
    if (current < SCREENS.length - 1) {
      setDirection("forward");
      setExiting(true);
      setTimeout(() => {
        setCurrent((c) => c + 1);
        setExiting(false);
      }, 220);
    } else {
      onComplete();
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
  const isLast = current === SCREENS.length - 1;
  usePageCanvas(screen.statusColor);

  const contentTransform = exiting
    ? direction === "forward"
      ? "translateX(-32px)"
      : "translateX(32px)"
    : "translateX(0)";

  return (
    <div
      className="fixed inset-0 z-[100] overflow-hidden select-none"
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
        <div className="flex items-center gap-2 mb-10">
          {SCREENS.map((s) => (
            <button
              key={s.index}
              type="button"
              aria-label={t("screenLabel", { n: s.index + 1 })}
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

        <h1
          className="text-white mb-5 leading-[1.08] whitespace-pre-line"
          style={{
            fontFamily: "var(--font-bungee-hairline)",
            fontSize: "clamp(2.6rem, 10vw, 3.8rem)",
            letterSpacing: "0.04em",
            fontWeight: 400,
          }}
        >
          {t(`${screen.key}.headline`)}
        </h1>

        <p className="text-white/65 text-sm leading-relaxed tracking-wide mb-8 max-w-xs">
          {t(`${screen.key}.body`)}
        </p>

        {/* Floating visuals — below body text */}
        {current === 1 && (
          <div className="relative w-full max-w-xs h-40 mb-8 pointer-events-none">
            <FloatingCollectionCards />
          </div>
        )}
        {current === 2 && (
          <div className="relative w-full max-w-xs h-36 mb-8 pointer-events-none">
            <FloatingBadges />
          </div>
        )}

        <div
          className={`flex items-center gap-4 ${isLast ? "justify-end" : "justify-between"}`}
        >
          {!isLast && (
            <button
              type="button"
              onClick={advance}
              className="flex items-center gap-4 group"
            >
              <span className="text-xs tracking-[0.22em] uppercase text-white/90 group-hover:text-white transition-colors">
                {t("next")}
              </span>
              <span aria-hidden className="flex items-center gap-1">
                <span className="block h-[1px] w-8 bg-white/50 group-hover:bg-white transition-all duration-300" />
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
          )}

          <button
            type="button"
            onClick={onComplete}
            className="rounded-full bg-white px-6 py-3 text-sm font-semibold text-neutral-900 shadow-lg shadow-black/20 transition-colors hover:bg-white/90 active:scale-[0.98]"
          >
            {t("getStarted")}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 2 — Floating collection cards
// ─────────────────────────────────────────────────────────────────────────────

function FloatingCollectionCards() {
  const tierLabel = useTierLabel();
  const cards: Array<{
    common: string;
    sci: string;
    tier: RarityTier;
    tierClass: string;
    gradient: string;
    image: string;
    baseRotate: number;
    wobble: number;
    yAmp: number;
    duration: number;
    delay: number;
    left: string;
    top: string;
  }> = [
    {
      common: "European Robin",
      sci: "Erithacus rubecula",
      tier: "common",
      tierClass: "bg-sky-400/30 text-sky-50 ring-sky-200/40",
      gradient: "linear-gradient(140deg, #b9d0e6 0%, #4f6b8a 55%, #1f3550 100%)",
      image:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Erithacus_rubecula_with_cocked_head.jpg?width=512",
      baseRotate: -7,
      wobble: 2,
      yAmp: -10,
      duration: 5.6,
      delay: 0,
      left: "2%",
      top: "8%",
    },
    {
      common: "Pileated Woodpecker",
      sci: "Dryocopus pileatus",
      tier: "rare",
      tierClass: "bg-emerald-400/30 text-emerald-50 ring-emerald-200/40",
      gradient: "linear-gradient(140deg, #f3cf90 0%, #b67d3f 55%, #4d2b16 100%)",
      image:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Pileated_Woodpecker.jpg?width=512",
      baseRotate: 4,
      wobble: 1.4,
      yAmp: -7,
      duration: 4.9,
      delay: 0.9,
      left: "30%",
      top: "0%",
    },
    {
      common: "Eurasian Hoopoe",
      sci: "Upupa epops",
      tier: "legendary",
      tierClass: "bg-amber-300/30 text-amber-50 ring-amber-200/45",
      gradient: "linear-gradient(140deg, #f5d8a4 0%, #c98a3f 50%, #3a2316 100%)",
      image:
        "https://commons.wikimedia.org/wiki/Special:FilePath/Upupa_epops_1_Luc_Viatour.jpg?width=512",
      baseRotate: -3,
      wobble: 1.8,
      yAmp: -12,
      duration: 6.2,
      delay: 1.6,
      left: "58%",
      top: "12%",
    },
  ];

  return (
    <div className="relative w-full h-full">
      {cards.map((c, i) => (
        <motion.div
          key={i}
          initial={{ y: 0, rotate: c.baseRotate, opacity: 0, scale: 0.94 }}
          animate={{
            opacity: 1,
            scale: 1,
            y: [0, c.yAmp, 0],
            rotate: [
              c.baseRotate,
              c.baseRotate + c.wobble,
              c.baseRotate - c.wobble,
              c.baseRotate,
            ],
          }}
          transition={{
            opacity: { duration: 0.8, delay: 0.1 + i * 0.15 },
            scale: { duration: 0.8, delay: 0.1 + i * 0.15 },
            y: {
              duration: c.duration,
              delay: c.delay,
              repeat: Infinity,
              ease: "easeInOut",
            },
            rotate: {
              duration: c.duration * 1.4,
              delay: c.delay,
              repeat: Infinity,
              ease: "easeInOut",
            },
          }}
          style={{ left: c.left, top: c.top }}
          className="absolute w-[42%] rounded-2xl bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/40 overflow-hidden"
        >
          <div className="aspect-square relative" style={{ background: c.gradient }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={c.image}
              alt={c.common}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <span
              className={`absolute top-1.5 left-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[8px] font-medium ring-1 tracking-wide ${c.tierClass}`}
            >
              ★ {tierLabel(c.tier)}
            </span>
          </div>
          <div className="p-2 bg-gray-900/40">
            <p className="text-[11px] font-semibold text-white leading-tight truncate">
              {c.common}
            </p>
            <p className="italic text-[9px] text-white/55 truncate">{c.sci}</p>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Step 3 — Floating hex badges
// ─────────────────────────────────────────────────────────────────────────────

const HEX_W = 100;
const HEX_H = 100 * (2 / Math.sqrt(3));
const HEX_OUTER_R = HEX_W / Math.sqrt(3);
const HEX_INSET = 5;
const HEX_INNER_R = HEX_OUTER_R - (HEX_INSET * 2) / Math.sqrt(3);
const HEX_OUTER_CR = 7;
const HEX_INNER_CR = HEX_OUTER_CR * (HEX_INNER_R / HEX_OUTER_R);

function buildHexPath(R: number, cr: number): string {
  const cx = HEX_W / 2;
  const cy = HEX_H / 2;
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [cx + R * Math.cos(a), cy + R * Math.sin(a)] as [number, number];
  });
  let d = "";
  for (let i = 0; i < 6; i++) {
    const [x, y] = pts[i];
    const [px, py] = pts[(i - 1 + 6) % 6];
    const [nx, ny] = pts[(i + 1) % 6];
    const dl = Math.hypot(px - x, py - y);
    const dn = Math.hypot(nx - x, ny - y);
    const p1x = x + ((px - x) / dl) * cr;
    const p1y = y + ((py - y) / dl) * cr;
    const p2x = x + ((nx - x) / dn) * cr;
    const p2y = y + ((ny - y) / dn) * cr;
    d +=
      (i === 0
        ? `M${p1x.toFixed(2)},${p1y.toFixed(2)}`
        : ` L${p1x.toFixed(2)},${p1y.toFixed(2)}`) +
      ` Q${x.toFixed(2)},${y.toFixed(2)} ${p2x.toFixed(2)},${p2y.toFixed(2)}`;
  }
  return d + " Z";
}

const HEX_OUTER_PATH = buildHexPath(HEX_OUTER_R, HEX_OUTER_CR);
const HEX_INNER_PATH = buildHexPath(HEX_INNER_R, HEX_INNER_CR);

function FloatingBadges() {
  const badges = [
    {
      src: "/badges/first-feathers.svg",
      glow: "0 8px 24px rgba(244, 196, 110, 0.35)",
      baseRotate: -8,
      wobble: 2,
      yAmp: -8,
      duration: 5.2,
      delay: 0,
      left: "8%",
      top: "10%",
      size: 96,
    },
    {
      src: "/badges/dawn-chorus.svg",
      glow: "0 8px 24px rgba(248, 154, 168, 0.32)",
      baseRotate: 5,
      wobble: 1.6,
      yAmp: -11,
      duration: 6.0,
      delay: 0.7,
      left: "38%",
      top: "0%",
      size: 112,
    },
    {
      src: "/badges/legend-whisperer.svg",
      glow: "0 8px 24px rgba(150, 220, 178, 0.32)",
      baseRotate: -4,
      wobble: 2.2,
      yAmp: -9,
      duration: 5.6,
      delay: 1.4,
      left: "68%",
      top: "12%",
      size: 100,
    },
  ];

  return (
    <div className="relative w-full h-full">
      {badges.map((b, i) => (
        <motion.div
          key={i}
          initial={{ y: 0, rotate: b.baseRotate, opacity: 0, scale: 0.9 }}
          animate={{
            opacity: 1,
            scale: 1,
            y: [0, b.yAmp, 0],
            rotate: [
              b.baseRotate,
              b.baseRotate + b.wobble,
              b.baseRotate - b.wobble,
              b.baseRotate,
            ],
          }}
          transition={{
            opacity: { duration: 0.8, delay: 0.1 + i * 0.18 },
            scale: { duration: 0.8, delay: 0.1 + i * 0.18 },
            y: {
              duration: b.duration,
              delay: b.delay,
              repeat: Infinity,
              ease: "easeInOut",
            },
            rotate: {
              duration: b.duration * 1.4,
              delay: b.delay,
              repeat: Infinity,
              ease: "easeInOut",
            },
          }}
          style={{
            left: b.left,
            top: b.top,
            width: b.size,
            height: b.size * (HEX_H / HEX_W),
            filter: `drop-shadow(${b.glow})`,
          }}
          className="absolute"
        >
          <svg
            viewBox={`0 0 ${HEX_W} ${HEX_H}`}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
          >
            <defs>
              <clipPath id={`ob-hex-clip-${i}`}>
                <path d={HEX_INNER_PATH} />
              </clipPath>
            </defs>
            <path d={HEX_OUTER_PATH} fill="rgba(255,255,255,0.5)" />
            <path d={HEX_INNER_PATH} fill="rgba(255,255,255,0.08)" />
            <image
              href={b.src}
              x="0"
              y="0"
              width={HEX_W}
              height={HEX_H}
              clipPath={`url(#ob-hex-clip-${i})`}
              preserveAspectRatio="xMidYMid slice"
            />
          </svg>
        </motion.div>
      ))}
    </div>
  );
}
