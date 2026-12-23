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
  totalSlots,
  spinVortexMarker = false,
}: {
  points: BalancePoint[];
  hideBalances?: boolean;
  /** Total days in the current month so the line progresses day by day across the full width */
  totalSlots?: number;
  /** Symmetrical 120fps spinning vortex marker (enabled for beta testers & admin) */
  spinVortexMarker?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  const w = 360;
  const h = 88;
  const leftPad = 2;
  const rightEndX = 342;
  const topY = 18;
  const bottomY = 70;

  const safePoints: BalancePoint[] =
    points.length >= 2
      ? points
      : points.length === 1
      ? [points[0], points[0]]
      : [
          { date: '', value: 0 },
          { date: '', value: 0 },
        ];

  const effectiveSlots =
    totalSlots && totalSlots >= 2
      ? Math.max(totalSlots, safePoints.length)
      : safePoints.length;

  const vals = safePoints.map((p) => p.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const isFlat = Math.abs(max - min) < 0.001;

  const coords = safePoints.map((p, idx) => {
    const x =
      leftPad +
      (idx / Math.max(1, effectiveSlots - 1)) * (rightEndX - leftPad);
    const y = isFlat
      ? 44
      : bottomY - ((p.value - min) / (max - min)) * (bottomY - topY);
    return { x, y, point: p };
  });

  const lineD = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(2)} ${c.y.toFixed(2)}`)
    .join(' ');
  const lastCoord = coords[coords.length - 1];
  const areaD = `${lineD} L ${lastCoord.x.toFixed(2)} ${h} L ${leftPad} ${h} Z`;

  const displayIdx = activeIdx !== null ? activeIdx : coords.length - 1;
  const dot = coords[displayIdx] || lastCoord;

  const updateFromClientX = (clientX: number, rect: DOMRect) => {
    if (rect.width <= 0) return;
    const relX = ((clientX - rect.left) / rect.width) * w;
    const maxLineX = lastCoord.x;
    const clamped = Math.max(leftPad, Math.min(maxLineX, relX));
    const ratio = maxLineX > leftPad ? (clamped - leftPad) / (maxLineX - leftPad) : 0;
    const idx = Math.round(ratio * (coords.length - 1));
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
            left: `${Math.min(78, Math.max(18, (dot.x / w) * 100))}%`,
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
        preserveAspectRatio="xMidYMid meet"
        aria-label="Evolución del balance del mes"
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

        {/* Faint remaining month baseline track */}
        {totalSlots && lastCoord.x < rightEndX - 2 && (
          <line
            x1={lastCoord.x}
            y1={lastCoord.y}
            x2={rightEndX}
            y2={lastCoord.y}
            stroke="currentColor"
            strokeWidth="1.2"
            strokeDasharray="3 4"
            className="text-slate-400/35 dark:text-white/15"
          />
        )}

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
          strokeWidth="2.1"
          strokeLinejoin="round"
          strokeLinecap="round"
          className="text-slate-900/85 dark:text-white/90"
        />

        {/* End / Active Marker */}
        {spinVortexMarker ? (
          <g transform={`translate(${dot.x.toFixed(2)}, ${dot.y.toFixed(2)})`}>
            <circle
              cx="0"
              cy="0"
              r="11"
              fill="currentColor"
              className="text-slate-900/10 dark:text-white/15"
            />
            <g className="fin-vortex-spin">
              {/* Symmetrical 3-blade pinwheel / spiral marker */}
              <path
                d="M0,-8.5 C4.2,-8.5 6.2,-4.6 3.8,-1.8 C2.4,-0.2 0.8,-0.2 0,0 C-1.6,0.4 -2.2,2.2 -1.2,3.6 C-3.4,3.1 -5.2,1.2 -5.2,-1.6 C-5.2,-5.6 -3,-8.5 0,-8.5 Z"
                fill="currentColor"
                className="text-slate-900 dark:text-white"
              />
              <path
                d="M0,-8.5 C4.2,-8.5 6.2,-4.6 3.8,-1.8 C2.4,-0.2 0.8,-0.2 0,0 C-1.6,0.4 -2.2,2.2 -1.2,3.6 C-3.4,3.1 -5.2,1.2 -5.2,-1.6 C-5.2,-5.6 -3,-8.5 0,-8.5 Z"
                transform="rotate(120)"
                fill="currentColor"
                className="text-slate-900 dark:text-white"
              />
              <path
                d="M0,-8.5 C4.2,-8.5 6.2,-4.6 3.8,-1.8 C2.4,-0.2 0.8,-0.2 0,0 C-1.6,0.4 -2.2,2.2 -1.2,3.6 C-3.4,3.1 -5.2,1.2 -5.2,-1.6 C-5.2,-5.6 -3,-8.5 0,-8.5 Z"
                transform="rotate(240)"
                fill="currentColor"
                className="text-slate-900 dark:text-white"
              />
              <circle
                cx="0"
                cy="0"
                r="2.1"
                fill="currentColor"
                className="text-[#F5F5F7] dark:text-[#0E0E10]"
              />
            </g>
          </g>
        ) : (
          <>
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
          </>
        )}
      </svg>
    </div>
  );
}
