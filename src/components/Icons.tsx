import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

export function LogoMark(props: IconProps) {
  return (
    <svg viewBox="0 0 28 28" width={24} height={24} aria-hidden="true" {...props}>
      <rect width="28" height="28" rx="7" fill="currentColor" opacity="0.12" />
      <path
        d="M7 20h9V10l-3.5 3.5M16 10l3.5 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlayIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="M6.2 4.3 15.8 10l-9.6 5.7V4.3z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HomeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="M3.5 9.2 10 3.5l6.5 5.7v6.8a1 1 0 0 1-1 1h-3.5v-4.5H8V17H4.5a1 1 0 0 1-1-1V9.2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="M3 3h5v5H3zm9 0h5v5h-5zM3 12h5v5H3zm9 0h5v5h-5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HelpIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M7.9 7.8a2.2 2.2 0 0 1 4.2.7c0 1.4-2.1 1.7-2.1 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="10" cy="14.2" r="1" fill="currentColor" />
    </svg>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <circle cx="10" cy="10" r="2.75" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M10 2.5v1.8M10 15.7v1.8M4.7 4.7l1.3 1.3M14 14l1.3 1.3M2.5 10h1.8M15.7 10h1.8M4.7 15.3 6 14M14 6l1.3-1.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={16} height={16} aria-hidden="true" {...props}>
      <path
        d="M5 5l10 10M15 5 5 15"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function UndoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="M7 6H3.5v3.5M4 6.5A6.5 6.5 0 1 1 5.6 14.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HintIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="M10 2.5a5 5 0 0 0-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 0 0-3-9zM8 16h4M8.5 18h3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RestartIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="M16 5.5V9h-3.5M15.4 8.5A6 6 0 1 0 15.8 12"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ZoomInIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={16} height={16} aria-hidden="true" {...props}>
      <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M9 6.5v5M6.5 9h5M13.2 13.2 17 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ZoomOutIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 20 20" width={16} height={16} aria-hidden="true" {...props}>
      <circle cx="9" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M6.5 9h5M13.2 13.2 17 17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HeartIcon({ filled, ...props }: IconProps & { filled: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={16} height={16} aria-hidden="true" {...props}>
      <path
        d="M10 17s-6.5-4.1-6.5-8.7A3.8 3.8 0 0 1 10 5.7a3.8 3.8 0 0 1 6.5 2.6C16.5 12.9 10 17 10 17z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StarIcon({ filled, ...props }: IconProps & { filled: boolean }) {
  return (
    <svg viewBox="0 0 20 20" width={18} height={18} aria-hidden="true" {...props}>
      <path
        d="m10 2.5 2.3 4.7 5.2.7-3.8 3.6.9 5.2-4.6-2.4-4.6 2.4.9-5.2L2.5 7.9l5.2-.7z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}
