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

        {/* back petals — depth */}
        <g fill="url(#claude-back)">
          {Array.from({ length: 8 }).map((_, i) => (
            <path
              key={`b-${i}`}
              d="M50 4 C45 22.5 45 33.5 50 44 C55 33.5 55 22.5 50 4 Z"
              transform={`rotate(${i * 45} 50 50) translate(0 2.4)`}
              opacity="0.75"
            />
          ))}
        </g>

        {/* main petals */}
        <g fill="url(#claude-g)">
          {Array.from({ length: 8 }).map((_, i) => (
            <path
              key={i}
              d="M50 4 C44.6 21.5 44.6 32.5 50 43.5 C55.4 32.5 55.4 21.5 50 4 Z"
              transform={`rotate(${i * 45} 50 50)`}
            />
          ))}
        </g>

        {/* inner petal sheen */}
        <g opacity="0.5" fill="#ffffff">
          {Array.from({ length: 8 }).map((_, i) => (
            <path
              key={`s-${i}`}
              d="M50 12 C46.4 24 46.4 32 50 40.5 C47 32 47 24 50 12 Z"
              transform={`rotate(${i * 45} 50 50)`}
            />
          ))}
        </g>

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
