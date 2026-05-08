"use client";

import { useMemo, useState } from "react";

import type { Match } from "@/lib/api";

interface MatchPanelProps {
  matches: Match[];
  audioUrl: string;
  onConfirm: (matches: Match[]) => void;
  onDiscard: () => void;
  busy?: boolean;
  /**
   * Scientific names of species expected at the recording location this week
   * (from the BirdNET species list cache). Local species use a lower
   * confidence threshold (30%) than exotic/unknown ones (50%).
   */
  localSpecies?: Set<string>;
}

const LOCAL_THRESHOLD  = 0.3;
const EXOTIC_THRESHOLD = 0.5;

export function MatchPanel({
  matches,
  audioUrl,
  onConfirm,
  onDiscard,
  busy,
  localSpecies,
}: MatchPanelProps) {
  const { confident, weak } = useMemo(() => {
    const confident: Match[] = [];
    const weak: Match[] = [];
    for (const m of matches) {
      const threshold =
        localSpecies && localSpecies.has(m.scientificName)
          ? LOCAL_THRESHOLD
          : EXOTIC_THRESHOLD;
      (m.confidence >= threshold ? confident : weak).push(m);
    }
    return { confident, weak };
  }, [matches, localSpecies]);

  // Default-check confident matches, leave low-confidence ones unchecked.
  // If everything is below threshold, default-check the top match so the
  // user has something to confirm.
  const initial = useMemo(() => {
    const set = new Set(confident.map((m) => m.scientificName));
    if (set.size === 0 && matches[0]) set.add(matches[0].scientificName);
    return set;
  }, [confident, matches]);

  const [checked, setChecked] = useState<Set<string>>(initial);

  if (matches.length === 0) {
    return (
      <div className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-5 space-y-4 text-center">
        <h2 className="text-lg font-semibold">No bird detected</h2>
        <p className="text-sm text-foreground/70">
          BirdNET couldn&rsquo;t pick out a species. Try recording closer to
          the bird, or in a quieter spot.
        </p>
        <audio src={audioUrl} controls className="w-full" />
        <button
          type="button"
          onClick={onDiscard}
          className="w-full rounded-full bg-leaf text-white font-medium py-3"
        >
          Try again
        </button>
      </div>
    );
  }

  const toggle = (sci: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(sci)) next.delete(sci);
      else next.add(sci);
      return next;
    });

  const selected = matches.filter((m) => checked.has(m.scientificName));
  const buttonLabel = busy
    ? "Saving…"
    : selected.length === 0
      ? "Pick at least one"
      : selected.length === 1
        ? "Add to collection"
        : `Add ${selected.length} birds to collection`;

  return (
    <div className="rounded-2xl bg-white/25 dark:bg-white/10 backdrop-blur-2xl border border-white/50 dark:border-white/20 shadow-xl shadow-black/10 p-5 space-y-4">
      <div>
        <p className="text-xs uppercase tracking-wide text-foreground/60">
          {confident.length > 1
            ? `${confident.length} birds heard`
            : "We heard…"}
        </p>
        <h2 className="text-lg font-semibold leading-tight">
          Pick the ones you want to keep
        </h2>
      </div>

      <audio src={audioUrl} controls className="w-full" />

      <ul className="space-y-2">
        {confident.map((m) => (
          <MatchRow
            key={m.scientificName}
            match={m}
            checked={checked.has(m.scientificName)}
            onToggle={() => toggle(m.scientificName)}
          />
        ))}
      </ul>

      {weak.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-foreground/60 select-none">
            Less certain ({weak.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {weak.map((m) => (
              <MatchRow
                key={m.scientificName}
                match={m}
                checked={checked.has(m.scientificName)}
                onToggle={() => toggle(m.scientificName)}
                muted
              />
            ))}
          </ul>
        </details>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onConfirm(selected)}
          disabled={busy || selected.length === 0}
          className="flex-1 rounded-full bg-leaf text-white font-medium py-3 disabled:opacity-60"
        >
          {buttonLabel}
        </button>
        <button
          type="button"
          onClick={onDiscard}
          disabled={busy}
          className="rounded-full bg-surface-muted text-foreground/80 font-medium px-4"
        >
          Discard
        </button>
      </div>
    </div>
  );
}

function MatchRow({
  match,
  checked,
  onToggle,
  muted,
}: {
  match: Match;
  checked: boolean;
  onToggle: () => void;
  muted?: boolean;
}) {
  return (
    <li>
      <label
        className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer ${
          checked
            ? "border-leaf/60 bg-leaf/10"
            : "border-white/30 bg-white/10 dark:bg-white/5"
        } ${muted ? "opacity-80" : ""}`}
      >
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="h-5 w-5 accent-[var(--leaf)]"
        />
        <div className="flex-1 min-w-0">
          <p className="font-medium leading-tight truncate">
            {match.commonName}
          </p>
          <p className="italic text-xs text-foreground/55 truncate">
            {match.scientificName}
          </p>
        </div>
        <span className="font-mono text-sm tabular-nums text-foreground/70">
          {(match.confidence * 100).toFixed(0)}%
        </span>
      </label>
    </li>
  );
}
