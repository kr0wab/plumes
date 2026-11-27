"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useLocale, useTranslations } from "next-intl";

import { bookLocale, bookUrl } from "@/lib/book";
import { usePageCanvas } from "@/lib/usePageCanvas";
import { HERO_STATUS_COLOR } from "./colors";

/**
 * Public landing page. Long-scroll with vertical scroll-snap so each gesture
 * moves to the next section. Text fades and rises into view as each section
 * becomes visible. Painterly, hairline typography.
 *
 * Backgrounds reuse the existing record-bg-*.svg family as placeholders.
 */

export default function LandingPage() {
  // The status bar takes the colour of whichever section sits under it.
  const [statusColor, setStatusColor] = useState(HERO_STATUS_COLOR);
  usePageCanvas(statusColor);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const syncStatusColor = useCallback(() => {
    const container = scrollerRef.current;
    if (!container) return;
    const top = container.getBoundingClientRect().top + 1;
    for (const section of container.querySelectorAll<HTMLElement>("section[data-status-color]")) {
      const r = section.getBoundingClientRect();
      if (r.top <= top && r.bottom > top) {
        setStatusColor(section.dataset.statusColor!);
        return;
      }
    }
  }, []);
  // Also on mount: a restored scroll position (back/forward, reopened tab)
  // fires no scroll event.
  useEffect(syncStatusColor, [syncStatusColor]);

  return (
    <div
      ref={scrollerRef}
      onScroll={syncStatusColor}
      className="fixed inset-0 overflow-y-auto overflow-x-hidden text-white"
      style={{
        scrollSnapType: "y mandatory",
        WebkitOverflowScrolling: "touch",
      }}
    >
      <Hero />
      <Premise />
      <ThreeMovements />
      <Atlas />
      <FellowTravelers />
      <Closing />
      <Footer />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Section primitives
// ─────────────────────────────────────────────────────────────────────────────

type ContentAnchor = "bottom-left" | "center" | "left" | "bottom-center";

const CONTENT_OVERLAY: Record<ContentAnchor, string> = {
  "bottom-left":
    "radial-gradient(ellipse 80% 55% at 22% 78%, rgba(4,14,30,0.6) 0%, rgba(4,14,30,0) 70%)",
  center:
    "radial-gradient(ellipse 70% 55% at 50% 50%, rgba(4,14,30,0.55) 0%, rgba(4,14,30,0) 75%)",
  left: "radial-gradient(ellipse 75% 55% at 25% 50%, rgba(4,14,30,0.55) 0%, rgba(4,14,30,0) 72%)",
  "bottom-center":
    "radial-gradient(ellipse 75% 50% at 50% 72%, rgba(4,14,30,0.55) 0%, rgba(4,14,30,0) 72%)",
};

interface SectionProps {
  bg: string;
  /** Rendered colour of the section's top edge; the status bar follows it. */
  statusColor: string;
  gradient?: string;
  /** Where the text sits, used to anchor the legibility halo. */
  contentAnchor?: ContentAnchor;
  children: ReactNode;
  /** Set false to opt out of scroll-snap (e.g. footer). */
  snap?: boolean;
  className?: string;
}

function Section({
  bg,
  statusColor,
  gradient = "linear-gradient(to bottom, rgba(4,14,30,0.25) 0%, rgba(4,14,30,0.55) 50%, rgba(4,14,30,0.85) 100%)",
  contentAnchor = "bottom-left",
  children,
  snap = true,
  className = "",
}: SectionProps) {
  return (
    <section
      data-status-color={statusColor}
      className={`relative w-full h-full shrink-0 overflow-hidden ${className}`}
      style={snap ? { scrollSnapAlign: "start", scrollSnapStop: "always" } : {}}
    >
      {/* Painterly background placeholder */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[position:center_top] md:bg-[position:center_10%]"
        style={{
          backgroundImage: `url(${bg})`,
          backgroundSize: "cover",
        }}
      />
      {/* Global section gradient (top→bottom darken) */}
      <div aria-hidden className="absolute inset-0" style={{ background: gradient }} />
      {/* Legibility halo behind the text */}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{ background: CONTENT_OVERLAY[contentAnchor] }}
      />
      <div className="relative z-10 flex flex-col w-full h-full">{children}</div>
    </section>
  );
}

/** Wrap a block of text to fade + rise as the section enters the viewport. */
function Reveal({
  children,
  delay = 0,
  y = 28,
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: false, amount: 0.4 }}
      transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <span className="text-[10px] tracking-[0.32em] uppercase text-white/45">
      {children}
    </span>
  );
}

