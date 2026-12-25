import { useId } from 'react';

/**
 * Smooth decorative sparkline (deterministic, seeded data passed in).
 * Draws a line + gradient fill. viewBox is 100x40; scales to container.
 */
export default function Sparkline({
  data,
  stroke = '#a78bfa',
  fill = 'rgba(167,139,250,0.22)',
  width = 116,
  height = 44,
  className = '',
}: {
  data: number[];
  stroke?: string;
  fill?: string;
  width?: number;
  height?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, '');
  if (!data || data.length < 2) return null;
  const w = 100;
  const h = 40;
  const max = Math.max(...data, 0.0001);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const stepX = w / (data.length - 1);
  const pts = data.map((v, i) => ({
    x: i * stepX,
    y: h - ((v - min) / span) * (h - 8) - 4,
  }));

  /* smooth curve via catmull-rom */
  const path = pts.reduce((acc, p, i, arr) => {
    if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    const prev = arr[i - 1];
    const next = arr[i + 1];
    const midX = (prev.x + p.x) / 2;
    const midY = (prev.y + p.y) / 2;
    const c1 = { x: midX, y: prev.y };
    const c2 = next ? { x: midX, y: next.y } : { x: c1.x, y: p.y };
    return `${acc} C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)}, ${c2.x.toFixed(1)} ${c2.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
  }, '');

  const area = `${path} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={width}
      height={height}
      className={className}
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={stroke} stopOpacity="0.5" />
          <stop offset="1" stopColor={stroke} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#sp-${id})`} />
      <path d={path} fill="none" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Deterministic pseudo-trend series from a seed + step, length ~14. */
export function makeSeries(seed: number, points = 14, base = 20, spread = 60): number[] {
  const out: number[] = [];
  let v = base + (seed % 13);
  for (let i = 0; i < points; i++) {
    const wave = Math.sin((i / points) * Math.PI * 2 + seed) * spread * 0.35;
    const trend = (i / points) * spread * 0.85 * (seed % 2 === 0 ? 1 : 0.55);
    v = Math.max(2, v + wave + trend * 0.22 + Math.sin(seed + i * 2.3) * spread * 0.18);
    out.push(Math.round(v));
  }
  return out;
}
