'use client';

import type { Currency } from '@/types/finance';
import { CategoryIcon } from '@/components/CategoryIcon';
import { formatCurrency } from '@/lib/rates';

export interface DonutSlice {
  id: string;
  label: string;
  emoji: string;
  color: string;
  value: number;
}

export function DonutChart({
  slices,
  total,
  currency,
  hideBalances,
}: {
  slices: DonutSlice[];
  total: number;
  currency: Currency;
  hideBalances: boolean;
}) {
  const size = 176;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  if (slices.length === 0 || total <= 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div className="w-28 h-28 rounded-full border-[14px] border-slate-200 dark:border-slate-800 flex items-center justify-center">
          <span className="text-xs text-slate-400 font-medium">Sin gastos</span>
        </div>
        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          Registra tu primer gasto para ver el gráfico por categoría.
        </p>
      </div>
    );
  }

  let accumulated = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-100 dark:text-slate-800/80"
          />
          {slices.map((slice) => {
            const pct = slice.value / total;
            const dash = pct * circumference;
            const gap = circumference - dash;
            const offset = -accumulated * circumference;
            accumulated += pct;
            return (
              <circle
                key={slice.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="transparent"
                stroke={slice.color}
                strokeWidth={strokeWidth}
                strokeDasharray={`${Math.max(dash - 2, 1)} ${gap + 2}`}
                strokeDashoffset={offset}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
          <span className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
            Total mes
          </span>
          <span className="text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums truncate max-w-full">
            {formatCurrency(total, currency, { compact: true, hide: hideBalances })}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2.5 min-w-0">
        {slices.slice(0, 6).map((slice) => {
          const pct = Math.round((slice.value / total) * 100);
          return (
            <div key={slice.id} className="flex items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: slice.color }}
                />
                <span className="truncate text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5">
                  <CategoryIcon icon={slice.emoji} className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{slice.label}</span>
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-400 tabular-nums">{pct}%</span>
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(slice.value, currency, { hide: hideBalances })}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