function Headline({
  children,
  size = "xl",
  as: Tag = "h2",
}: {
  children: string;
  size?: "lg" | "xl" | "2xl";
  as?: "h1" | "h2";
}) {
  const sizes = {
    lg: "clamp(2.25rem, 8vw, 3rem)",
    xl: "clamp(2.6rem, 10vw, 3.8rem)",
    "2xl": "clamp(3rem, 12vw, 4.5rem)",
  } as const;
  return (
    <Tag
      className="text-white whitespace-pre-line"
      style={{
        fontFamily: "var(--font-bungee-hairline)",
        fontSize: sizes[size],
        letterSpacing: "0.04em",
        fontWeight: 400,
        lineHeight: 1.06,
        WebkitTextStroke: "0.9px currentColor",
        textShadow: "0 0 0.5px currentColor",
      }}
    >
      {children}
    </Tag>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Sections
// ─────────────────────────────────────────────────────────────────────────────

function Hero() {
  const t = useTranslations("Landing");
  return (
    <Section bg="/backgrounds/record-bg-10.svg" statusColor={HERO_STATUS_COLOR} contentAnchor="bottom-left">
      <div className="absolute top-[calc(env(safe-area-inset-top)+1.25rem)] left-6 z-10">
        <motion.span
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, ease: "easeOut" }}
          className="text-base tracking-[0.32em] uppercase text-white/85 inline-block"
          style={{
            fontFamily: "var(--font-bungee-hairline)",
            WebkitTextStroke: "0.5px currentColor",
          }}
        >
          plumes
        </motion.span>
      </div>

      <div className="flex-1 flex flex-col justify-end px-7 pb-[14vh] max-w-xl">
        <Reveal>
          <Headline size="2xl" as="h1">{t("heroTitle")}</Headline>
        </Reveal>
        <Reveal delay={0.15}>
          <p className="text-white/75 text-base leading-relaxed mt-6 max-w-sm">
            {t("heroBody")}
          </p>
        </Reveal>
        <Reveal delay={0.3}>
          <div className="mt-9">
            <StartOptions align="start" />
          </div>
        </Reveal>
      </div>

      <ScrollHint />
    </Section>
  );
}

