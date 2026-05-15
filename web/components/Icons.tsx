import type { SVGProps } from "react";

/**
 * Thin-line icon set used across plumes. All icons share a 24×24 viewBox,
 * stroke-only paths with currentColor, and a 1.5px stroke width — sized via
 * className (e.g. `w-6 h-6` for nav, `w-20 h-20` for the record button).
 */

type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      {...props}
    >
      {children}
    </svg>
  );
}

export function MicIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5.5 11.5v.5a6.5 6.5 0 0 0 13 0v-.5" />
      <path d="M12 18.5v3" />
      <path d="M8.5 21.5h7" />
    </Svg>
  );
}

export function StopIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" />
    </Svg>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
    </Svg>
  );
}

// Bird — from public/bird.svg, adapted to currentColor
export function BirdIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M11.564 15.048V24.0418M13.6828 24.0418V13.9531" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M16.0531 2.15625C15.9894 2.678 15.7563 3.85149 15.1431 4.41289L20.3811 7.68581L16.0531 2.15625Z" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.8989 4.51958C17.0619 2.8418 15.7733 1.10729 14.573 1.00406C12.5827 0.909782 12.2416 2.47743 12.4393 3.45123L13.1691 7.7364C11.6539 6.94992 7.78812 9.64619 7.07453 10.2079C5.77279 11.3371 2.80126 15.4429 3.14287 19.0704C3.15549 20.8239 4.17519 19.7596 4.30024 19.0971C4.33771 18.9077 4.98385 17.6573 5.27299 17.7685C5.7578 17.9857 5.16136 18.5542 5.7645 18.6785C6.45364 18.8005 8.16839 16.8429 8.77785 16.4662C10.0113 15.8212 12.9991 14.2562 13.5194 14.0099C15.2925 13.1178 17.1532 10.3274 16.397 8.09516L14.8989 4.51958Z" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// Binoculars — from public/binocular.svg (new version), adapted to currentColor
export function BinocularsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9.23217 16.28V5.61234C9.23264 4.91967 8.9485 4.2552 8.44229 3.76524C7.93608 3.27528 7.24932 3 6.5332 3C5.30298 3.00029 4.2282 3.8042 3.9184 4.95579L1.12988 15.3671" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8.02873 13.531C9.20875 14.6698 9.56288 16.3842 8.92586 17.8742C8.28883 19.3641 6.78623 20.3359 5.11932 20.3359C3.45241 20.3359 1.94981 19.3641 1.31278 17.8742C0.675758 16.3842 1.02989 14.6698 2.20991 13.531C3.8178 11.9793 6.42084 11.9793 8.02873 13.531" />
      <path d="M22.3704 15.3671L19.5818 4.95579C19.272 3.8042 18.1973 3.00029 16.967 3C16.2509 3 15.5642 3.27528 15.0579 3.76524C14.5517 4.2552 14.2676 4.91967 14.2681 5.61234V16.28" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M15.4717 13.5297C16.6491 12.3883 18.4216 12.0457 19.9619 12.6619C21.5023 13.2781 22.507 14.7315 22.507 16.3438C22.507 17.9562 21.5023 19.4096 19.9619 20.0258C18.4216 20.6419 16.6491 20.2994 15.4717 19.158C13.8675 17.6027 13.8675 15.0849 15.4717 13.5297" />
      <path d="M9.2334 7.33203H14.266" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9.2334 14.2607H14.266" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function PinIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 2C8.686 2 6 4.686 6 8c0 5.25 6 14 6 14s6-8.75 6-14c0-3.314-2.686-6-6-6Z" />
      <circle cx="12" cy="8" r="2" />
    </Svg>
  );
}

export function UserIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </Svg>
  );
}

export function ShareIcon(props: IconProps) {
  return (
    <Svg {...props}>
      {/* arrow */}
      <path d="M9 6 12 3l3 3" />
      <path d="M12 3v10" />
      {/* tray */}
      <path d="M8 9H5a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-3" />
    </Svg>
  );
}

/** Shared path data for the filled lock icon (24×24 viewBox). */
export const LOCK_ICON_PATH =
  "M12 3a5 5 0 0 1 5 5v1h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h1V8a5 5 0 0 1 5-5Zm0 2a3 3 0 0 0-3 3v1h6V8a3 3 0 0 0-3-3Z";

export function LockIcon(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden
      {...props}
    >
      <path d={LOCK_ICON_PATH} />
    </svg>
  );
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m15 18-6-6 6-6" />
    </Svg>
  );
}

export function SignOutIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </Svg>
  );
}

export function BadgeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <polygon points="12,3 19.8,7.5 19.8,16.5 12,21 4.2,16.5 4.2,7.5" />
      <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
    </Svg>
  );
}
