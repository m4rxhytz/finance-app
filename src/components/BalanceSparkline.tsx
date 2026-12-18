'use client';

import { useId, useState } from 'react';
import { formatCurrency } from '@/lib/rates';

export interface BalancePoint {
  date: string; // YYYY-MM-DD
  value: number; // USD balance at end of day
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'short',
  });
}

export function BalanceSparkline({
  points,
  hideBalances = false,
}: {
  points: BalancePoint[];
  hideBalances?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const w = 360;
  const h = 88;
  const endX = 308; // ~85.5% width, matching reference sparkline style
  const topY = 16;
  const bottomY = 68;

  const safePoints: BalancePoint[] =
    points.length >= 2
      ? points
      : points.length === 1
      ? [points[0], points[0]]
      : [
          { date: '', value: 0 },
          { date: '', value: 0 },
        ];

  const vals = safePoints.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const isFlat = Math.abs(max - min) < 0.001;

  const coords = safePoints.map((p, idx) => {
    const x = (idx / Math.max(1, safePoints.length - 1)) * endX;
    const y = isFlat
      ? 42
      : bottomY - ((p.value - min) / (max - min)) * (bottomY - topY);
    return { x, y, point: p };
  });

  const lineD = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
    .join(' ');
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(2)} ${h} L 0 ${h} Z`;

  const displayIdx = activeIdx !== null ? activeIdx : coords.length - 1;
  const dot = coords[displayIdx] || coords[coords.length - 1];

  const updateFromClientX = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * w;
    const clamped = Math.max(0, Math.min(endX, relX));
    const idx = Math.round((clamped / endX) * (coords.length - 1));
    setActiveIdx(Math.max(0, Math.min(coords.length - 1, idx)));
  };

  return (
    <div
      className="relative -mx-4 mt-5 select-none touch-none"
      onPointerDown={(e) => updateFromClientX(e.clientX, e.currentTarget.getBoundingClientRect())}
      onPointerMove={(e) => {
        if (e.buttons > 0 || e.pointerType === 'touch') {
          updateFromClientX(e.clientX, e.currentTarget.getBoundingClientRect());
        }
      }}
      onPointerUp={() => setActiveIdx(null)}
      onPointerLeave={() => setActiveIdx(null)}
      onPointerCancel={() => setActiveIdx(null)}
    >
      {activeIdx !== null && dot.point.date && (
        <div
          className="absolute top-0 z-10 px-2.5 py-1 rounded-full bg-white dark:bg-[#1E1E22] border border-slate-200 dark:border-white/15 shadow-sm text-[11px] font-bold text-slate-900 dark:text-white tabular-nums pointer-events-none whitespace-nowrap"
          style={{
            left: `${Math.min(72, Math.max(18, (dot.x / w) * 100))}%`,
            transform: 'translate(-50%, -45%)',
          }}
        >
          {formatShortDate(dot.point.date)} ·{' '}
          {formatCurrency(dot.point.value, 'USD', { hide: hideBalances })}
        </div>
      )}

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-[88px] block overflow-visible"
        preserveAspectRatio="none"
        aria-label="Evolución del balance últimos 30 días"
      >
        <defs>
          <linearGradient id={`bs-dark-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--spark-dark)', stopOpacity: 0.24 }} />
            <stop offset="100%" style={{ stopColor: 'var(--spark-dark)', stopOpacity: 0 }} />
          </linearGradient>
          <linearGradient id={`bs-light-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: 'var(--spark-light)', stopOpacity: 0.16 }} />
            <stop offset="100%" style={{ stopColor: 'var(--spark-light)', stopOpacity: 0 }} />
          </linearGradient>
        </defs>

        {/* Gradient Area */}
        <path d={areaD} fill={`url(#bs-light-${uid})`} className="dark:hidden" />
        <path d={areaD} fill={`url(#bs-dark-${uid})`} className="hidden dark:block" />

        {/* Active Scrub Vertical Guide */}
        {activeIdx !== null && (
          <line
            x1={dot.x}
            y1={topY - 6}
            x2={dot.x}
            y2={h}
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 3"
            className="text-slate-900/25 dark:text-white/25"
          />
        )}

        {/* Balance Line */}
        <path
          d={lineD}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="text-slate-900/80 dark:text-white/90"
        />

        {/* End / Active Dot */}
        <circle
          cx={dot.x}
          cy={dot.y}
          r="7.5"
          fill="currentColor"
          className="text-slate-900/15 dark:text-white/20"
        />
        <circle
          cx={dot.x}
          cy={dot.y}
          r="4"
          fill="currentColor"
          className="text-slate-900 dark:text-white"
        />
      </svg>
    </div>
  );
}