/** Bouncing chevron at the foot of the first screen; tapping it moves on. */
function ScrollHint() {
  const t = useTranslations("Landing");
  const reduceMotion = useReducedMotion();
  return (
    <motion.button
      type="button"
      aria-label={t("scrollHint")}
      onClick={(e) =>
        e.currentTarget.closest("section")?.nextElementSibling?.scrollIntoView({ behavior: "smooth" })
      }
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 1.2, duration: 0.8 }}
      className="absolute left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom)+1.25rem)] z-10 p-3 text-white/60 hover:text-white transition-colors"
    >
      <motion.svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden
        animate={reduceMotion ? undefined : { y: [0, 6, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
      >
        <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      </motion.svg>
    </motion.button>
  );
}

function Premise() {
  const t = useTranslations("Landing");
  return (
    <Section
      bg="/backgrounds/record-bg-11.svg" statusColor="#12393d"
      gradient="linear-gradient(to bottom, rgba(4,14,30,0.55) 0%, rgba(4,14,30,0.75) 100%)"
      contentAnchor="center"
    >
      <div className="flex-1 flex items-center justify-center px-8">
        <Reveal>
          <p
            className="text-white text-center max-w-2xl leading-[1.18]"
            style={{
              fontFamily: "var(--font-bungee-hairline)",
              fontSize: "clamp(1.75rem, 6vw, 2.6rem)",
              letterSpacing: "0.03em",
              fontWeight: 400,
              WebkitTextStroke: "0.8px currentColor",
              textShadow: "0 0 0.5px currentColor",
            }}
          >
            {t("premise")}
          </p>
        </Reveal>
      </div>
    </Section>
  );
}

function ThreeMovements() {
  const t = useTranslations("Landing");
  const movements = [
    { numeral: "I", title: t("listenTitle"), body: t("listenBody") },
    { numeral: "II", title: t("recordTitle"), body: t("recordBody") },
    { numeral: "III", title: t("discoverTitle"), body: t("discoverBody") },
  ];

  return (
    <Section bg="/backgrounds/record-bg-night-2.svg" statusColor="#365e8f" contentAnchor="left">
      <div className="flex-1 flex flex-col justify-center px-8 max-w-2xl">
        <Reveal>
          <Eyebrow>{t("movementsEyebrow")}</Eyebrow>
        </Reveal>

        <div className="mt-10 space-y-10">
          {movements.map((m, i) => (
            <Reveal key={m.numeral} delay={0.1 + i * 0.12}>
              <div className="flex gap-6">
                <div
                  className="text-white/50 shrink-0 pt-1"
                  style={{
                    fontFamily: "var(--font-bungee-hairline)",
                    fontSize: "1.5rem",
                    letterSpacing: "0.12em",
                    WebkitTextStroke: "0.6px currentColor",
                  }}
                >
                  {m.numeral}
                </div>
                <div>
                  <h3
                    className="text-white"
                    style={{
                      fontFamily: "var(--font-bungee-hairline)",
                      fontSize: "1.75rem",
                      letterSpacing: "0.03em",
                      fontWeight: 400,
                      WebkitTextStroke: "0.7px currentColor",
                      textShadow: "0 0 0.5px currentColor",
                    }}
                  >
                    {m.title}
                  </h3>
                  <p className="text-white/75 text-sm leading-relaxed tracking-wide mt-2 max-w-md">
                    {m.body}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </Section>
  );
}

function Atlas() {
  const t = useTranslations("Landing");
  return (
    <Section bg="/backgrounds/record-bg-7.svg" statusColor="#6f8e98" contentAnchor="left">
      <div className="flex-1 flex flex-col justify-center px-8 max-w-2xl">
        <Reveal>
          <Eyebrow>{t("atlasEyebrow")}</Eyebrow>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-5">
            <Headline size="lg">{t("atlasTitle")}</Headline>
          </div>
        </Reveal>
        <Reveal delay={0.22}>
          <p className="text-white/75 text-base leading-relaxed mt-6 max-w-md">
            {t("atlasBody")}
          </p>
        </Reveal>
        <Reveal delay={0.34}>
          <FloatingCollectionCards />
        </Reveal>
      </div>
    </Section>
  );
}

/**
 * Three faux species cards drifting in formation — replaces the static
 * mockup. Each card has its own rotation, float amplitude, and timing
 * so the trio breathes without ever feeling synchronized.
 */
function FloatingCollectionCards() {
  const t = useTranslations("Landing");
  const cards = [
    {
      common: t("robin"),
      sci: "Erithacus rubecula",
      tier: t("tierCommon"),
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
      top: "12%",
    },
    {
      common: t("woodpecker"),
      sci: "Dryocopus pileatus",
      tier: t("tierRare"),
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
      common: t("hoopoe"),
      sci: "Upupa epops",
      tier: t("tierLegendary"),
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
      top: "16%",
    },
  ];

  return (
    <div className="relative w-full aspect-[4/3] mt-8 select-none">
      {cards.map((c, i) => (
        <motion.div
          key={i}
          initial={{ y: 0, rotate: c.baseRotate, opacity: 0, scale: 0.94 }}
          whileInView={{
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
          viewport={{ once: false, amount: 0.3 }}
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
              ★ {c.tier}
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

function FellowTravelers() {
  const t = useTranslations("Landing");
  return (
    <Section bg="/backgrounds/record-bg-1.svg" statusColor="#9ca6b1" contentAnchor="left">
      <div className="flex-1 flex flex-col px-8 max-w-2xl pb-[4vh]">
        {/* push everything to the bottom third of the section */}
        <div className="flex-1" />
        <Reveal>
          <Eyebrow>{t("travelersEyebrow")}</Eyebrow>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="mt-5">
            <Headline size="lg">{t("travelersTitle")}</Headline>
          </div>
        </Reveal>
        <Reveal delay={0.22}>
          <p className="text-white/75 text-base leading-relaxed mt-6 max-w-md">
            {t("travelersBody")}
          </p>
        </Reveal>
        <Reveal delay={0.36}>
          <FloatingBadges />
        </Reveal>
      </div>
    </Section>
  );
}

// Rounded pointy-top hexagon, same construction as components/HexBadge.tsx.
// Centered in a 100 × 115.47 viewBox; outer hex fills the box edge-to-edge.
const HEX_W = 100;
const HEX_H = 100 * (2 / Math.sqrt(3));
const HEX_OUTER_R = HEX_W / Math.sqrt(3);
const HEX_INSET = 5; // apothem gap → thickness of the white border ring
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

/**
 * Three hex badges drifting in formation. Visuals match the real
 * /profile badge chrome — outer hex border, inner hex content.
 */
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
    <div className="mt-10 relative w-full h-[34vh] max-h-72 select-none">
      {badges.map((b, i) => (
        <motion.div
          key={i}
          initial={{ y: 0, rotate: b.baseRotate, opacity: 0, scale: 0.9 }}
          whileInView={{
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
          viewport={{ once: false, amount: 0.3 }}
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
              <clipPath id={`hex-clip-${i}`}>
                <path d={HEX_INNER_PATH} />
              </clipPath>
            </defs>
            {/* Outer hex = the thick rounded border (same colour as /profile) */}
            <path d={HEX_OUTER_PATH} fill="rgba(255,255,255,0.5)" />
            {/* Inner hex = the badge surface */}
            <path d={HEX_INNER_PATH} fill="rgba(255,255,255,0.08)" />
            {/* Badge artwork, clipped to the inner hex */}
            <image
              href={b.src}
              x="0"
              y="0"
              width={HEX_W}
              height={HEX_H}
              clipPath={`url(#hex-clip-${i})`}
              preserveAspectRatio="xMidYMid slice"
            />
          </svg>
        </motion.div>
      ))}
    </div>
  );
}

/** Sideload build of the Android TWA wrapper (android/ → `dist/`, copied here). */
const ANDROID_APK_URL = "/downloads/plumes.apk";

/** The two ways in, shown in the hero and again at the end. */
type ApplePlatform = "ios-safari" | "ios-other" | "mac-safari";

/**
 * Safari on the Mac, or any browser on iPhone/iPad (all WebKit, and none of
 * them can install an APK); null elsewhere. iPadOS reports itself as a Mac,
 * hence the touch-point check.
 */
function applePlatform(): ApplePlatform | null {
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|Edg\/|OPR\/|Android/.test(ua);
  if (iOS) return safari ? "ios-safari" : "ios-other";
  return safari ? "mac-safari" : null;
}

const noSubscribe = () => () => {};

/** Same wording as the in-app install prompt (Install namespace). */
const APPLE_HINT = {
  "ios-safari": "iosSafari",
  "ios-other": "iosOther",
  "mac-safari": "desktopSafari",
} as const;

function StartOptions({ align }: { align: "start" | "center" }) {
  const t = useTranslations("Landing");
  const tInstall = useTranslations("Install");
  // Server and first client render show the Android button; right after
  // hydration Apple WebKit swaps it for Add to Home Screen instructions
  // (the buttons are still fading in by then).
  const apple = useSyncExternalStore(noSubscribe, applePlatform, () => null);
  const button =
    "inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs tracking-[0.22em] uppercase transition-colors";
  return (
    <div className={`flex flex-wrap gap-3 ${align === "center" ? "justify-center" : "justify-start"}`}>
      <Link href="/" className={`${button} bg-white text-[#0a1a33] hover:bg-white/85`}>
        {t("ctaBrowser")}
      </Link>
      {apple ? (
        <p
          className={`basis-full flex items-center gap-2 mt-1 text-[13px] leading-snug text-white/75 ${
            align === "center" ? "justify-center text-center" : "text-left"
          }`}
        >
          {apple === "ios-safari" && <ShareIcon />}
          <span>
            {tInstall.rich(APPLE_HINT[apple], {
              b: (chunks) => <b className="font-semibold text-white">{chunks}</b>,
            })}
          </span>
        </p>
      ) : (
        <a
          href={ANDROID_APK_URL}
          download="plumes.apk"
          type="application/vnd.android.package-archive"
          className={`${button} border border-white/30 text-white/85 hover:text-white hover:border-white/60`}
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {t("androidDownload")}
        </a>
      )}
    </div>
  );
}

/** iOS share glyph (box with an up arrow), as on Safari's toolbar. */
function ShareIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
      <path d="M12 3v12M8 7l4-4 4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 10H6.5A1.5 1.5 0 0 0 5 11.5v8A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-8a1.5 1.5 0 0 0-1.5-1.5H16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Closing() {
  const t = useTranslations("Landing");
  return (
    <Section
      bg="/backgrounds/record-bg-8.svg" statusColor="#929da5"
      gradient="linear-gradient(to bottom, rgba(4,14,30,0.35) 0%, rgba(4,14,30,0.65) 60%, rgba(4,14,30,0.95) 100%)"
      contentAnchor="bottom-center"
    >
      <div className="flex-1 flex flex-col items-center justify-center text-center px-8">
        <Reveal>
          <Headline size="xl">{t("closingTitle")}</Headline>
        </Reveal>
        <Reveal delay={0.25}>
          <div className="mt-12">
            <StartOptions align="center" />
          </div>
        </Reveal>
      </div>
    </Section>
  );
}

function Footer() {
  const t = useTranslations("Landing");
  const locale = useLocale();
  return (
    <footer
      className="relative w-full bg-[#04101f] text-white/45 text-[10px] tracking-[0.24em] uppercase"
      style={{ scrollSnapAlign: "end" }}
    >
      <div className="max-w-2xl mx-auto px-8 py-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
        <span>{t("madeIn")}</span>
        <span className="text-white/15">·</span>
        <Link href="/credits" className="hover:text-white/70 transition-colors">
          {t("credits")}
        </Link>
        <span className="text-white/15">·</span>
        <a
          href={bookUrl(locale)}
          hrefLang={bookLocale(locale)}
          target="_blank"
          rel="noopener"
          className="hover:text-white/70 transition-colors"
        >
          {t("book")}
        </a>
      </div>
    </footer>
  );
}
