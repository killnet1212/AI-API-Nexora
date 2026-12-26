import { useRef, type CSSProperties } from 'react';

/* ------------------------------------------------------------------
   Metallic N mark — rounded silver ribbon + orange right pillar
------------------------------------------------------------------ */
const N_LEFT =
  'M8 92 L8 22 C8 13 13 8 22 8 L28 8 C34 8 39 11 44 18 L70 53 L70 61 L38 23 L38 80 C38 88 34 92 26 92 Z';
const N_RIGHT =
  'M70 8 L82 8 C91 8 96 13 96 22 L96 78 C96 87 91 92 82 92 L76 92 C72 92 70 89 70 84 Z';
const N_PATH = `${N_LEFT} ${N_RIGHT}`;

export function LogoMark({ size = 40, style }: { size?: number; style?: CSSProperties }) {
  const id = 'lm';
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={style} aria-label="Nexora">
      <defs>
        <linearGradient id={`${id}-silver`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#c9c9d2" />
          <stop offset="1" stopColor="#7e7e8a" />
        </linearGradient>
        <linearGradient id={`${id}-orange`} x1="0" y1="0" x2="0.7" y2="1">
          <stop offset="0" stopColor="#ffb347" />
          <stop offset="0.5" stopColor="#ff8a1e" />
          <stop offset="1" stopColor="#f06400" />
        </linearGradient>
        <linearGradient id={`${id}-shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={N_PATH} fill={`url(#${id}-silver)`} />
      <path d={N_RIGHT} fill={`url(#${id}-orange)`} />
      <path d="M8 22 C8 13 13 8 22 8 L28 8 C31 8 34 9 37 12 L20 29 C15 34 13 39 13 46 L8 46 Z" fill={`url(#${id}-shine)`} opacity="0.9" />
      <path d="M70 8 L82 8 C91 8 96 13 96 22 L96 30 L70 30 Z" fill="#ffffff" opacity="0.35" />
    </svg>
  );
}

/* ------------------------------------------------------------------
   Assistant avatar — glowing orange orb with the metallic N.
------------------------------------------------------------------ */
export function LogoAvatar({ size = 34 }: { size?: number }) {
  const id = 'avatar-n';
  const s = size;
  const inner = Math.round(s * 0.58);
  return (
    <span
      className="inline-grid place-items-center flex-none rounded-full"
      style={{
        width: s,
        height: s,
        background:
          'radial-gradient(circle at 32% 26%, #ffc06a 0%, #ff942e 42%, #ee6a05 76%, #c74a00 100%)',
        boxShadow:
          '0 4px 16px -4px rgba(255,122,26,0.85), inset 0 1px 2px rgba(255,255,255,0.6), inset 0 -3px 6px rgba(90,30,0,0.45)',
        border: '1px solid rgba(255,190,120,0.55)',
      }}
      role="img"
      aria-label="Nexora AI"
    >
      <svg width={inner} height={inner} viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id={`${id}-s`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.45" stopColor="#f2e3cd" />
            <stop offset="1" stopColor="#d9b78a" />
          </linearGradient>
        </defs>
        <path d={N_LEFT} fill={`url(#${id}-s)`} />
        <path d={N_RIGHT} fill="#f4e6d3" opacity="0.94" />
        <path d="M70 8 L82 8 C91 8 96 13 96 22 L96 30 L70 30 Z" fill="#ffffff" opacity="0.55" />
      </svg>
    </span>
  );
}

/* ------------------------------------------------------------------
   Hero 3D logo — refined metallic N + ambient glow + orbit rings.
   Mouse parallax rotates the whole assembly in 3D space.
   Static ambient glow (no pulse) — orbit rings keep rotating.
------------------------------------------------------------------ */
export function Logo3D({
  size = 260,
  withOrbit = true,
  className = '',
  image,
  imageHeight,
  orbitCompact = false,
  stretchImage = false,
}: {
  size?: number;
  withOrbit?: boolean;
  className?: string;
  image?: string;
  imageHeight?: number;
  orbitCompact?: boolean;
  stretchImage?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const onMove = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-py * 16).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(px * 20).toFixed(2)}deg`);
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  const g = 'n3d';
  const depth = 9;

  return (
    <div
      className={`nx-logo3d-wrap ${className}`}
      style={{ width: size, height: image ? (imageHeight ?? size) : size, position: 'relative' }}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      {/* ambient glow (static) */}
      <div
        style={{
          position: 'absolute',
          inset: '6%',
          background:
            'radial-gradient(circle at 50% 55%, rgba(255,122,26,0.40), rgba(255,122,26,0.11) 46%, transparent 68%)',
          filter: 'blur(26px)',
          pointerEvents: 'none',
        }}
      />
      {/* orbit rings — the only rotating layer */}
      {withOrbit && (
        <svg
          viewBox="0 0 200 200"
          preserveAspectRatio={image && !orbitCompact ? 'none' : 'xMidYMid meet'}
          className="hero-orbit"
          style={{
            position: 'absolute',
            ...(image && !orbitCompact
              ? { left: '-50%', top: '-25%', width: '196%', height: '144%' }
              : { inset: '-7%', width: '114%', height: '114%' }),
            pointerEvents: 'none',
          }}
        >
          <defs>
            <linearGradient id={`${g}-orbit`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff8a1e" stopOpacity="0" />
              <stop offset="0.35" stopColor="#ff8a1e" stopOpacity="0.9" />
              <stop offset="0.65" stopColor="#ffd7a1" stopOpacity="1" />
              <stop offset="1" stopColor="#ff6a00" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <ellipse
            cx="100"
            cy="100"
            rx="92"
            ry="58"
            fill="none"
            stroke={`url(#${g}-orbit)`}
            strokeWidth="2.4"
            transform="rotate(-24 100 100)"
            style={{ filter: 'drop-shadow(0 0 6px rgba(255,138,30,0.9))' }}
          />
          {!image && (
            <ellipse
              cx="100"
              cy="100"
              rx="78"
              ry="45"
              fill="none"
              stroke="rgba(255,138,30,0.35)"
              strokeWidth="1.1"
              transform="rotate(38 100 100)"
            />
          )}
        </svg>
      )}

      {/* extruded logo */}
      <div
        ref={ref}
        className="nx-logo3d"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          transform: 'rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))',
          transition: 'transform 0.16s ease-out',
        }}
      >
        {image ? (
          <img
            src={image}
            alt="Nexora"
            draggable={false}
            style={{
              width: '100%',
              height: stretchImage ? '64%' : '100%',
              objectFit: stretchImage ? 'fill' : 'contain',
              filter: 'drop-shadow(0 26px 34px rgba(0,0,0,0.65))',
            }}
          />
        ) : (
          <svg
            viewBox="-6 -6 112 112"
            width={size * 0.92}
            height={size * 0.92}
            style={{ overflow: 'visible', filter: 'drop-shadow(0 30px 40px rgba(0,0,0,0.7))' }}
          >
            <defs>
              <linearGradient id={`${g}-s`} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#ffffff" />
                <stop offset="0.38" stopColor="#e8e8ee" />
                <stop offset="0.65" stopColor="#b0b0bc" />
                <stop offset="1" stopColor="#77778a" />
              </linearGradient>
              <linearGradient id={`${g}-o`} x1="0.1" y1="0" x2="0.9" y2="1">
                <stop offset="0" stopColor="#ffd594" />
                <stop offset="0.3" stopColor="#ffa348" />
                <stop offset="0.75" stopColor="#ff7a00" />
                <stop offset="1" stopColor="#e85d00" />
              </linearGradient>
              <linearGradient id={`${g}-side`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#46464f" />
                <stop offset="1" stopColor="#101014" />
              </linearGradient>
              <linearGradient id={`${g}-spec`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.92" />
                <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* extrusion layers (depth) */}
            {Array.from({ length: depth }).map((_, i) => (
              <g key={i} transform={`translate(${(depth - i) * 0.9} ${(depth - i) * 1.35})`}>
                <path d={N_PATH} fill={`url(#${g}-side)`} opacity={0.92 - i * 0.09} />
              </g>
            ))}

            {/* face */}
            <path d={N_PATH} fill={`url(#${g}-s)`} />
            <path d={N_RIGHT} fill={`url(#${g}-o)`} />

            {/* top bevel highlights */}
            <path d="M8 22 C8 13 13 8 22 8 L28 8 C31 8 34 9 37 12 L20 29 C15 34 13 39 13 46 L8 46 Z" fill={`url(#${g}-spec)`} />
            <path d="M70 8 L82 8 C91 8 96 13 96 22 L96 30 L70 30 Z" fill="#ffffff" opacity="0.5" />
            {/* diagonal sheen across the silver ribbon */}
            <path d="M38 23 L70 61 L70 66 L38 28 Z" fill="#ffffff" opacity="0.26" />
            {/* bottom inner shadow edge */}
            <path d="M38 80 C38 88 34 92 26 92 L22 92 C31 92 34 87 34 80 L34 48 Z" fill="#000000" opacity="0.2" />
          </svg>
        )}
      </div>
    </div>
  );
}

/** Compact wordmark used in the sidebar */
export function Wordmark() {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <LogoMark size={38} style={{ filter: 'drop-shadow(0 4px 10px rgba(255,122,26,0.35))' }} />
      <div className="min-w-0 leading-none">
        <div className="text-[17.5px] font-extrabold tracking-tight text-white">Nexora AI</div>
        <div className="text-[10.5px] text-[#6e6e78] mt-1.5 tracking-[0.01em]">
          Ultimate AI Platform
        </div>
      </div>
    </div>
  );
}
