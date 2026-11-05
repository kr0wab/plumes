/**
 * Translated text for data defined in code (badges, rarity tiers, bird orders). The English
 * strings in lib/badges.ts and lib/nonBirds.ts stay as the fallback; the UI
 * reads the localized versions from the "Badges" and "Rarity" namespaces.
 */
import { useMessages, useTranslations } from "next-intl";
import { useCallback } from "react";

import type { BadgeDef } from "@/lib/badges";
import type { RarityTier } from "@/lib/db";
import { orderLabel } from "@/lib/taxonomy";

export interface BadgeText {
  title: string;
  description: string;
  condition: string;
}

/** Returns a lookup giving a badge's title/description/condition in the UI language. */
export function useBadgeText(): (badge: Pick<BadgeDef, "id" | "title" | "description" | "condition">) => BadgeText {
  const messages = useMessages();
  const localized = messages.Badges as Record<string, Partial<BadgeText> | undefined>;
  return (badge) => {
    const m = localized[badge.id];
    return {
      title: m?.title ?? badge.title,
      description: m?.description ?? badge.description,
      condition: m?.condition ?? badge.condition,
    };
  };
}

/** Returns a lookup giving a rarity tier's label in the UI language. */
export function useTierLabel(): (tier: RarityTier) => string {
  const t = useTranslations("Rarity");
  return (tier) => t(tier);
}

/**
 * Returns a lookup giving a bird order's friendly group name ("Owls") in the
 * UI language; unknown orders fall back to the English map / scientific name.
 */
export function useOrderLabel(): (order: string) => string {
  const messages = useMessages();
  const localized = messages.Taxonomy as Record<string, string | undefined>;
  // Stable per language, so it can sit in useMemo dependency lists.
  return useCallback((order: string) => localized[order] ?? orderLabel(order), [localized]);
}
