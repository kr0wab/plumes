"use client";

import { useTranslations } from "next-intl";

import { HexBadge } from "@/components/HexBadge";
import { ShareIcon } from "@/components/Icons";
import type { BadgeDef } from "@/lib/badges";
import { useBadgeText } from "@/lib/i18nText";

export function BadgeDetailModal({
  badge,
  earned,
  onClose,
}: {
  badge: BadgeDef;
  earned: boolean;
  onClose: () => void;
}) {
  const t = useTranslations("BadgeModal");
  const text = useBadgeText()(badge);
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center px-4 pb-[calc(env(safe-area-inset-bottom)+5.5rem)]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-neutral-950/45 backdrop-blur-2xl border border-white/15 shadow-2xl shadow-black/30 p-8 flex flex-col items-center gap-4"
        onClick={(e) => e.stopPropagation()}
      >
        <ul className={earned ? "" : "opacity-40 grayscale"}>
          <HexBadge badge={badge} earned={earned} R={96} idPrefix="detail" showTitle={false} />
        </ul>
        <div className="text-center space-y-1.5">
          <h2 className="text-xl font-semibold text-white">{text.title}</h2>
          <p className="text-sm text-white/70">{text.description}</p>
          <p className="text-xs text-white/50 pt-0.5">{text.condition}</p>
          {!earned && (
            <p className="text-xs text-white/40 uppercase tracking-widest pt-1">{t("locked")}</p>
          )}
        </div>
        <div className="mt-1 flex items-center gap-2">
          {earned && (
            <button
              type="button"
              onClick={() => {
                if (!navigator.share) return;
                navigator.share({
                  title: text.title,
                  text: t("shareText", { badge: text.title }),
                  url: window.location.origin,
                }).catch(() => {});
              }}
              className="flex items-center justify-center w-10 h-10 rounded-full bg-white/20 text-white hover:bg-white/30 transition-colors"
              aria-label={t("share")}
            >
              <ShareIcon className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/20 text-white text-sm font-medium py-2 px-6"
          >
            {t("close")}
          </button>
        </div>
      </div>
    </div>
  );
}
