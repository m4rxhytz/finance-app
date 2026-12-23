'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  List,
  Play,
  Plus,
  Repeat,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BankAvatar } from '@/components/BankLogo';
import { CategoryIcon } from '@/components/CategoryIcon';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { StyledSelect } from '@/components/StyledSelect';
import {
  db,
  executeScheduledTransactionNow,
  exportTransactionsCsv,
  getCurrentMonthKey,
  getTodayIsoDate,
} from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { saveTextFile, shareTextFile } from '@/lib/file-export';
import { convertAmount, formatCurrency } from '@/lib/rates';
import type { Currency, ScheduledTransaction, Transaction, TransactionType } from '@/types/finance';

const MOVIMIENTOS_HELP_ITEMS = [
  {
    heading: 'Lista y calendario mensual',
    text: 'Alterna entre vista lista y calendario mensual. En el calendario verás el monto de cada día; toca un día para filtrar sus movimientos.',
  },
  {
    heading: 'Exportar por rango de fechas',
    text: 'Toca el ícono de descarga arriba a la derecha para elegir desde qué día hasta qué día exportar tus movimientos a un archivo CSV (Excel) o compartirlo.',
  },
  {
    heading: 'Descuento automático por fecha y hora',
    text: 'Al registrar un movimiento, elige una fecha y hora futura en el selector de fecha. No afectará tus egresos ni balance hasta que llegue ese día y hora.',
  },
];

