/**
 * Code Studio mark — soft-glared terminal glyph:
 * dark rounded square + gradient `</>` brackets + a warm amber dot.
 */
export default function CodeStudioLogo({ size = 24, className = '' }: { size?: number; className?: string }) {
  const id = 'cs-' + Math.random().toString(36).slice(2, 7);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={className}
      aria-hidden
      role="img"
      aria-label="Code Studio"
    >
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1e1e24" />
          <stop offset="1" stopColor="#0c0b0f" />
        </linearGradient>
        <linearGradient id={`${id}-br`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffb347" />
          <stop offset="1" stopColor="#ff6a00" />
        </linearGradient>
      </defs>
      <rect x="1.5" y="1.5" width="45" height="45" rx="12" fill={`url(#${id}-bg)`} stroke="rgba(255,255,255,0.14)" strokeWidth="1.4" />
      <path d="M15 16 L9 24 L15 32" fill="none" stroke={`url(#${id}-br)`} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M33 16 L39 24 L33 32" fill="none" stroke={`url(#${id}-br)`} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="24" r="2.6" fill="#ffb347" />
    </svg>
  );
}
