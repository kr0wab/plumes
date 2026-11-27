"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useFormatter, useTranslations } from "next-intl";

import { HexBadge } from "@/components/HexBadge";
import { ShareIcon } from "@/components/Icons";
import { TIER_STYLES } from "@/lib/rarity";
import { useBadgeText, useTierLabel } from "@/lib/i18nText";
import type { RarityTier } from "@/lib/db";
import { useSpeciesName } from "@/lib/useSpeciesName";
import type { BadgeDef } from "@/lib/badges";
import { BirdPhoto } from "@/components/BirdPhoto";

export interface CaughtBird {
  scientificName: string;
  commonName: string;
  imageUrl?: string;
  rarityTier: RarityTier;
  isNewSpecies: boolean;
  isNonBird?: boolean;
  confidence?: number;
}

export interface CelebrationData {
  caught: CaughtBird[];
  newBadges: BadgeDef[];
}

interface Props {
  data: CelebrationData | null;
  onClose: () => void;
}

// ─── Feather confetti ────────────────────────────────────────────────────────

const FEATHER_COLORS = [
  "#e74c3c", "#e91e63", "#3498db", "#00bcd4",
  "#27ae60", "#8bc34a", "#f39c12", "#ff9800",
  "#8e44ad", "#673ab7", "#1abc9c", "#fbc02d",
];

function FeatherShape({ size }: { size: number }) {
  return (
    <svg width={size} height={size * 2.6} viewBox="0 0 10 26" fill="currentColor" aria-hidden>
      <path d="M5 0 C8.5 4,9.5 11,8 17 C7 21,5 25,5 26 C5 25,3 21,2 17 C0.5 11,1.5 4,5 0 Z" />
      <line x1="5" y1="1" x2="5" y2="25" stroke="white" strokeWidth="0.9" strokeOpacity="0.45" />
    </svg>
  );
}

/** Random launch parameters per feather; built once per celebration. */
function makeParticles(particleCount: number) {
  return Array.from({ length: particleCount }, (_, i) => {
    const spreadAngle = (Math.random() - 0.5) * Math.PI * (2 / 3);
    const speed = 220 + Math.random() * 260;
    const vx = Math.sin(spreadAngle) * speed;
    const vyPeak = -(Math.cos(spreadAngle) * speed * (0.8 + Math.random() * 0.4));
    return {
      id: i,
      color: FEATHER_COLORS[i % FEATHER_COLORS.length],
      vx,
      vyPeak,
      vyFall: vyPeak + 550 + Math.random() * 150,
      size: 7 + Math.random() * 7,
      rotate: Math.random() * 360,
      rotateEnd: (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 360),
      delay: Math.random() * 0.3,
      riseDuration: 0.45 + Math.random() * 0.2,
      fallDuration: 2.8 + Math.random() * 1.6,
    };
  });
}

function FeatherConfetti() {
  // Fewer particles on low-end devices (≤4 CPU cores) to stay within frame budget.
  const particleCount = typeof navigator !== "undefined" && (navigator.hardwareConcurrency ?? 8) <= 4 ? 20 : 38;
  const particles = useMemo(() => makeParticles(particleCount), [particleCount]);

  return (
    <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
      {particles.map((p) => (
        <motion.div
          key={p.id}
          className="absolute"
          style={{ color: p.color }}
          animate={{
            x: [0, p.vx * 0.85, p.vx * 1.1],
            y: [0, p.vyPeak, p.vyFall],
            opacity: [0, 1, 1, 0],
            rotate: [p.rotate, p.rotate + p.rotateEnd * 0.4, p.rotate + p.rotateEnd],
            scale: [0.3, 1, 0.6],
          }}
          transition={{
            duration: p.riseDuration + p.fallDuration,
            delay: p.delay,
            times: [0, p.riseDuration / (p.riseDuration + p.fallDuration), 0.85, 1],
            ease: ["easeOut", "linear", "easeIn"],
          }}
        >
          <FeatherShape size={p.size} />
        </motion.div>
      ))}
    </div>
  );
}

// ─── Swipeable card stack ────────────────────────────────────────────────────

function SwipeableStack<T>({
  items,
  renderCard,
  widthClass = "w-full max-w-xs",
}: {
  items: T[];
  renderCard: (item: T) => React.ReactNode;
  widthClass?: string;
}) {
  const [index, setIndex] = useState(0);
  const go = (next: number) =>
    setIndex(Math.max(0, Math.min(next, items.length - 1)));

  if (items.length === 0) return null;

  const hasBehind = index + 1 < items.length;

  return (
    <div className={`relative ${widthClass}`}>
      {/* Behind card — rendered first so top card naturally covers it */}
      {hasBehind && (
        <motion.div
          className="absolute inset-0 overflow-hidden rounded-3xl"
          style={{ zIndex: 1, transformOrigin: "center bottom" }}
          animate={{ scale: 0.92, y: 16, rotate: 6, x: 18 }}
          transition={{ type: "spring", stiffness: 300, damping: 28 }}
        >
          {renderCard(items[index + 1])}
        </motion.div>
      )}

      {/* Top card — rendered last, always on top */}
      <TopCard
        key={index}
        onSwipe={(dir) => go(index + dir)}
        canGoBack={index > 0}
        canGoForward={hasBehind}
      >
        {renderCard(items[index])}
      </TopCard>
    </div>
  );
}