function getMonthBounds(monthKey: string): { start: string; end: string } {
  const [y, m] = monthKey.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m) {
    const today = getTodayIsoDate();
    return { start: today, end: today };
  }
  const lastDay = new Date(y, m, 0).getDate();
  return {
    start: `${y}-${String(m).padStart(2, '0')}-01`,
    end: `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
  };
}

function shiftDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function formatGroupDateLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return 'Hoy';
  if (iso === shiftDaysIso(todayIso, -1)) return 'Ayer';
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-VE', { day: 'numeric', month: 'short' });
}

function formatFullDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatScheduledTime(hhmm?: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Math.min(23, Math.max(0, Number.parseInt(hStr, 10) || 0));
  const min = Math.min(59, Math.max(0, Number.parseInt(mStr, 10) || 0));
  const suffix = h24 >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return ` · ${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${suffix}`;
}

function formatCompactDay(value: number, currency: Currency, hide: boolean): string {
  if (hide) return '▪▪';
  const sym = currency === 'VES' ? 'Bs' : currency === 'EUR' ? '€' : currency === 'USDT' ? '₮' : '$';
  const abs = Math.abs(value);
  if (abs >= 1000) return `${sym}${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  if (abs >= 10) return `${sym}${Math.round(abs)}`;
  if (abs >= 1) return `${sym}${Math.round(abs)}`;
  return `${sym}${abs.toFixed(1)}`;
}

function MovimientosContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    accounts,
    categories,
    transactions,
    scheduledTransactions,
    rates,
    settings,
    openQuickEntry,
  } = useApp();

  const [monthKey, setMonthKey] = useState('');
  const [todayIso, setTodayIso] = useState('');
  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [accountFilter, setAccountFilter] = useState('all');
  const [currencyFilter, setCurrencyFilter] = useState<'all' | Currency>('all');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  // Export date-range sheet state
  const [exportOpen, setExportOpen] = useState(false);
  const [exportAllDates, setExportAllDates] = useState(false);
  const [exportFrom, setExportFrom] = useState('');
  const [exportTo, setExportTo] = useState('');
  const [exportPickerTarget, setExportPickerTarget] = useState<'from' | 'to' | null>(null);
  const [exportBusy, setExportBusy] = useState(false);

  useEffect(() => {
    const mk = getCurrentMonthKey();
    const today = getTodayIsoDate();
    setMonthKey(mk);
    setTodayIso(today);
    const bounds = getMonthBounds(mk);
    setExportFrom(bounds.start);
    setExportTo(bounds.end);
  }, []);

  useEffect(() => {
    setSelectedDay(null);
  }, [monthKey]);

  useEffect(() => {
    const accParam = searchParams.get('account');
    if (accParam) {
      setAccountFilter(accParam);
      setShowFilters(true);
    }
  }, [searchParams]);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );
  const pendingScheduled = useMemo(
    () =>
      scheduledTransactions
        .filter((s) => s.status === 'pending')
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate)),
    [scheduledTransactions]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
      .filter((tx) => {
        if (monthKey && !tx.date.startsWith(monthKey)) return false;
        if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
        if (currencyFilter !== 'all' && tx.currency !== currencyFilter) return false;
        if (
          accountFilter !== 'all' &&
          tx.accountId !== accountFilter &&
          tx.toAccountId !== accountFilter
        ) {
          return false;
        }
        if (q) {
          const accName = accountMap.get(tx.accountId)?.name.toLowerCase() || '';
          const catName = tx.categoryId
            ? categoryMap.get(tx.categoryId)?.name.toLowerCase() || ''
            : '';
          const noteLower = (tx.note || '').toLowerCase();
          if (!noteLower.includes(q) && !accName.includes(q) && !catName.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [
    transactions,
    monthKey,
    typeFilter,
    currencyFilter,
    accountFilter,
    query,
    accountMap,
    categoryMap,
  ]);

  const monthSummary = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of filtered) {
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
    return { income, expense };
  }, [filtered, settings.displayCurrency, settings.ratePreference, rates]);

  const dayStatsMap = useMemo(() => {
    const map = new Map<string, { net: number; hasNonTransfer: boolean; count: number }>();
    for (const tx of filtered) {
      const entry = map.get(tx.date) ?? { net: 0, hasNonTransfer: false, count: 0 };
      entry.count += 1;
      if (tx.type !== 'transfer') {
        entry.hasNonTransfer = true;
        const val = convertAmount(
          tx.amount,
          tx.currency,
          settings.displayCurrency,
          rates,
          settings.ratePreference
        );
        entry.net += tx.type === 'income' ? val : -val;
      }
      map.set(tx.date, entry);
    }
    return map;
  }, [filtered, settings.displayCurrency, settings.ratePreference, rates]);

  const groupedByDate = useMemo(() => {
    const source =
      viewMode === 'calendar' && selectedDay
        ? filtered.filter((tx) => tx.date === selectedDay)
        : filtered;
    const map = new Map<string, Transaction[]>();
    for (const tx of source) {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    }
    return [...map.entries()];
  }, [filtered, viewMode, selectedDay]);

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

  const exportTxs = useMemo(() => {
    return [...transactions]
      .filter((tx) => {
        if (exportAllDates) return true;
        if (exportFrom && tx.date < exportFrom) return false;
        if (exportTo && tx.date > exportTo) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  }, [transactions, exportAllDates, exportFrom, exportTo]);

  const exportTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const tx of exportTxs) {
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
    return { income, expense };
  }, [exportTxs, settings.displayCurrency, settings.ratePreference, rates]);

  const openExportSheet = () => {
    const mk = monthKey || getCurrentMonthKey();
    const bounds = getMonthBounds(mk);
    setExportAllDates(false);
    setExportFrom(bounds.start);
    setExportTo(bounds.end);
    setExportOpen(true);
  };

  const applyExportPreset = (preset: 'month' | '7d' | '30d' | 'all') => {
    const today = todayIso || getTodayIsoDate();
    if (preset === 'all') {
      setExportAllDates(true);
      return;
    }
    setExportAllDates(false);
    if (preset === 'month') {
      const bounds = getMonthBounds(monthKey || getCurrentMonthKey());
      setExportFrom(bounds.start);
      setExportTo(bounds.end);
    } else if (preset === '7d') {
      setExportFrom(shiftDaysIso(today, -6));
      setExportTo(today);
    } else {
      setExportFrom(shiftDaysIso(today, -29));
      setExportTo(today);
    }
  };

  const buildExportCsv = () => {
    const csv = exportTransactionsCsv(exportTxs, accounts, categories);
    const filename = exportAllDates
      ? `finanzas-movimientos-todos.csv`
      : `finanzas-movimientos-${exportFrom}_a_${exportTo}.csv`;
    return { csv: `\uFEFF${csv}`, filename };
  };

  const handleSaveExportCsv = async () => {
    if (exportTxs.length === 0) {
      showToast('No hay movimientos en esas fechas', 'warning');
      return;
    }
    setExportBusy(true);
    try {
      const { csv, filename } = buildExportCsv();
      const res = await saveTextFile(filename, csv, 'text/csv;charset=utf-8');
      setExportOpen(false);
      showToast(`CSV guardado en ${res.location}`, 'success', 3500);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al exportar CSV', 'error');
    } finally {
      setExportBusy(false);
    }
  };

  const handleShareExportCsv = async () => {
    if (exportTxs.length === 0) {
      showToast('No hay movimientos en esas fechas', 'warning');
      return;
    }
    setExportBusy(true);
    try {
      const { csv, filename } = buildExportCsv();
      await shareTextFile(filename, csv, 'text/csv', 'Exportar movimientos CSV');
      setExportOpen(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al compartir CSV', 'error');
    } finally {
      setExportBusy(false);
    }
  };

  const handleExecuteScheduledNow = async (item: ScheduledTransaction) => {
    const ok = await confirmDialog({
      title: '¿Descontar ahora?',
      message: `Se registrará "${item.title}" hoy y se descontará de tu cuenta.`,
      confirmText: 'Descontar',
      cancelText: 'Cancelar',
      tone: 'warning',
    });
    if (!ok) return;
    await executeScheduledTransactionNow(item);
    showToast(`"${item.title}" descontado`, 'success');
  };

  const handleDeleteScheduled = async (item: ScheduledTransaction) => {
    const ok = await confirmDialog({
      title: '¿Cancelar descuento programado?',
      message: `Se eliminará "${item.title}" de tus descuentos automáticos.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await db.scheduledTransactions.delete(item.id);
    showToast('Descuento programado eliminado', 'info');
  };

  const hide = settings.hideBalances;

  const renderTransactionList = () => {
    if (groupedByDate.length === 0) {
      return (
        <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-7 text-center">
          <p className="text-sm text-slate-500 dark:text-zinc-400">
            {viewMode === 'calendar' && selectedDay
              ? 'No hay movimientos en este día.'
              : 'No hay movimientos en este mes.'}
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {groupedByDate.map(([dateKey, items]) => {
          const dayInfo = dayStatsMap.get(dateKey);
          const showNet = dayInfo?.hasNonTransfer;
          const net = dayInfo?.net ?? 0;

          return (
            <div key={dateKey} className="space-y-2">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-zinc-400 px-1">
                <span>{formatGroupDateLabel(dateKey, todayIso)}</span>
                {showNet && (
                  <span className="font-semibold tabular-nums">
                    {hide
                      ? '▪▪▪'
                      : `${net < 0 ? '-' : '+'}${formatCurrency(Math.abs(net), settings.displayCurrency)}`}
                  </span>
                )}
              </div>

              <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                {items.map((tx) => {
                  const acc = accountMap.get(tx.accountId);
                  const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
                  const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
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
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                          style={{
                            backgroundColor: cat?.color
                              ? `${cat.color}22`
                              : 'rgba(148,163,184,0.14)',
                            color: cat?.color || undefined,
                          }}
                        >
                          {tx.type === 'transfer' ? (
                            <ArrowLeftRight className="w-4 h-4 text-sky-500" />
                          ) : (
                            <CategoryIcon icon={cat?.emoji || 'Receipt'} className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                            {tx.note || cat?.name || 'Sin categoría'}
                          </div>
                          <div className="text-xs text-slate-400 dark:text-zinc-400 truncate">
                            {cat?.name || acc?.name || 'Sin categoría'}
                            {toAcc ? ` → ${toAcc.name}` : acc && cat ? ` · ${acc.name}` : ''}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            tx.type === 'income'
                              ? 'text-[#16A34A] dark:text-[var(--acc-text)]'
                              : tx.type === 'expense'
                              ? 'text-[#EF4444]'
                              : 'text-sky-500 dark:text-sky-400'
                          }`}
                        >
                          {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                          {formatCurrency(tx.amount, tx.currency, { hide })}
                        </div>
                        <div className="text-[11px] text-slate-400">{timeStr}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      {/* Top Bar */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="p-2 -ml-2 rounded-full text-slate-700 dark:text-white hover:bg-black/5 dark:hover:bg-white/10"
          aria-label="Volver"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Movimientos
        </h1>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openExportSheet}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/15 flex items-center justify-center text-slate-700 dark:text-white"
            aria-label="Exportar movimientos"
            title="Exportar CSV por fecha"
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
            aria-label="Ayuda"
          >
            <span className="text-[16px] font-black leading-none select-none">?</span>
          </button>
        </div>
      </header>

      {/* Search + Funnel */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar movimiento..."
            className="w-full pl-11 pr-4 py-3 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[var(--acc-border)]"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`w-11 h-11 rounded-full flex items-center justify-center border transition ${
            showFilters
              ? 'bg-[var(--acc-primary)] border-[var(--acc-primary)] text-[var(--acc-on-primary)]'
              : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/5 text-slate-700 dark:text-zinc-200'
          }`}
          title="Filtros"
          aria-label="Filtros"
        >
          <Filter className="w-4 h-4" />
        </button>
      </div>

      {showFilters && (
        <div className="grid grid-cols-3 gap-2 p-3 rounded-2xl bg-white border border-slate-200">
          <StyledSelect
            compact
            title="Filtrar por tipo"
            value={typeFilter}
            onChange={(val) => setTypeFilter(val as 'all' | TransactionType)}
            options={[
              { value: 'all', label: 'Todos' },
              { value: 'expense', label: 'Egresos' },
              { value: 'income', label: 'Ingresos' },
              { value: 'transfer', label: 'Transfer.' },
            ]}
          />

          <StyledSelect
            compact
            title="Filtrar por cuenta"
            value={accountFilter}
            onChange={setAccountFilter}
            options={[
              { value: 'all', label: 'Cuentas' },
              ...accounts.map((a) => ({
                value: a.id,
                label: a.name,
                subtitle: a.currency,
                icon: (
                  <BankAvatar
                    name={a.name}
                    institution={a.institution}
                    group={a.group}
                    currency={a.currency}
                    color={a.color}
                    size="xs"
                  />
                ),
              })),
            ]}
          />

          <StyledSelect
            compact
            title="Filtrar por moneda"
            value={currencyFilter}
            onChange={(val) => setCurrencyFilter(val as 'all' | Currency)}
            options={[
              { value: 'all', label: 'Moneda' },
              { value: 'VES', label: 'VES' },
              { value: 'USD', label: 'USD' },
              { value: 'USDT', label: 'USDT' },
              { value: 'EUR', label: 'EUR' },
            ]}
          />
        </div>
      )}

      {/* Quick Action Circles (+ Movimiento, ⇄ Transferir) */}
      <div className="flex items-center gap-6 px-1">
        <button
          type="button"
          onClick={() => openQuickEntry({ tab: 'manual', type: 'expense' })}
          className="flex flex-col items-center gap-1.5"
        >
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-800 dark:text-white hover:border-[var(--acc-border)]">
            <Plus className="w-6 h-6" />
          </div>
          <span className="text-xs text-slate-600 dark:text-zinc-300">Movimiento</span>
        </button>

        <button
          type="button"
          onClick={() => openQuickEntry({ tab: 'manual', type: 'transfer' })}
          className="flex flex-col items-center gap-1.5"
        >
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-800 dark:text-white hover:border-[var(--acc-border)]">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <span className="text-xs text-slate-600 dark:text-zinc-300">Transferir</span>
        </button>
      </div>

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

      {/* Ingresos / Egresos Summary */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/ingresos"
          className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4"
        >
          <div className="flex items-center gap-2 mb-2.5">
            <div className="w-7 h-7 rounded-full bg-[var(--acc-primary)] flex items-center justify-center text-white">
              <ArrowUp className="w-4 h-4" />
            </div>
            <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
              Ingresos
            </span>
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(monthSummary.income, settings.displayCurrency, {
              hide,
              spaceAfterSymbol: true,
            })}
          </div>
        </Link>

        <Link
          href="/egresos"
          className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4"
        >
          <div className="flex items-center gap-2 mb-2.5">
            <div className="w-7 h-7 rounded-full bg-[#DC2626] flex items-center justify-center text-white">
              <ArrowDown className="w-4 h-4" />
            </div>
            <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
              Egresos
            </span>
          </div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatCurrency(monthSummary.expense, settings.displayCurrency, {
              hide,
              spaceAfterSymbol: true,
            })}
          </div>
        </Link>
      </div>

      {/* Pending Auto-Deductions Section */}
      {pendingScheduled.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Programados (pendientes)
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[var(--acc-soft-bg)] text-[10px] font-bold text-[var(--acc-text)]">
                {pendingScheduled.length}
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              Aún no afecta tu balance
            </span>
          </div>

          <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {pendingScheduled.map((item) => {
              const acc = accountMap.get(item.accountId);
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <BankAvatar
                      name={acc?.name}
                      institution={acc?.institution}
                      icon={acc?.icon}
                      color={acc?.color}
                      group={acc?.group}
                      currency={acc?.currency}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 flex-wrap">
                        <span>
                          Se descuenta el {formatGroupDateLabel(item.scheduledDate, todayIso)}
                          {formatScheduledTime(item.scheduledTime)}
                        </span>
                        {acc && <span>· {acc.name}</span>}
                        {item.repeatMonthly && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold">
                            <Repeat className="w-2.5 h-2.5" /> Mensual
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold text-[#EF4444] tabular-nums mr-1">
                      -{formatCurrency(item.amount, item.currency, { hide })}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleExecuteScheduledNow(item)}
                      className="w-8 h-8 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center"
                      title="Descontar ya"
                      aria-label="Descontar ya"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteScheduled(item)}
                      className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-500 flex items-center justify-center"
                      title="Cancelar"
                      aria-label="Cancelar descuento programado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Historial Header + View Switcher */}
      <div className="flex items-center justify-between pt-1">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">Historial</h2>
        <div className="inline-flex rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-1">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3 py-1.5 rounded-full transition ${
              viewMode === 'list'
                ? 'bg-slate-200 dark:bg-[#2A2A2E] text-slate-900 dark:text-white'
                : 'text-slate-400'
            }`}
            aria-label="Vista lista"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('calendar')}
            className={`px-3 py-1.5 rounded-full transition ${
              viewMode === 'calendar'
                ? 'bg-slate-200 dark:bg-[#2A2A2E] text-slate-900 dark:text-white'
                : 'text-slate-400'
            }`}
            aria-label="Vista calendario"
          >
            <Calendar className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Calendar View (Matching reference screenshots: bordered grid + amounts + list underneath) */}
      {viewMode === 'calendar' && (
        <div className="space-y-4">
          <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-3.5 space-y-3">
            <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
              {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {calendarDays.map((day, idx) => {
                if (!day) return <div key={`empty-${idx}`} />;
                const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
                const info = dayStatsMap.get(iso);
                const isSelected = selectedDay === iso;
                const isToday = iso === todayIso;
                const hasActivity = Boolean(info);

                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDay((prev) => (prev === iso ? null : iso))}
                    className={`h-14 rounded-xl border flex flex-col items-center justify-center gap-0.5 px-0.5 transition ${
                      isSelected
                        ? 'border-[var(--acc-border)] bg-[var(--acc-soft-bg)] text-slate-900 dark:text-white font-extrabold'
                        : isToday
                        ? 'border-slate-300 dark:border-white/25 bg-slate-50 dark:bg-[#1E1E22] text-slate-900 dark:text-white font-extrabold'
                        : 'border-slate-200/70 dark:border-white/[0.06] text-slate-600 dark:text-zinc-200 font-semibold'
                    }`}
                  >
                    <span className="text-xs leading-none tabular-nums">{day}</span>
                    {hasActivity && info?.hasNonTransfer ? (
                      <span
                        className={`text-[10px] leading-none font-bold tabular-nums truncate max-w-full ${
                          info.net < 0
                            ? 'text-[#EF4444]'
                            : 'text-[#16A34A] dark:text-[var(--acc-text)]'
                        }`}
                      >
                        {formatCompactDay(info.net, settings.displayCurrency, hide)}
                      </span>
                    ) : hasActivity ? (
                      <span className="mt-0.5 w-1.5 h-1.5 rounded-full bg-sky-400" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDay && (
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Movimientos del {formatGroupDateLabel(selectedDay, todayIso)}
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
        </div>
      )}

      {/* List always shown below calendar or standalone */}
      {renderTransactionList()}

      {/* Date-Range Export Bottom Sheet */}
      {exportOpen && (
        <div
          onClick={() => setExportOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 border-t sm:border border-slate-200/80 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Exportar movimientos
              </h2>
              <button
                type="button"
                onClick={() => setExportOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Presets */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'month', label: 'Este mes' },
                { id: '7d', label: 'Últimos 7 días' },
                { id: '30d', label: 'Últimos 30 días' },
                { id: 'all', label: 'Todo' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyExportPreset(p.id as 'month' | '7d' | '30d' | 'all')}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                    (p.id === 'all' && exportAllDates)
                      ? 'bg-[var(--acc-primary)] border-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      : 'bg-slate-50 dark:bg-[#1D1D20] text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* From / To Date Pickers */}
            {!exportAllDates && (
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setExportPickerTarget('from')}
                  className="rounded-2xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 p-3 text-left"
                >
                  <div className="text-[11px] font-medium text-slate-400">Desde</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                    <span>{exportFrom ? formatFullDateLabel(exportFrom) : 'Elegir'}</span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setExportPickerTarget('to')}
                  className="rounded-2xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 p-3 text-left"
                >
                  <div className="text-[11px] font-medium text-slate-400">Hasta</div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                    <span>{exportTo ? formatFullDateLabel(exportTo) : 'Elegir'}</span>
                  </div>
                </button>
              </div>
            )}

            {/* Live Count & Totals Preview */}
            <div className="rounded-2xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200/70 dark:border-white/5 p-3.5 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">
                  {exportTxs.length}{' '}
                  {exportTxs.length === 1 ? 'movimiento encontrado' : 'movimientos encontrados'}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Formato CSV compatible con Excel
                </div>
              </div>
              <div className="text-right text-[11px] font-bold tabular-nums space-y-0.5">
                <div className="text-[#16A34A] dark:text-[var(--acc-text)]">
                  +{formatCurrency(exportTotals.income, settings.displayCurrency, { hide })}
                </div>
                <div className="text-[#EF4444]">
                  -{formatCurrency(exportTotals.expense, settings.displayCurrency, { hide })}
                </div>
              </div>
            </div>

            {/* Export Action Buttons */}
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={exportBusy}
                onClick={handleSaveExportCsv}
                className="h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>Guardar CSV (Descargas)</span>
              </button>
              <button
                type="button"
                disabled={exportBusy}
                onClick={handleShareExportCsv}
                className="h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.08] text-slate-800 dark:text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Share2 className="w-4 h-4" />
                <span>Compartir CSV</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Date Picker Sheets */}
      <DatePickerSheet
        open={exportPickerTarget !== null}
        value={exportPickerTarget === 'from' ? exportFrom : exportTo}
        title={exportPickerTarget === 'from' ? 'Desde qué fecha' : 'Hasta qué fecha'}
        onClose={() => setExportPickerTarget(null)}
        onSelect={(iso) => {
          if (exportPickerTarget === 'from') {
            setExportFrom(iso);
            if (exportTo && iso > exportTo) setExportTo(iso);
          } else if (exportPickerTarget === 'to') {
            setExportTo(iso);
            if (exportFrom && iso < exportFrom) setExportFrom(iso);
          }
          setExportPickerTarget(null);
        }}
      />

      <HelpSheet
        open={helpOpen}
        title="Ayuda: Movimientos"
        items={MOVIMIENTOS_HELP_ITEMS}
        onClose={() => setHelpOpen(false)}
      />
    </div>
  );
}

export default function MovimientosPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-xs text-slate-400">
          Cargando movimientos...
        </div>
      }
    >
      <MovimientosContent />
    </Suspense>
  );
}
