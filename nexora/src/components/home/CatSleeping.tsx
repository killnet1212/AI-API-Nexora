/**
 * CatSleeping — живая спящая кошка поверх виджета.
 * Inline SVG с дыханием, взмахами хвоста, Zz и светящимся пузырём с лампочкой.
 */
export default function CatSleeping({
  size = 250,
  className = '',
  withBubble = true,
}: {
  size?: number;
  className?: string;
  withBubble?: boolean;
}) {
  const uid = `cat-${Math.random().toString(36).slice(2, 7)}`;
  return (
    <div className={className} style={{ width: size, pointerEvents: 'none' }} aria-hidden>
      <svg viewBox="0 0 260 168" width="100%" style={{ overflow: 'visible', display: 'block' }}>
        <defs>
          <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0" stopColor="#45454f" />
            <stop offset="0.5" stopColor="#2c2c34" />
            <stop offset="1" stopColor="#1a1a21" />
          </linearGradient>
          <linearGradient id={`${uid}-belly`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3d3d47" />
            <stop offset="1" stopColor="#24242c" />
          </linearGradient>
          <linearGradient id={`${uid}-back`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ff8a1e" stopOpacity="0" />
            <stop offset="0.55" stopColor="#ff8a1e" stopOpacity="0.85" />
            <stop offset="1" stopColor="#ffb347" stopOpacity="0.15" />
          </linearGradient>
          <radialGradient id={`${uid}-glow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="rgba(139,92,246,0.5)" />
            <stop offset="0.6" stopColor="rgba(139,92,246,0.15)" />
            <stop offset="1" stopColor="rgba(139,92,246,0)" />
          </radialGradient>
          <radialGradient id={`${uid}-bulb`} cx="0.5" cy="0.4" r="0.55">
            <stop offset="0" stopColor="#fff3c4" />
            <stop offset="0.45" stopColor="#ffcf6e" />
            <stop offset="1" stopColor="rgba(255,150,30,0.25)" />
          </radialGradient>
        </defs>

        {/* glow under cat */}
        <ellipse className="nx-cat-glow" cx="118" cy="142" rx="98" ry="13" fill={`url(#${uid}-glow)`} />

        {/* body */}
        <path
          className="nx-cat-body"
          d="M46 118 C40 96 48 74 76 66 C96 60 126 59 152 65 C194 74 214 92 208 110 C204 126 182 133 146 132 C106 131 52 131 46 118 Z"
          fill={`url(#${uid}-body)`}
          stroke="rgba(255,255,255,0.07)"
          strokeWidth="1.4"
        />
        {/* rim light along the back */}
        <path
          d="M76 66 C100 59 150 59 152 65 C180 70 200 82 205 100"
          fill="none"
          stroke={`url(#${uid}-back)`}
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.85"
        />
        {/* belly */}
        <path
          className="nx-cat-belly"
          d="M76 128 C78 104 100 88 128 86 C156 85 180 100 178 118 C176 129 154 134 124 133 C98 132 78 132 76 128 Z"
          fill={`url(#${uid}-belly)`}
          opacity="0.8"
        />
        {/* haunch stripes */}
        <path d="M168 86 C178 92 182 104 176 116" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="3" strokeLinecap="round" />
        <path d="M148 80 C156 88 160 100 156 112" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth="3" strokeLinecap="round" />

        {/* front leg */}
        <path d="M62 112 C58 102 60 90 70 86 C84 82 96 86 96 96 C96 106 86 112 74 112 Z" fill="#28282f" stroke="rgba(255,255,255,0.06)" strokeWidth="1.2" />
        <path d="M74 128 L74 118" stroke="rgba(0,0,0,0.35)" strokeWidth="1.6" strokeLinecap="round" />

        {/* head */}
        <g className="nx-cat-head">
          <ellipse cx="56" cy="72" rx="27" ry="22" fill={`url(#${uid}-body)`} stroke="rgba(255,255,255,0.07)" strokeWidth="1.2" />
          {/* ears */}
          <path d="M32 52 L26 24 L50 42 Z" fill="#4a4a56" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M34 48 L31 32 L45 42 Z" fill="#ff8a1e" opacity="0.7" />
          <path d="M82 46 L86 18 L64 40 Z" fill="#4a4a56" stroke="rgba(255,255,255,0.1)" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M80 42 L81 27 L70 38 Z" fill="#ff8a1e" opacity="0.7" />
          {/* closed eyes */}
          <path d="M40 68 q6 5.5 12 0" fill="none" stroke="#0c0c10" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M64 68 q6 5.5 12 0" fill="none" stroke="#0c0c10" strokeWidth="2.6" strokeLinecap="round" />
          {/* nose (tiny amber) + mouth */}
          <path d="M54 76 l3.4 3.4 l-3.4 3.4 z" fill="#ff8a1e" stroke="rgba(0,0,0,0.35)" strokeWidth="1" strokeLinejoin="round" />
          <path d="M57 83 q0 3 -3.5 3.5 M57 83 q0 3 3.5 3.5" fill="none" stroke="#0c0c10" strokeWidth="1.8" strokeLinecap="round" />
          {/* muzzle hint */}
          <ellipse cx="54" cy="86" rx="11" ry="5.5" fill="rgba(255,255,255,0.05)" />
          {/* whiskers */}
          <path d="M40 78 L12 73" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M40 84 L14 89" stroke="rgba(255,255,255,0.34)" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M72 78 L102 73" stroke="rgba(255,255,255,0.4)" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M72 84 L100 89" stroke="rgba(255,255,255,0.34)" strokeWidth="1.5" strokeLinecap="round" />
        </g>

        {/* tail */}
        <path
          className="nx-cat-tail"
          d="M196 122 C216 128 238 118 232 100 C230 92 222 88 218 86"
          fill="none"
          stroke="#2b2b33"
          strokeWidth="13"
          strokeLinecap="round"
        />
        <path d="M196 122 C216 128 238 118 232 100 C230 92 222 88 218 86" fill="none" stroke="rgba(255,138,30,0.45)" strokeWidth="3" strokeLinecap="round" />

        {/* Zz */}
        <text className="nx-cat-zz nx-cat-zz-1" x="92" y="24" fill="#c4b5fd" fontSize="21" fontWeight="800" fontFamily="inherit">z</text>
        <text className="nx-cat-zz nx-cat-zz-2" x="118" y="14" fill="#c4b5fd" fontSize="25" fontWeight="800" fontFamily="inherit">z</text>

        {withBubble && (
          <g className="nx-cat-bubble">
            <circle cx="104" cy="52" r="3.4" fill="rgba(255,255,255,0.25)" />
            <circle cx="118" cy="42" r="6" fill="rgba(255,255,255,0.25)" />
            <circle cx="132" cy="22" r="19" fill="rgba(28,22,54,0.9)" stroke="rgba(196,181,253,0.55)" strokeWidth="1.6" />
            <g className="nx-cat-bulb">
              <path d="M132 8.5 C137.5 8.5 141 12.5 141 17.5 C141 22 136.5 24.5 136.5 29 L127.5 29 C127.5 24.5 123 22 123 17.5 C123 12.5 126.5 8.5 132 8.5 Z" fill={`url(#${uid}-bulb)`} stroke="rgba(255,179,71,0.85)" strokeWidth="1.2" />
              <rect x="128.5" y="30.5" width="7" height="3.6" rx="1.4" fill="#ffb347" />
              <path d="M130 35 l3.5 0" stroke="#ffb347" strokeWidth="1.5" strokeLinecap="round" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
