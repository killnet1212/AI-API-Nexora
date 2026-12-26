/**
 * ClaudeMark — логотип Claude на бренд-дизайн сайта: солнечная оранжевая звезда.
 * 8 глубоких лепестков с градиентом, яркий центр с сиянием — статично.
 * Опционально показывает слово "Claude" (serif) правее звезды.
 */
export default function ClaudeMark({
  size = 300,
  className = '',
  label = true,
}: {
  size?: number;
  className?: string;
  label?: boolean;
}) {
  return (
    <div
      className={`relative shrink-0 select-none pointer-events-none ${className}`}
      style={{ width: label ? size + size * 0.78 : size, height: size }}
      aria-label="Claude"
      role="img"
    >
      {/* ambient glow (static, behind the sun) */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: size,
          height: size,
          background:
            'radial-gradient(circle at 50% 50%, rgba(255,158,60,0.42), rgba(255,158,60,0.12) 50%, transparent 74%)',
          filter: 'blur(26px)',
          pointerEvents: 'none',
        }}
      />
      <svg
        viewBox="0 0 100 100"
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: size,
          height: size,
          overflow: 'visible',
          filter: 'drop-shadow(0 18px 34px rgba(0,0,0,0.55))',
        }}
      >
        <defs>
          <linearGradient id="claude-back" x1="0.5" y1="0" x2="0.5" y2="1">
            <stop offset="0" stopColor="#e07a1e" />
            <stop offset="1" stopColor="#8f3c00" />
          </linearGradient>
          <linearGradient id="claude-g" x1="0.2" y1="0" x2="0.8" y2="1">
            <stop offset="0" stopColor="#ffe8b0" />
            <stop offset="0.35" stopColor="#ffb347" />
            <stop offset="0.7" stopColor="#ff8a1e" />
            <stop offset="1" stopColor="#e85d00" />
          </linearGradient>
          <linearGradient id="claude-core" x1="0.32" y1="0.28" x2="0.62" y2="0.9">
            <stop offset="0" stopColor="#fff8ec" />
            <stop offset="0.48" stopColor="#ffd9a3" />
            <stop offset="1" stopColor="#ff9026" />
          </linearGradient>
          <radialGradient id="claude-shine" cx="0.36" cy="0.3" r="0.62">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* 10 crisp rays, alternating length */}
        {[47, 37, 44, 35, 46, 34, 43, 36, 45, 37].map((len, i) => {
          const a = i * 36;
          const w = len > 40 ? 2.45 : 2.0;
          const tipX = 50;
          const tipY = 50 - len;
          const d = `M${tipX} ${tipY} C${50 - w - 1.1} ${50 - len * 0.58} ${50 - w * 0.55} ${50 - len * 0.24} 50 ${50 - 3.2} C${50 + w * 0.55} ${50 - len * 0.24} ${50 + w + 1.1} ${50 - len * 0.58} ${tipX} ${tipY} Z`;
          return (
            <g key={i} transform={`rotate(${a} 50 50)`}>
              <path d={d} transform="translate(0 2.2)" fill="url(#claude-back)" opacity="0.72" />
              <path d={d} fill="url(#claude-g)" />
              <path d={d} fill="url(#claude-g)" opacity="0" />
              <path
                d={`M50 ${tipY + 4} C${50 - w * 0.38} ${50 - len * 0.55} ${50 - w * 0.18} ${50 - len * 0.24} 50 ${50 - 5} C${50 + w * 0.18} ${50 - len * 0.24} ${50 + w * 0.38} ${50 - len * 0.55} 50 ${tipY + 4} Z`}
                fill="#fff" opacity="0.55"
              />
            </g>
          );
        })}

        {/* center disc */}
        <circle cx="50" cy="50" r="12.4" fill="#c8540a" opacity="0.85" />
        <circle cx="50" cy="50" r="11.2" fill="url(#claude-core)" />
        <circle cx="50" cy="50" r="5.6" fill="url(#claude-shine)" />
        <circle cx="50" cy="50" r="11.2" fill="none" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.1" />
        <circle cx="50" cy="50" r="2.6" fill="#fffefb" />
      </svg>

      {label && (
        <span
          style={{
            position: 'absolute',
            top: '50%',
            left: size + size * 0.14,
            transform: 'translateY(-50%)',
            whiteSpace: 'nowrap',
            fontFamily: "Georgia, 'Times New Roman', serif",
            fontSize: size * 0.34,
            fontWeight: 500,
            letterSpacing: '0.015em',
            color: '#f2ede6',
            textShadow: '0 2px 18px rgba(0,0,0,0.5)',
          }}
        >
          Claude
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------
   Assistant avatar — glowing orange disc with the Claude sun mark
   (replaces the old orange-N orb).
------------------------------------------------------------------ */
export function ClaudeAvatar({ size = 34 }: { size?: number }) {
  const rays = [50, 25, 10, 5, 2.5];
  const inner = Math.round(size * 0.58);
  return (
    <span
      className="inline-grid place-items-center flex-none rounded-full"
      style={{
        width: size,
        height: size,
        background:
          'radial-gradient(circle at 32% 26%, #ffc06a 0%, #ff942e 42%, #ee6a05 76%, #c74a00 100%)',
        boxShadow:
          '0 4px 16px -4px rgba(255,122,26,0.85), inset 0 1px 2px rgba(255,255,255,0.55), inset 0 -3px 6px rgba(90,30,0,0.4)',
        border: '1px solid rgba(255,190,120,0.55)',
      }}
      role="img"
      aria-label="Claude"
    >
      <svg width={inner} height={inner} viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
        {[47, 37, 44, 35, 46, 34, 43, 36, 45, 37].map((len, i) => {
          const a = i * 36;
          const w = len > 40 ? 2.6 : 2.2;
          const tipX = 50;
          const tipY = 50 - len;
          const d = `M${tipX} ${tipY} C${50 - w - 1.1} ${50 - len * 0.58} ${50 - w * 0.55} ${50 - len * 0.24} 50 ${50 - 3.2} C${50 + w * 0.55} ${50 - len * 0.24} ${50 + w + 1.1} ${50 - len * 0.58} ${tipX} ${tipY} Z`;
          return (
            <g key={i} transform={`rotate(${a} 50 50)`}>
              <path d={d} fill="#fff8ec" opacity="0.96" />
            </g>
          );
        })}
        <circle cx="50" cy="50" r="11.4" fill="#fff8ec" />
        <circle cx="50" cy="50" r="4.4" fill="#ffffff" />
      </svg>
    </span>
  );
}
