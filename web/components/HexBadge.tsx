import type { BadgeDef } from "@/lib/badges";

export const BADGE_SVGS: Partial<Record<string, string>> = {
  "first-bird": "/badges/first-feathers.svg",
  "five-species": "/badges/apprentice-birder.svg",
};

const ROOT_3 = Math.sqrt(3);

export function hexPts(cx: number, cy: number, r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return `${(cx + r * Math.cos(a)).toFixed(3)},${(cy + r * Math.sin(a)).toFixed(3)}`;
  }).join(" ");
}

export function HexBadge({
  badge,
  earned,
  R = 48,
  idPrefix = "hc",
  showTitle = true,
  onClick,
}: {
  badge: BadgeDef;
  earned: boolean;
  R?: number;
  idPrefix?: string;
  showTitle?: boolean;
  onClick?: () => void;
}) {
  const W = R * ROOT_3;
  const H = R * 2;
  const cx = W / 2;
  const cy = H / 2;
  const outerApothem = (R * ROOT_3) / 2;
  const innerR = ((outerApothem - 5) * 2) / ROOT_3;
  const outer = hexPts(cx, cy, R);
  const inner = hexPts(cx, cy, innerR);
  const clipId = `${idPrefix}-${badge.id}`;
  const svgSrc = BADGE_SVGS[badge.id];
  const outlineColor = "#7a4a1e";
  const contentBg = earned ? "rgba(245,158,11,0.85)" : "rgba(255,255,255,0.15)";

  return (
    <li
      className={`flex flex-col items-center gap-2${onClick ? " cursor-pointer" : ""}`}
      title={badge.description}
      onClick={onClick}
      role={onClick ? "button" : undefined}
    >
      <div className={earned ? "" : "opacity-35 grayscale"}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <clipPath id={clipId}>
              <polygon points={inner} />
            </clipPath>
          </defs>
          <polygon points={outer} fill={outlineColor} />
          <polygon points={inner} fill={contentBg} />
          {svgSrc ? (
            <image
              href={svgSrc}
              x={0}
              y={0}
              width={W}
              height={H}
              clipPath={`url(#${clipId})`}
              preserveAspectRatio="xMidYMid slice"
            />
          ) : (
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={20}
              clipPath={`url(#${clipId})`}
            >
              {badge.emoji}
            </text>
          )}
        </svg>
      </div>
      {showTitle && (
        <p className="text-xs text-center font-medium leading-tight">
          {badge.title}
        </p>
      )}
    </li>
  );
}
