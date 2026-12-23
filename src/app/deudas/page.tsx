'use client';

import Link from 'next/link';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId, getCurrentMonthKey, getTodayIsoDate } from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency } from '@/lib/rates';
import type { Currency } from '@/types/finance';

const DEUDAS_HELP_ITEMS = [
  {
    heading: 'Panel desplegable de Por pagar, Por cobrar y Sin fecha',
    text: 'Toca cualquiera de esos botones circulares para desplegar la lista detallada con monto, día en que prestaste y fecha límite.',
  },
  {
    heading: 'Calendario e historial',
    text: 'Los vencimientos marcados aparecen en el calendario mensual y puedes consultar las deudas ya pagadas en el botón del reloj arriba.',
  },
];

function DeudasContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { debts, rates, settings } = useApp();

  const [monthKey, setMonthKey] = useState('');
  const [todayDay, setTodayDay] = useState(0);
  const [expandedPanel, setExpandedPanel] = useState<
    'payable' | 'receivable' | 'nodate' | null
  >(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [kind, setKind] = useState<'receivable' | 'payable'>('receivable');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [note, setNote] = useState('');
  const [dateLent, setDateLent] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [datePickerTarget, setDatePickerTarget] = useState<'lent' | 'due' | null>(null);

  useEffect(() => {
    setMonthKey(getCurrentMonthKey());
    setTodayDay(new Date().getDate());
    setDateLent(getTodayIsoDate());
  }, []);

  useEffect(() => {
    const newKind = searchParams.get('new');
    const noteParam = searchParams.get('note');
    if (newKind === 'payable' || newKind === 'receivable') {
      setKind(newKind);
      if (noteParam) setNote(noteParam);
      setModalOpen(true);
    }
  }, [searchParams]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(amount.replace(',', '.'));
    if (!person.trim() || !Number.isFinite(num) || num <= 0) return;

    await db.debts.put({
      id: generateId('debt'),
      kind,
      person: person.trim(),
      amount: num,
      currency,
      note: note.trim(),
      dateLent: dateLent || getTodayIsoDate(),
      dueDate: dueDate || undefined,
      paid: false,
      createdAt: new Date().toISOString(),
    });
    setPerson('');
    setAmount('');
    setNote('');
    setDateLent(getTodayIsoDate());
    setDueDate('');
    setModalOpen(false);
  };

  const openNewDebtModal = (presetKind?: 'payable' | 'receivable') => {
    if (presetKind) setKind(presetKind);
    setDateLent(getTodayIsoDate());
    setDueDate('');
    setModalOpen(true);
  };

  const handleDeleteDebt = async (d: { id: string; person: string }) => {
    const ok = await confirmDialog({
      title: '¿Eliminar registro?',
      message: `Se eliminará el registro con ${d.person}.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await db.debts.delete(d.id);
    showToast('Registro eliminado', 'info');
  };

  const totals = useMemo(() => {
    let payable = 0;
    let receivable = 0;
    for (const d of debts) {
      if (d.paid) continue;
      const v = convertAmount(d.amount, d.currency, 'USD', rates, 'bcv');
      if (d.kind === 'payable') payable += v;
      else receivable += v;
    }
    return { payable, receivable };
  }, [debts, rates]);

  const panelItems = useMemo(() => {
    if (!expandedPanel) return [];
    return debts.filter((d) => {
      if (d.paid) return false;
      if (expandedPanel === 'payable') return d.kind === 'payable';
      if (expandedPanel === 'receivable') return d.kind === 'receivable';
      return !d.dueDate;
    });
  }, [debts, expandedPanel]);

  const upcomingMonthDebts = useMemo(() => {
    return debts.filter((d) => {
      if (d.paid) return false;
      if (!d.dueDate) return true;
      return monthKey ? d.dueDate.startsWith(monthKey) : true;
    });
  }, [debts, monthKey]);

  const paidHistory = useMemo(() => debts.filter((d) => d.paid), [debts]);

  const calendarDays = useMemo(() => {
    if (!monthKey) return [];
    const [yStr, mStr] = monthKey.split('-');
    const y = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10) - 1;
    const firstDay = new Date(y, m, 1);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<number | null> = Array(startOffset).fill(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [monthKey]);

  const panelTotalUsd = useMemo(
    () =>
      panelItems.reduce(
        (sum, d) => sum + convertAmount(d.amount, d.currency, 'USD', rates, 'bcv'),
        0
      ),
    [panelItems, rates]
  );

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      {/* Header matching 27_pagar_cobrar.png */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold">Por cobrar / pagar</h1>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="w-9 h-9 rounded-full border border-slate-300 dark:border-white/20 flex items-center justify-center"
            title="Historial pagado"
          >
            <Clock className="w-4 h-4" />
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

      {/* 4 Circular Shortcuts (Por pagar / Por cobrar / Sin fecha act as expandable dropdown triggers) */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() =>
            setExpandedPanel((f) => (f === 'payable' ? null : 'payable'))
          }
          className="flex flex-col items-center gap-1.5"
        >
          <div
            className={`w-14 h-14 rounded-full border flex items-center justify-center transition ${
              expandedPanel === 'payable'
                ? 'bg-rose-500 text-white border-rose-500'
                : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/5'
            }`}
          >
            <ArrowDown className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Por pagar</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setExpandedPanel((f) => (f === 'receivable' ? null : 'receivable'))
          }
          className="flex flex-col items-center gap-1.5"
        >
          <div
            className={`w-14 h-14 rounded-full border flex items-center justify-center transition ${
              expandedPanel === 'receivable'
                ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-[var(--acc-border)]'
                : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/5'
            }`}
          >
            <ArrowUp className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Por cobrar</span>
        </button>

        <button
          type="button"
          onClick={() =>
            setExpandedPanel((f) => (f === 'nodate' ? null : 'nodate'))
          }
          className="flex flex-col items-center gap-1.5"
        >
          <div
            className={`w-14 h-14 rounded-full border flex items-center justify-center transition ${
              expandedPanel === 'nodate'
                ? 'bg-[var(--acc-strong)] text-[var(--acc-soft-text)] border-[var(--acc-border)]'
                : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/5'
            }`}
          >
            <Calendar className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Sin fecha</span>
        </button>

        <Link href="/tarjetas" className="flex flex-col items-center gap-1.5">
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Tarjetas</span>
        </Link>
      </div>

      {/* Expandable Dropdown Panel right beneath the 4 buttons */}
      {expandedPanel && (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-4 space-y-3 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-sm font-extrabold">
                {expandedPanel === 'payable'
                  ? 'Cuentas por pagar'
                  : expandedPanel === 'receivable'
                  ? 'Cuentas por cobrar (Préstamos)'
                  : 'Registros sin fecha de vencimiento'}
              </div>
              <div className="text-[11px] text-slate-400 tabular-nums">
                {panelItems.length} {panelItems.length === 1 ? 'registro' : 'registros'} · Total{' '}
                {formatCurrency(panelTotalUsd, 'USD', { hide: settings.hideBalances })}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                openNewDebtModal(expandedPanel === 'payable' ? 'payable' : 'receivable')
              }
              className="px-3 py-1.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              + Nuevo
            </button>
          </div>

          {panelItems.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-4">
              No hay registros activos en esta sección.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/5">
              {panelItems.map((d) => {
                const lent = d.dateLent || d.createdAt.slice(0, 10);
                return (
                  <div
                    key={d.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await db.debts.update(d.id, { paid: true });
                          showToast('Marcado como pagado', 'success');
                        }}
                        className="w-6 h-6 rounded-full border border-slate-300 dark:border-white/25 flex items-center justify-center shrink-0"
                        title="Marcar pagado"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">{d.person}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {d.kind === 'receivable' ? 'Prestado' : 'Registrado'}: {lent}
                          {' · '}
                          {d.dueDate ? `Vence: ${d.dueDate}` : 'Sin fecha límite'}
                        </div>
                        {d.note && (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-300 truncate">
                            {d.note}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-sm font-extrabold tabular-nums ${
                          d.kind === 'receivable'
                            ? 'text-[#16A34A] dark:text-[var(--acc-text)]'
                            : 'text-[#EF4444]'
                        }`}
                      >
                        {formatCurrency(d.amount, d.currency, {
                          hide: settings.hideBalances,
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteDebt(d)}
                        className="p-1 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Month Pill */}
      <div className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, -1))}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold">
          {monthKey ? formatMonthLabel(monthKey) : '...'}
        </span>
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, 1))}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-6 h-6 rounded-full bg-[#EF4444] text-white flex items-center justify-center">
              <ArrowDown className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-medium">Por pagar</span>
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCurrency(totals.payable, 'USD', { hide: settings.hideBalances })}
          </div>
        </div>

        <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-6 h-6 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
              <ArrowUp className="w-3.5 h-3.5" />
            </span>
            <span className="text-xs font-medium">Por cobrar</span>
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCurrency(totals.receivable, 'USD', { hide: settings.hideBalances })}
          </div>
        </div>
      </div>

      {/* Monthly Calendar Card */}
      <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-3">
        <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
          {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
          {calendarDays.map((day, idx) => {
            if (!day) return <div key={`empty-${idx}`} />;
            const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
            const hasDue = debts.some((d) => !d.paid && d.dueDate === iso);
            const isToday = monthKey === getCurrentMonthKey() && day === todayDay;
            return (
              <div
                key={iso}
                className={`h-9 rounded-xl flex flex-col items-center justify-center font-medium ${
                  isToday
                    ? 'border border-slate-900 dark:border-[var(--acc-border)] font-bold'
                    : 'bg-slate-50 dark:bg-[#1D1D20]/70'
                }`}
              >
                <span>{day}</span>
                {hasDue && <span className="w-1 h-1 rounded-full bg-[var(--acc-primary)]" />}
              </div>
            );
          })}
        </div>
      </div>

      {/* Upcoming Debts List */}
      {upcomingMonthDebts.length === 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-8 text-center space-y-2">
          <Calendar className="w-7 h-7 text-slate-400 mx-auto" />
          <div className="text-sm font-bold">Sin pagos próximos</div>
          <p className="text-xs text-slate-400">
            Toca + para registrar un préstamo, fiado o deuda.
          </p>
        </div>
      ) : (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
          {upcomingMonthDebts.map((d) => {
            const lent = d.dateLent || d.createdAt.slice(0, 10);
            return (
              <div
                key={d.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={async () => {
                      await db.debts.update(d.id, { paid: true });
                      showToast('Marcado como pagado', 'success');
                    }}
                    className="w-7 h-7 rounded-full border border-slate-300 dark:border-white/25 flex items-center justify-center shrink-0"
                    aria-label="Marcar pagado"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">{d.person}</div>
                    <div className="text-xs text-slate-400 truncate">
                      {d.note || (d.kind === 'receivable' ? 'Por cobrar' : 'Por pagar')}
                      {` · Día ${lent}`}
                      {d.dueDate ? ` · Vence ${d.dueDate}` : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      d.kind === 'receivable'
                        ? 'text-[#16A34A] dark:text-[var(--acc-text)]'
                        : 'text-[#EF4444]'
                    }`}
                  >
                    {formatCurrency(d.amount, d.currency, {
                      hide: settings.hideBalances,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteDebt(d)}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => openNewDebtModal()}
        className="fixed right-5 bottom-6 z-30 w-14 h-14 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-xl flex items-center justify-center"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Settled History Drawer */}
      {historyOpen && (
        <div
          onClick={() => setHistoryOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[82vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Historial pagado</h3>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {paidHistory.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">
                No tienes deudas o préstamos liquidados todavía.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {paidHistory.map((d) => (
                  <div key={d.id} className="py-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-bold line-through opacity-75">
                        {d.person}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {d.dateLent || d.createdAt.slice(0, 10)} ·{' '}
                        {formatCurrency(d.amount, d.currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => db.debts.update(d.id, { paid: false })}
                      className="px-3 py-1 rounded-full bg-slate-100 dark:bg-[#1D1D20] text-[11px] font-semibold"
                    >
                      Reactivar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Nuevo Cobrar / Pagar Modal */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Nuevo Cobrar / Pagar</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3">
              <div className="rounded-full bg-slate-100 p-1 grid grid-cols-2">
                <button
                  type="button"
                  onClick={() => setKind('receivable')}
                  className={`py-2 rounded-full text-xs font-bold transition ${
                    kind === 'receivable'
                      ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      : 'text-slate-500'
                  }`}
                >
                  Por cobrar (Me deben)
                </button>
                <button
                  type="button"
                  onClick={() => setKind('payable')}
                  className={`py-2 rounded-full text-xs font-bold transition ${
                    kind === 'payable' ? 'bg-[#EF4444] text-white' : 'text-slate-500'
                  }`}
                >
                  Por pagar (Debo)
                </button>
              </div>
              <input
                type="text"
                required
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="Persona o comercio"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Monto"
                  className="col-span-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200 dark:border-white/10 text-sm tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-[var(--acc-primary)]"
                />
                <StyledSelect
                  compact
                  title="Moneda"
                  value={currency}
                  onChange={(v) => setCurrency(v as Currency)}
                  triggerClassName="w-full py-2.5 px-3 rounded-xl font-bold"
                  options={[
                    { value: 'USD', label: 'USD' },
                    { value: 'VES', label: 'VES' },
                    { value: 'USDT', label: 'USDT' },
                    { value: 'EUR', label: 'EUR' },
                  ]}
                />
              </div>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Concepto (Presté, Fiado, etc.)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[var(--acc-primary)]"
              />

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    {kind === 'receivable' ? 'Fecha prestado' : 'Fecha registrado'}
                  </label>
                  <button
                    type="button"
                    onClick={() => setDatePickerTarget('lent')}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 text-left flex items-center justify-between"
                  >
                    <span>{dateLent || 'Hoy'}</span>
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">
                    Vencimiento (opcional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setDatePickerTarget('due')}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 text-left flex items-center justify-between"
                  >
                    <span className={dueDate ? '' : 'text-slate-400'}>
                      {dueDate || 'Sin fecha'}
                    </span>
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Guardar</span>
              </button>
            </form>
          </div>
        </div>
      )}

      <DatePickerSheet
        open={datePickerTarget !== null}
        value={datePickerTarget === 'due' ? dueDate : dateLent}
        allowClear={datePickerTarget === 'due'}
        title={
          datePickerTarget === 'due'
            ? 'Fecha de vencimiento'
            : kind === 'receivable'
            ? 'Fecha en que prestaste'
            : 'Fecha de registro'
        }
        onSelect={(iso) => {
          if (datePickerTarget === 'due') setDueDate(iso);
          else setDateLent(iso || getTodayIsoDate());
        }}
        onClose={() => setDatePickerTarget(null)}
      />

      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ayuda de Pagar / Cobrar"
        items={DEUDAS_HELP_ITEMS}
      />
    </div>
  );
}

export default function DeudasPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Cargando...</div>}>
      <DeudasContent />
    </Suspense>
  );
}
