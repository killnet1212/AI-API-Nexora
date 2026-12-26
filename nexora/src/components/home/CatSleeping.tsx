/**
 * CatSleeping — живая спящая кошка поверх виджета.
 * Рисуется inline SVG (недоступна как картинка) с пульсацией,
 * взмахами «з» и светящимся пузырём с лампочкой.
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
      <svg viewBox="0 0 240 150" width="100%" style={{ overflow: 'visible', display: 'block' }}>
        <defs>
          <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0" stopColor="#4b4b55" />
            <stop offset="0.55" stopColor="#32323a" />
            <stop offset="1" stopColor="#1b1b20" />
          </linearGradient>
          <linearGradient id={`${uid}-belly`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a3a42" />
            <stop offset="1" stopColor="#23232a" />
          </linearGradient>
          <radialGradient id={`${uid}-tile-glow`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="rgba(139,92,246,0.55)" />
            <stop offset="0.6" stopColor="rgba(139,92,246,0.14)" />
            <stop offset="1" stopColor="rgba(139,92,246,0)" />
          </radialGradient>
          <radialGradient id={`${uid}-bulb`} cx="0.5" cy="0.42" r="0.55">
            <stop offset="0" stopColor="#ffe9a8" />
            <stop offset="0.5" stopColor="#ffb347" />
            <stop offset="1" stopColor="rgba(255,150,30,0.15)" />
          </radialGradient>
          <linearGradient id={`${uid}-tail`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#3a3a42" />
            <stop offset="1" stopColor="#232329" />
          </linearGradient>
        </defs>

        {/* soft glow that the cat rests on */}
        <ellipse className="nx-cat-glow" cx="120" cy="126" rx="92" ry="14" fill={`url(#${uid}-tile-glow)`} />

        {/* body (curled) */}
        <path
          className="nx-cat-body"
          d="M38 116 C30 84 44 60 78 52 C96 48 122 46 142 52 C182 62 208 88 202 108 C198 124 178 132 138 130 C92 128 46 132 38 116 Z"
          fill={`url(#${uid}-body)`}
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="1.5"
        />
        {/* belly patch */}
        <path
          className="nx-cat-belly"
          d="M74 124 C76 100 96 84 122 82 C150 81 178 94 178 112 C176 124 154 130 122 130 C94 130 76 130 74 124 Z"
          fill={`url(#${uid}-belly)`}
          opacity="0.8"
        />

        {/* head */}
        <g className="nx-cat-head">
          <ellipse cx="66" cy="62" rx="30" ry="25" fill={`url(#${uid}-body)`} stroke="rgba(255,255,255,0.05)" strokeWidth="1.2" />
          {/* ears */}
          <path d="M40 46 L34 22 L60 36 Z" fill="#4b4b55" stroke="rgba(255,255,255,0.08)" strokeWidth="1.2" />
          <path d="M86 42 L92 18 L70 36 Z" fill="#4b4b55" stroke="rgba(255,255,255,0.08)" strokeWidth="1.2" />
          {/* closed eyes */}
          <path d="M50 60 q6 5 12 0" fill="none" stroke="#0e0e12" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M72 60 q6 5 12 0" fill="none" stroke="#0e0e12" strokeWidth="2.4" strokeLinecap="round" />
          {/* nose + mouth */}
          <path d="M64 72 l4 3 l4 -3" fill="none" stroke="#0e0e12" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="68" cy="69" r="2.4" fill="#ff8a1e" />
          {/* whiskers */}
          <path d="M38 66 L18 62" stroke="rgba(255,255,255,0.35)" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M38 71 L20 74" stroke="rgba(255,255,255,0.32)" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M95 66 L118 62" stroke="rgba(255,255,255,0.35)" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M95 71 L114 74" stroke="rgba(255,255,255,0.32)" strokeWidth="1.4" strokeLinecap="round" />
        </g>

        {/* tail around the body */}
        <path
          className="nx-cat-tail"
          d="M42 118 C66 132 128 133 178 120 C186 117 192 112 194 104"
          fill="none"
          stroke={`url(#${uid}-tail)`}
          strokeWidth="13"
          strokeLinecap="round"
        />

        {/* floating Zz */}
        <text className="nx-cat-zz nx-cat-zz-1" x="102" y="22" fill="#c4b5fd" fontSize="20" fontWeight="800" fontFamily="inherit">z</text>
        <text className="nx-cat-zz nx-cat-zz-2" x="130" y="12" fill="#c4b5fd" fontSize="24" fontWeight="800" fontFamily="inherit">z</text>

        {withBubble && (
          <g className="nx-cat-bubble">
            {/* thought bubble column */}
            <circle cx="162" cy="44" r="3.5" fill="rgba(255,255,255,0.22)" />
            <circle cx="174" cy="30" r="6" fill="rgba(255,255,255,0.22)" />
            {/* big bubble */}
            <circle cx="196" cy="14" r="21" fill="rgba(30,22,54,0.85)" stroke="rgba(196,181,253,0.5)" strokeWidth="1.6" />
            {/* lightbulb */}
            <g className="nx-cat-bulb">
              <path d="M196 5.5 C202 5.5 206 10.5 206 15.5 C206 20 201 22.5 201 27 L191 27 C191 22.5 186 20 186 15.5 C186 10.5 190 5.5 196 5.5 Z" fill={`url(#${uid}-bulb)`} stroke="rgba(255,179,71,0.8)" strokeWidth="1.2" />
              <rect x="191.5" y="28.5" width="9" height="4" rx="1.6" fill="#ffb347" />
              <path d="M194 35.5 l4 0" stroke="#ffb347" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
