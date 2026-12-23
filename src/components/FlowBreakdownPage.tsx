'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  Plus,
  TrendingUp,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CategoryIcon } from '@/components/CategoryIcon';
import { HalfDonutChart } from '@/components/HalfDonutChart';
import { getCurrentMonthKey } from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency, isCashUsdAccount } from '@/lib/rates';
import type { Transaction } from '@/types/finance';

function formatFriendlyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'short',
  });
}

function formatWeekdayDate(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  const str = date.toLocaleDateString('es-VE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatCompactDay(value: number, currency: string, hide: boolean): string {
  if (hide) return '▪▪';
  const sym = currency === 'VES' ? 'Bs' : currency === 'EUR' ? '€' : currency === 'USDT' ? '₮' : '$';
  const abs = Math.abs(value);
  if (abs >= 1000) return `${sym}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  if (abs >= 10) return `${sym}${Math.round(abs)}`;
  if (abs >= 1) return `${sym}${Number.isInteger(abs) ? abs : Math.round(abs)}`;
  return `${sym}${abs.toFixed(1)}`;
}

export function FlowBreakdownPage({ kind }: { kind: 'income' | 'expense' }) {
  const router = useRouter();
  const { accounts, transactions, categories, rates, settings, openQuickEntry } = useApp();
  const [monthKey, setMonthKey] = useState('');
  const [viewMode, setViewMode] = useState<'categories' | 'calendar'>('categories');
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  useEffect(() => {
    setMonthKey(getCurrentMonthKey());
  }, []);

  useEffect(() => {
    setExpandedCatId(null);
    setSelectedDay(null);
  }, [monthKey]);

  const title = kind === 'income' ? 'Ingresos' : 'Egresos';
  const hide = settings.hideBalances;
  const isExpense = kind === 'expense';

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const catMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const monthTxs = useMemo(() => {
    if (!monthKey) return [];
    return transactions
      .filter((tx) => tx.type === kind && tx.date.startsWith(monthKey))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, kind, monthKey]);

  const stats = useMemo(() => {
    let total = 0;
    const byCat = new Map<string, { value: number; items: Transaction[] }>();
    const byDate = new Map<string, { total: number; items: Transaction[] }>();

    for (const tx of monthTxs) {
      const txRatePref =
        tx.currency === 'USD' && isCashUsdAccount(accountMap.get(tx.accountId))
          ? 'usdt'
          : settings.ratePreference;
      const val = convertAmount(
        tx.amount,
        tx.currency,
        settings.displayCurrency,
        rates,
        txRatePref
      );
      total += val;

      const cid = tx.categoryId || '__none__';
      const entry = byCat.get(cid) ?? { value: 0, items: [] };
      entry.value += val;
      entry.items.push(tx);
      byCat.set(cid, entry);

      const dEntry = byDate.get(tx.date) ?? { total: 0, items: [] };
      dEntry.total += val;
      dEntry.items.push(tx);
      byDate.set(tx.date, dEntry);
    }

    const rows = [...byCat.entries()]
      .map(([cid, entry]) => {
        const cat = cid !== '__none__' ? catMap.get(cid) : undefined;
        return {
          id: cid,
          name: cat?.name || 'Sin categoría',
          emoji: cat?.emoji || 'Receipt',
          color: cat?.color || (kind === 'income' ? '#16A34A' : '#DC2626'),
          value: entry.value,
          count: entry.items.length,
          latestDate: entry.items[0]?.date || '',
          items: entry.items,
          pct: total > 0 ? Math.round((entry.value / total) * 100) : 0,
        };
      })
      .sort((a, b) => b.value - a.value);

    return { total, rows, byDate };
  }, [monthTxs, kind, settings.displayCurrency, settings.ratePreference, rates, catMap]);

  const calendarDays = useMemo(() => {
    if (!monthKey) return [] as Array<number | null>;
    const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
    const first = new Date(y, m - 1, 1);
    const daysInMonth = new Date(y, m, 0).getDate();
    const startOffset = (first.getDay() + 6) % 7; // Monday first
    const cells: Array<number | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    return cells;
  }, [monthKey]);

  const todayIso = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const dateEntries = useMemo(() => {
    if (selectedDay) {
      const hit = stats.byDate.get(selectedDay);
      return hit ? [[selectedDay, hit] as const] : [];
    }
    return [...stats.byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [stats.byDate, selectedDay]);

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      {/* Top Bar with Close X */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="p-2 -ml-2 rounded-full text-slate-700 dark:text-white hover:bg-black/5 dark:hover:bg-white/10"
          aria-label="Cerrar"
        >
          <X className="w-6 h-6" />
        </button>

        <h1 className="text-lg font-bold text-slate-900 dark:text-white">{title}</h1>

        <div className="w-8" />
      </header>

      {/* Month Pill */}
      <div className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, -1))}
          className="p-1 text-slate-500 dark:text-zinc-300"
          aria-label="Mes anterior"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold text-slate-900 dark:text-white">
          {monthKey ? formatMonthLabel(monthKey) : '...'}
        </span>
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, 1))}
          className="p-1 text-slate-500 dark:text-zinc-300"
          aria-label="Mes siguiente"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Direct Add Button */}
      <button
        type="button"
        onClick={() => openQuickEntry({ tab: 'manual', type: kind })}
        className="w-full py-3 px-4 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm active:scale-[0.99] transition"
      >
        <Plus className="w-4 h-4" />
        {kind === 'income' ? 'Agregar ingreso' : 'Agregar egreso'}
      </button>

      {stats.total <= 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center flex flex-col items-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-500 dark:text-zinc-300">
            <TrendingUp className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Sin {title.toLowerCase()}
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No hay {title.toLowerCase()} en {monthKey ? formatMonthLabel(monthKey).toLowerCase() : 'este mes'}.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Centered True 180° Semicircle Hero */}
          <div className="rounded-[26px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-4 pt-6 pb-5 flex flex-col items-center">
            <HalfDonutChart segments={stats.rows} size={264} strokeWidth={24}>
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Total {title.toLowerCase()}
              </span>
              <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatCurrency(stats.total, settings.displayCurrency, {
                  hide,
                  spaceAfterSymbol: true,
                })}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5">
                {monthTxs.length} {monthTxs.length === 1 ? 'movimiento' : 'movimientos'}
              </span>
            </HalfDonutChart>
          </div>

          {/* Categorías | Calendario Switcher */}
          <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2 border border-transparent dark:border-white/5">
            <button
              type="button"
              onClick={() => setViewMode('categories')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition ${
                viewMode === 'categories'
                  ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              <span>Categorías</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-xs font-bold transition ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Calendario</span>
            </button>
          </div>

          {viewMode === 'categories' ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Categorías
                </h2>
                <span className="text-[11px] text-slate-400">
                  Toca una para ver fechas
                </span>
              </div>

              <div className="space-y-2.5">
                {stats.rows.map((row) => {
                  const expanded = expandedCatId === row.id;
                  return (
                    <div
                      key={row.id}
                      className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedCatId((prev) => (prev === row.id ? null : row.id))}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left active:bg-slate-50 dark:active:bg-white/5 transition"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{ backgroundColor: `${row.color}22`, color: row.color }}
                          >
                            <CategoryIcon icon={row.emoji} className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {row.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                              {formatCurrency(row.value, settings.displayCurrency, {
                                hide,
                                spaceAfterSymbol: true,
                              })}{' '}
                              · {row.count} mov.
                              {row.latestDate ? ` · Últ.: ${formatShortDate(row.latestDate)}` : ''}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2.5 py-1 rounded-full bg-[var(--acc-soft-bg)] text-xs font-bold text-[var(--acc-soft-text)] tabular-nums">
                            {row.pct}%
                          </span>
                          <ChevronDown
                            className={`w-4 h-4 text-slate-400 transition-transform ${
                              expanded ? 'rotate-180' : ''
                            }`}
                          />
                        </div>
                      </button>

                      {expanded && (
                        <div className="border-t border-slate-100 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 bg-slate-50/60 dark:bg-[#121214]">
                          {row.items.map((tx) => {
                            const acc = accountMap.get(tx.accountId);
                            return (
                              <button
                                key={tx.id}
                                type="button"
                                onClick={() => openQuickEntry({ editingTransaction: tx })}
                                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-100/70 dark:hover:bg-white/5 transition"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100 truncate">
                                    {tx.note || row.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                    {formatFriendlyDate(tx.date)}
                                    {acc ? ` · ${acc.name}` : ''}
                                  </div>
                                </div>
                                <span
                                  className={`text-xs font-bold tabular-nums shrink-0 ${
                                    isExpense
                                      ? 'text-[#EF4444]'
                                      : 'text-[#16A34A] dark:text-[var(--acc-text)]'
                                  }`}
                                >
                                  {isExpense ? '-' : '+'}
                                  {formatCurrency(tx.amount, tx.currency, { hide })}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Monthly Calendar Grid */}
              <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-3">
                <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
                  {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => (
                    <span key={d}>{d}</span>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5 text-center">
                  {calendarDays.map((day, idx) => {
                    if (!day) return <div key={`empty-${idx}`} />;
                    const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
                    const dayInfo = stats.byDate.get(iso);
                    const isSelected = selectedDay === iso;
                    const isToday = iso === todayIso;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setSelectedDay((prev) => (prev === iso ? null : iso))}
                        className={`h-14 rounded-xl border flex flex-col items-center justify-center gap-0.5 px-0.5 transition ${
                          isSelected
                            ? 'bg-[var(--acc-primary)] border-[var(--acc-primary)] text-[var(--acc-on-primary)] font-extrabold'
                            : isToday
                            ? 'border-[var(--acc-border)] text-slate-900 dark:text-white font-bold bg-slate-50 dark:bg-[#1D1D20]/70'
                            : dayInfo
                            ? 'border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-[#1B1B1F] text-slate-900 dark:text-white font-bold'
                            : 'border-slate-200/70 dark:border-white/[0.06] text-slate-500 dark:text-zinc-400 font-medium'
                        }`}
                      >
                        <span className="text-xs leading-none tabular-nums">{day}</span>
                        {dayInfo && (
                          <span
                            className={`text-[10px] leading-none font-bold tabular-nums truncate max-w-full ${
                              isSelected
                                ? 'text-[var(--acc-on-primary)]'
                                : isExpense
                                ? 'text-[#EF4444]'
                                : 'text-[#16A34A] dark:text-[var(--acc-text)]'
                            }`}
                          >
                            {formatCompactDay(dayInfo.total, settings.displayCurrency, hide)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filter header when a specific day is tapped */}
              {selectedDay && (
                <div className="flex items-center justify-between px-1">
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatWeekdayDate(selectedDay)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedDay(null)}
                    className="text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Ver todo el mes
                  </button>
                </div>
              )}

              {/* Grouped Movement List by Date */}
              {dateEntries.length === 0 ? (
                <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-5 py-6 text-center text-xs text-slate-400">
                  Sin {title.toLowerCase()} registrados este día.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {dateEntries.map(([dateKey, info]) => (
                    <div key={dateKey} className="space-y-1.5">
                      <div className="flex items-center justify-between px-1 text-xs">
                        <span className="font-semibold text-slate-600 dark:text-zinc-300">
                          {formatWeekdayDate(dateKey)}
                        </span>
                        <span
                          className={`font-bold tabular-nums ${
                            isExpense
                              ? 'text-[#EF4444]'
                              : 'text-[#16A34A] dark:text-[var(--acc-text)]'
                          }`}
                        >
                          {isExpense ? '-' : '+'}
                          {formatCurrency(info.total, settings.displayCurrency, { hide })}
                        </span>
                      </div>
                      <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                        {info.items.map((tx) => {
                          const cat = tx.categoryId ? catMap.get(tx.categoryId) : undefined;
                          const acc = accountMap.get(tx.accountId);
                          const timeStr = tx.createdAt
                            ? new Date(tx.createdAt).toLocaleTimeString('es-VE', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '';
                          return (
                            <button
                              key={tx.id}
                              type="button"
                              onClick={() => openQuickEntry({ editingTransaction: tx })}
                              className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div
                                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                                  style={{
                                    backgroundColor: `${cat?.color || (isExpense ? '#DC2626' : '#16A34A')}22`,
                                    color: cat?.color || (isExpense ? '#DC2626' : '#16A34A'),
                                  }}
                                >
                                  <CategoryIcon icon={cat?.emoji || 'Receipt'} className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {tx.note || cat?.name || 'Sin categoría'}
                                  </div>
                                  <div className="text-[11px] text-slate-400 truncate">
                                    {cat?.name || 'Sin categoría'}
                                    {acc ? ` · ${acc.name}` : ''}
                                  </div>
                                </div>
                              </div>
                              <div className="text-right shrink-0">
                                <div
                                  className={`text-xs font-bold tabular-nums ${
                                    isExpense
                                      ? 'text-[#EF4444]'
                                      : 'text-[#16A34A] dark:text-[var(--acc-text)]'
                                  }`}
                                >
                                  {isExpense ? '-' : '+'}
                                  {formatCurrency(tx.amount, tx.currency, { hide })}
                                </div>
                                {timeStr && (
                                  <div className="text-[10px] text-slate-400">{timeStr}</div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
