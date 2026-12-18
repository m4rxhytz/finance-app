'use client';

import type { ReactNode } from 'react';

export interface HalfDonutSegment {
  id: string;
  color: string;
  value: number;
}

export function HalfDonutChart({
  segments,
  size = 264,
  strokeWidth = 24,
  emptyColor,
  children,
}: {
  segments: HalfDonutSegment[];
  size?: number;
  strokeWidth?: number;
  emptyColor?: string;
  children?: ReactNode;
}) {
  const cx = size / 2;
  const r = (size - strokeWidth) / 2;
  const cy = r + strokeWidth / 2;
  const svgHeight = cy + strokeWidth / 2;

  const pointAt = (t: number) => {
    const angle = Math.PI * (1 - t); // 0 -> left (180°), 1 -> right (0°)
    return {
      x: cx + r * Math.cos(angle),
      y: cy - r * Math.sin(angle),
    };
  };

  const arcPath = (t0: number, t1: number) => {
    const p0 = pointAt(t0);
    const p1 = pointAt(t1);
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 0 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  };

  const valid = segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = valid.reduce((sum, s) => sum + s.value, 0);
  const halfCirc = Math.PI * r;
  const capT = strokeWidth / 2 / halfCirc;
  const edgeInset = capT + 2.5 / halfCirc;

  let acc = 0;

  return (
    <div
      className="relative mx-auto flex flex-col items-center max-w-full"
      style={{ width: size }}
    >
      <svg
        width={size}
        height={svgHeight}
        viewBox={`0 0 ${size} ${svgHeight}`}
        className="w-full h-auto overflow-visible"
        aria-hidden="true"
      >
        {/* Background 180° track (only shown when empty so caps stay clean) */}
        {total <= 0 && (
          <path
            d={arcPath(0, 1)}
            fill="none"
            stroke={emptyColor || 'currentColor'}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            className={emptyColor ? undefined : 'text-slate-200/90 dark:text-[#252925]'}
          />
        )}

        {total > 0 && valid.length === 1 && (
          <path
            d={arcPath(0, 1)}
            fill="none"
            stroke={valid[0].color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
          />
        )}

        {total > 0 &&
          valid.length > 1 &&
          valid.map((seg, idx) => {
            const frac = seg.value / total;
            const rawStart = acc;
            const rawEnd = Math.min(1, acc + frac);
            acc = rawEnd;
            let t0 = idx === 0 ? rawStart : rawStart + edgeInset;
            let t1 = idx === valid.length - 1 ? rawEnd : rawEnd - edgeInset;
            if (t1 <= t0) {
              const mid = (rawStart + rawEnd) / 2;
              t0 = Math.max(0, mid - 0.0005);
              t1 = Math.min(1, mid + 0.0005);
            }
            return (
              <path
                key={seg.id}
                d={arcPath(t0, t1)}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
              />
            );
          })}
      </svg>

      {children && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center justify-end text-center px-8 pb-0.5 pointer-events-auto">
          {children}
        </div>
      )}
    </div>
  );
}
