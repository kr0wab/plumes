import type { BadgeDef } from "@/lib/badges";

export const BADGE_SVGS: Partial<Record<string, string>> = {
  "first_feathers":    "/badges/first-feathers.svg",
  "apprentice":        "/badges/apprentice-birder.svg",
  "field_naturalist":  "/badges/field-naturalist.svg",
  "half_the_sky":      "/badges/half-the-sky.svg",
  "centurion":         "/badges/centurion.svg",
  "world_lister":      "/badges/world-lister.svg",
  "the_sibley":        "/badges/john-james-audubon.svg",
  "lucky_ear":         "/badges/lucky-ear.svg",
  "eagle_eye":         "/badges/eagle-eye.svg",
  "legend_whisperer":  "/badges/legend-whisperer.svg",
  "double_rare":       "/badges/double-rare.svg",
  "crystal_clear":     "/badges/crystal-clear.svg",
  "on_a_roll":         "/badges/on-a-roll.svg",
  "night_owl":         "/badges/night-owl.svg",
  "early_bird":        "/badges/early-bird.svg",
  "birding_abroad":    "/badges/birding-abroad.svg",
  "good_boy":          "/badges/good-boy.svg",
  "wrong_app":         "/badges/wrong-app.svg",
  "me_at_the_zoo":     "/badges/me-at-the-zoo.svg",
  "nevermore":         "/badges/nevermore.svg",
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
  const outlineColor = earned ? "#7a4a1e" : "rgba(255,255,255,0.2)";
  const contentBg = earned ? "rgba(245,158,11,0.85)" : "rgba(255,255,255,0.08)";
  const lockSize = R * 0.45;
  const lockStroke = Math.max(1, R * 0.06);

  return (
    <li
      className={`flex flex-col items-center gap-2${onClick ? " cursor-pointer" : ""}`}
      title={badge.description}
      onClick={onClick}
      role={onClick ? "button" : undefined}
    >
      <div>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
          <defs>
            <clipPath id={clipId}>
              <polygon points={inner} />
            </clipPath>
          </defs>
          <polygon points={outer} fill={outlineColor} />
          <polygon points={inner} fill={contentBg} />
          {earned ? (
            svgSrc ? (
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
                fontSize={R * 0.42}
                clipPath={`url(#${clipId})`}
              >
                {badge.emoji}
              </text>
            )
          ) : (
            // Lock icon — shackle + body
            <g
              transform={`translate(${cx - lockSize / 2}, ${cy - lockSize * 0.56})`}
              stroke="rgba(255,255,255,0.35)"
              strokeWidth={lockStroke}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            >
              {/* shackle */}
              <path d={`M ${lockSize * 0.28} ${lockSize * 0.42} V ${lockSize * 0.22} a ${lockSize * 0.22} ${lockSize * 0.22} 0 0 1 ${lockSize * 0.44} 0 v ${lockSize * 0.2}`} />
              {/* body */}
              <rect x={0} y={lockSize * 0.42} width={lockSize} height={lockSize * 0.58} rx={lockSize * 0.1} fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.35)" strokeWidth={lockStroke} />
              {/* keyhole */}
              <circle cx={lockSize * 0.5} cy={lockSize * 0.72} r={lockSize * 0.1} fill="rgba(255,255,255,0.35)" stroke="none" />
            </g>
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
