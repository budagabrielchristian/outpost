export function LogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="1" y="1" width="10" height="10" rx="2.5" fill="currentColor" opacity="0.9" />
      <rect x="13" y="1" width="10" height="10" rx="2.5" fill="currentColor" opacity="0.25" />
      <rect x="1" y="13" width="10" height="10" rx="2.5" fill="currentColor" opacity="0.25" />
      <rect x="13" y="13" width="10" height="10" rx="2.5" fill="var(--accent)" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5 text-text">
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight">Boardside</span>
    </span>
  );
}
