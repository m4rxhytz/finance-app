'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { getCurrentMonthKey } from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency } from '@/lib/rates';

export default function AnaliticasPage() {
  const router = useRouter();
  const { transactions, accounts, balances, rates, settings } = useApp();
  const [baseMonth, setBaseMonth] = useState('');

  useEffect(() => {
    setBaseMonth(getCurrentMonthKey());
  }, []);

  const monthlyBars = useMemo(() => {
    if (!baseMonth) return [];
    const months = [-4, -3, -2, -1, 0].map((offset) => shiftMonthKey(baseMonth, offset));
    return months.map((mk) => {
      let income = 0;
      let expense = 0;
      for (const tx of transactions) {
        if (!tx.date.startsWith(mk)) continue;
        const val = convertAmount(
          tx.amount,
          tx.currency,
          settings.displayCurrency,
          rates,
          settings.ratePreference
        );
        if (tx.type === 'income') income += val;
        else if (tx.type === 'expense') expense += val;
      }
      return {
        mk,
        label: formatMonthLabel(mk).slice(0, 3),
        income,
        expense,
      };
    });
  }, [baseMonth, transactions, settings.displayCurrency, settings.ratePreference, rates]);

  const maxBar = useMemo(
    () =>
      Math.max(
        1,
        ...monthlyBars.flatMap((m) => [m.income, m.expense])
      ),
    [monthlyBars]
  );

  const currencyMix = useMemo(() => {
    const sums = { VES: 0, USD: 0, USDT: 0, EUR: 0 };
    let total = 0;
    for (const acc of accounts) {
      const val = Math.max(
        0,
        convertAmount(
          balances[acc.id] ?? 0,
          acc.currency,
          settings.displayCurrency,
          rates,
          settings.ratePreference
        )
      );
      sums[acc.currency] += val;
      total += val;
    }
    return { sums, total };
  }, [accounts, balances, settings.displayCurrency, settings.ratePreference, rates]);

  return (
    <div className="px-4 pt-3 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="p-2 -ml-2 rounded-full text-slate-700 dark:text-white"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Analíticas
        </h1>
        <div className="w-8" />
      </header>

      {/* 5-Month Cashflow Bar Chart */}
      <section className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Ingresos vs Egresos (5 meses)
          </h2>
          <div className="flex items-center gap-3 text-[11px]">
            <span className="flex items-center gap-1 text-[var(--acc-text)]">
              <span className="w-2 h-2 rounded-full bg-[var(--acc-primary)]" /> Ingresos
            </span>
            <span className="flex items-center gap-1 text-rose-400">
              <span className="w-2 h-2 rounded-full bg-[#EF4444]" /> Egresos
            </span>
          </div>
        </div>

        <div className="grid grid-cols-5 gap-3 h-40 items-end pt-4">
          {monthlyBars.map((m) => (
            <div key={m.mk} className="flex flex-col items-center gap-2 h-full justify-end">
              <div className="flex items-end gap-1.5 h-28 w-full justify-center">
                <div
                  className="w-3 rounded-t-md bg-[var(--acc-primary)]"
                  style={{ height: `${Math.max(6, Math.round((m.income / maxBar) * 100))}%` }}
                />
                <div
                  className="w-3 rounded-t-md bg-[#EF4444]"
                  style={{ height: `${Math.max(6, Math.round((m.expense / maxBar) * 100))}%` }}
                />
              </div>
              <span className="text-[11px] text-slate-400 font-medium">{m.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Currency Allocation */}
      <section className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Distribución por moneda ({settings.displayCurrency})
        </h2>
        {(['USD', 'VES', 'USDT', 'EUR'] as const).map((c) => {
          const val = currencyMix.sums[c];
          const pct =
            currencyMix.total > 0 ? Math.round((val / currencyMix.total) * 100) : 0;
          return (
            <div key={c} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-white">{c}</span>
                <span className="font-mono text-slate-400">
                  {formatCurrency(val, settings.displayCurrency, {
                    hide: settings.hideBalances,
                  })}{' '}
                  ({pct}%)
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-[#242428] overflow-hidden">
                <div
                  className="h-full bg-[var(--acc-primary)] rounded-full"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
