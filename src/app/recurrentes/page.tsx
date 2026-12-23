'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, Copy, LayoutGrid, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId, getTodayIsoDate } from '@/lib/db';
import { formatCurrency } from '@/lib/rates';
import type { Currency, RecurringItem } from '@/types/finance';

export default function RecurrentesPage() {
  const router = useRouter();
  const { recurring, accounts, categories, settings } = useApp();

  const [modeTab, setModeTab] = useState<'plantillas' | 'programados'>('plantillas');
  const [filterType, setFilterType] = useState<'all' | 'expense' | 'income'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [accountId, setAccountId] = useState('');
  const [dayOfMonth, setDayOfMonth] = useState('1');
  const [registeredMsg, setRegisteredMsg] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number.parseFloat(amount.replace(',', '.'));
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;

    const acc = accounts.find((a) => a.id === accountId) || accounts[0];
    if (!acc) return;

    await db.recurring.put({
      id: generateId('rec'),
      type,
      title: title.trim(),
      amount: num,
      currency,
      accountId: acc.id,
      categoryId: categories.find((c) => c.type === type)?.id,
      dayOfMonth: Math.min(31, Math.max(1, Number.parseInt(dayOfMonth, 10) || 1)),
      active: modeTab === 'programados',
      createdAt: new Date().toISOString(),
    });
    setTitle('');
    setAmount('');
    setModalOpen(false);
  };

  const handleExecuteNow = async (item: RecurringItem) => {
    await db.transactions.put({
      id: generateId('tx'),
      type: item.type,
      amount: item.amount,
      currency: item.currency,
      accountId: item.accountId,
      categoryId: item.categoryId,
      note: item.title,
      date: getTodayIsoDate(),
      source: 'manual',
      createdAt: new Date().toISOString(),
    });
    setRegisteredMsg(`"${item.title}" registrado en Movimientos.`);
    setTimeout(() => setRegisteredMsg(''), 2500);
    showToast(`"${item.title}" registrado`, 'success');
  };

  const items = recurring.filter((r) =>
    filterType === 'all' ? true : r.type === filterType
  );

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold">Recurrentes</h1>
        <Link
          href="/tasas"
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </Link>
      </header>

      {/* Plantillas | Programados matching 28_recurrentes.png */}
      <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2">
        <button
          type="button"
          onClick={() => setModeTab('plantillas')}
          className={`py-2 rounded-full text-xs font-bold transition ${
            modeTab === 'plantillas'
              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          Plantillas
        </button>
        <button
          type="button"
          onClick={() => setModeTab('programados')}
          className={`py-2 rounded-full text-xs font-bold transition ${
            modeTab === 'programados'
              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          Programados
        </button>
      </div>

      {/* Sub-pills: Todas | Egresos | Ingresos */}
      <div className="flex justify-center">
        <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 inline-flex items-center gap-1">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'expense', label: '↓ Egresos' },
              { id: 'income', label: '↑ Ingresos' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 ${
                filterType === f.id
                  ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {f.id === 'all' && <LayoutGrid className="w-3 h-3" />}
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {registeredMsg && (
        <div className="px-4 py-2.5 rounded-2xl bg-[var(--acc-soft-bg)] text-[var(--acc-text)] text-xs font-semibold flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{registeredMsg}</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center flex flex-col items-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-400">
            <Copy className="w-5 h-5" />
          </div>
          <p className="text-base font-bold">
            {modeTab === 'plantillas' ? 'Sin plantillas' : 'Sin pagos programados'}
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-xs">
            Crea una para registrar de un toque lo que repites seguido (sin límites).
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">{item.title}</div>
                <div className="text-xs text-slate-400">
                  Día {item.dayOfMonth} ·{' '}
                  <span className="font-bold text-slate-800 dark:text-zinc-200 tabular-nums">
                    {formatCurrency(item.amount, item.currency, {
                      hide: settings.hideBalances,
                    })}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExecuteNow(item)}
                  className="px-3.5 py-1.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  Registrar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: '¿Eliminar recurrente?',
                      message: `Se eliminará "${item.title}".`,
                      confirmText: 'Eliminar',
                      cancelText: 'Cancelar',
                      tone: 'danger',
                    });
                    if (!ok) return;
                    await db.recurring.delete(item.id);
                    showToast('Recurrente eliminado', 'info');
                  }}
                  className="p-2 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setAccountId(accounts[0]?.id || '');
          setModalOpen(true);
        }}
        className="fixed right-5 bottom-6 z-30 w-14 h-14 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-xl flex items-center justify-center"
      >
        <Plus className="w-7 h-7" />
      </button>

      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Nueva plantilla recurrente</h3>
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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setType('expense')}
                  className={`py-2.5 rounded-xl text-xs font-bold transition ${
                    type === 'expense'
                      ? 'bg-[#EF4444] text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  Egreso fijo
                </button>
                <button
                  type="button"
                  onClick={() => setType('income')}
                  className={`py-2.5 rounded-xl text-xs font-bold transition ${
                    type === 'income'
                      ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  Ingreso fijo
                </button>
              </div>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Fibra óptica"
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
              <div className="grid grid-cols-2 gap-2">
                <StyledSelect
                  compact
                  title="Cuenta"
                  value={accountId || accounts[0]?.id || ''}
                  onChange={setAccountId}
                  triggerClassName="w-full py-2.5 px-3 rounded-xl"
                  options={accounts.map((a) => ({ value: a.id, label: a.name }))}
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(e.target.value)}
                  placeholder="Día del mes"
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[var(--acc-primary)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold"
              >
                Guardar recurrente
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
