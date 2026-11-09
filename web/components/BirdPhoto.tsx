"use client";

import { useState, type ImgHTMLAttributes } from "react";

/**
 * Stable Commons address for a stored upload/thumb.wikimedia.org URL.
 *
 * Image URLs are saved when a bird is caught, but Commons files get renamed
 * (e.g. "…_megarhynchos).jpg" → "…_brachydactyla).jpg") and the old
 * upload.wikimedia.org path then 404s. Special:FilePath follows the rename
 * redirect, so it keeps working for the old file name.
 */
export function commonsFallbackUrl(url: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.hostname !== "upload.wikimedia.org" && parsed.hostname !== "thumb.wikimedia.org") {
    return null;
  }
  // /wikipedia/commons/a/ab/File.jpg
  // /wikipedia/commons/thumb/a/ab/File.jpg/330px-File.jpg
  const match = parsed.pathname.match(/^\/wikipedia\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/);
  if (!match) return null;
  const thumbWidth = parsed.pathname.match(/\/(\d+)px-[^/]+$/)?.[1];
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${match[1]}?width=${thumbWidth ?? 1280}`;
}

type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string };

/** A Wikimedia bird photo that recovers when its stored URL has gone stale. */
export function BirdPhoto({ src, onError, ...rest }: Props) {
  // Keyed by the original src so a new photo starts from its own URL again.
  const [fallbackFor, setFallbackFor] = useState<string | null>(null);
  const fallback = fallbackFor === src ? commonsFallbackUrl(src) : null;

  return (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
    <img
      {...rest}
      src={fallback ?? src}
      onError={(e) => {
        if (fallbackFor !== src && commonsFallbackUrl(src)) setFallbackFor(src);
        onError?.(e);
      }}
    />
  );
}