function TopCard({
  onSwipe,
  canGoBack,
  canGoForward,
  children,
}: {
  onSwipe: (dir: 1 | -1) => void;
  canGoBack: boolean;
  canGoForward: boolean;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      className="relative"
      style={{ zIndex: 10 }}
      drag="x"
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.6}
      onDragEnd={(_, info) => {
        const threshold = 80;
        if (info.offset.x > threshold && canGoBack) onSwipe(-1);
        else if (info.offset.x < -threshold && canGoForward) onSwipe(1);
      }}
    >
      {children}
    </motion.div>
  );
}

// ─── Bird card ───────────────────────────────────────────────────────────────

function sharebird(bird: CaughtBird, text: string) {
  if (!navigator.share) return;
  navigator.share({
    title: bird.commonName,
    text,
    url: `${window.location.origin}/birds/${encodeURIComponent(bird.scientificName)}`,
  }).catch(() => {});
}

function BirdCard({ bird }: { bird: CaughtBird }) {
  const t = useTranslations("Celebration");
  const speciesName = useSpeciesName();
  const name = speciesName(bird.scientificName, bird.commonName);
  const format = useFormatter();
  const tierLabel = useTierLabel();
  const styles = TIER_STYLES[bird.rarityTier];
  return (
    <div className="rounded-3xl overflow-hidden bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/30 select-none">
      <div className="aspect-square bg-black/20 relative">
        {bird.imageUrl ? (
          <BirdPhoto
            src={bird.imageUrl}
            alt={name}
            draggable={false}
            className="w-full h-full object-cover pointer-events-none"
          />
        ) : (
          <div className="flex items-center justify-center h-full text-7xl text-white/40">
            {bird.isNonBird ? "🚫" : "🐦"}
          </div>
        )}
        {bird.isNonBird ? (
          <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ring-2 bg-orange-100 ring-orange-300 text-orange-800">
            🚫 {t("notABird")}
          </span>
        ) : (
          <span
            className={`absolute top-3 left-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium ring-2 ${styles.bg} ${styles.ring} ${styles.text}`}
          >
            ★ {tierLabel(bird.rarityTier)}
          </span>
        )}
        <button
          type="button"
          onClick={() => sharebird(bird, t("shareText", { bird: name }))}
          className="absolute top-3 right-3 flex items-center justify-center w-9 h-9 rounded-full bg-white/20 backdrop-blur-md border border-white/40 shadow-lg text-white hover:bg-white/30 transition-colors"
          aria-label={t("share")}
        >
          <ShareIcon className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 space-y-0.5">
        <h2 className="text-xl font-semibold leading-tight text-white">{name}</h2>
        <p className="italic text-sm text-white/60">{bird.scientificName}</p>
        {bird.confidence != null && !bird.isNonBird && (
          <p className="text-xs text-white/50 font-mono">{t("confidence", {
            percent: format.number(bird.confidence, { style: "percent", maximumFractionDigits: 0 }),
          })}</p>
        )}
        {bird.isNonBird && (
          <p className="text-sm font-medium text-white pt-0.5">
            {t("notABirdReveal")}
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Badge card ──────────────────────────────────────────────────────────────

function BadgeCard({ badge }: { badge: BadgeDef }) {
  const badgeText = useBadgeText();
  const text = badgeText(badge);
  return (
    <div className="rounded-3xl bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/30 p-8 flex flex-col items-center gap-5 select-none">
      <ul className="pointer-events-none">
        <HexBadge badge={badge} earned R={72} idPrefix="cel" showTitle={false} />
      </ul>
      <div className="text-center space-y-1">
        <h2 className="text-xl font-semibold text-white">{text.title}</h2>
        <p className="text-sm text-white/60">{text.description}</p>
      </div>
    </div>
  );
}

// ─── Screen layout ───────────────────────────────────────────────────────────

// Small phones (iPhone SE/6/7/8, ~550–670px tall in Safari) get tight padding;
// taller screens keep the roomy layout that clears the header logo and leaves
// the tab bar's height free at the bottom. The bird card's width is capped by
// the screen height (see .celebration-bird-stack) so the CTA always fits.
const SCREEN_CLASS =
  "absolute inset-0 flex flex-col items-center justify-between gap-4 px-5 " +
  "pt-[max(1.5rem,env(safe-area-inset-top))] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] " +
  "[@media(min-height:760px)]:pt-28 [@media(min-height:760px)]:pb-[calc(env(safe-area-inset-bottom)+5rem)]";

// ─── Birds screen ────────────────────────────────────────────────────────────

function BirdsScreen({
  data,
  onGreat,
}: {
  data: CelebrationData;
  onGreat: () => void;
}) {
  const t = useTranslations("Celebration");
  const reducedMotion = useReducedMotion();
  const newCount = data.caught.filter((c) => c.isNewSpecies).length;
  const allNonBirds = data.caught.every((c) => c.isNonBird);

  const subtitle = allNonBirds
    ? t("whatWasThat")
    : newCount > 0
      ? t("newSpecies", { count: newCount })
      : data.caught.length > 1
        ? t("caughtBirds", { count: data.caught.length })
        : t("caughtAgain");
  const showCongrats = newCount > 0 && !allNonBirds;

  return (
    <motion.div
      key="birds"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, y: -40 }}
      transition={{ duration: 0.3 }}
      className={SCREEN_CLASS}
    >
      {!reducedMotion && <FeatherConfetti />}

      {/* Title */}
      <h1 className="relative z-10 text-2xl font-bold text-white text-center drop-shadow-lg px-4 leading-snug">
        {showCongrats && (<><span>{t("congrats")}</span><br /></>)}
        <span>{subtitle}</span>
      </h1>

      {/* Swipeable cards */}
      <div className="relative z-10 w-full flex justify-center">
        <SwipeableStack
          items={data.caught}
          renderCard={(bird) => <BirdCard bird={bird} />}
          widthClass="celebration-bird-stack"
        />
      </div>

      {/* CTA */}
      <button
        type="button"
        onClick={onGreat}
        className="relative z-10 rounded-full bg-leaf text-white font-semibold py-4 px-14 text-lg shadow-lg shadow-black/20 active:scale-95 transition"
      >
        {t("great")}
      </button>
    </motion.div>
  );
}

// ─── Badges screen ───────────────────────────────────────────────────────────

function BadgesScreen({
  badges,
  onGreat,
}: {
  badges: BadgeDef[];
  onGreat: () => void;
}) {
  const t = useTranslations("Celebration");
  return (
    <motion.div
      key="badges"
      initial={{ opacity: 0, y: 40 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={SCREEN_CLASS}
    >
      {/* Title */}
      <h1 className="text-2xl font-bold text-white text-center drop-shadow-lg px-4">
        {t("newBadges", { count: badges.length })}
      </h1>

      {/* Swipeable badge cards */}
      <div className="w-full flex justify-center">
        <SwipeableStack
          items={badges}
          renderCard={(badge) => <BadgeCard badge={badge} />}
        />
      </div>

      {/* CTA */}
      <button
        type="button"
        onClick={onGreat}
        className="rounded-full bg-leaf text-white font-semibold py-4 px-14 text-lg shadow-lg shadow-black/20 active:scale-95 transition"
      >
        {t("great")}
      </button>
    </motion.div>
  );
}

// ─── Root modal ──────────────────────────────────────────────────────────────

type Screen = "birds" | "badges";

export function CelebrationModal({ data, onClose }: Props) {
  const t = useTranslations("Celebration");
  const [screen, setScreen] = useState<Screen>("birds");

  // Reset to birds screen whenever new celebration data arrives
  // (adjusting state during render rather than in an effect).
  const [prevData, setPrevData] = useState(data);
  if (data !== prevData) {
    setPrevData(data);
    if (data) setScreen("birds");
  }

  const hasBirds = (data?.caught.length ?? 0) > 0;
  const hasBadges = (data?.newBadges.length ?? 0) > 0;
  // A badge-only celebration (e.g. the alpha-tester secret badge) has no birds
  // screen to show, so it opens straight on the badges screen.
  const activeScreen: Screen = screen === "birds" && hasBirds ? "birds" : "badges";

  const handleGreat = () => {
    if (activeScreen === "birds" && hasBadges) {
      setScreen("badges");
    } else {
      onClose();
    }
  };

  // Render into <body>: a page wrapper with its own z-index would otherwise
  // trap the modal underneath the tab bar. Client-only, so no SSR mismatch.
  const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
  if (!isClient) return null;

  return createPortal(
    <AnimatePresence>
      {data && (hasBirds || hasBadges) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label={hasBirds ? t("dialogLabel") : t("newBadges", { count: data.newBadges.length })}
          className="fixed inset-0 z-50 bg-black/35"
        >
          <AnimatePresence mode="wait">
            {activeScreen === "birds" ? (
              <BirdsScreen key="birds" data={data} onGreat={handleGreat} />
            ) : (
              <BadgesScreen key="badges" badges={data.newBadges} onGreat={onClose} />
            )}
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

const subscribeNoop = () => () => {};
