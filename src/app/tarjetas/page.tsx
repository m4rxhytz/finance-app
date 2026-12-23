'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, CreditCard as CardIcon, Plus, Trash2, X } from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId } from '@/lib/db';
import { formatCurrency } from '@/lib/rates';
import type { Currency } from '@/types/finance';

export default function TarjetasPage() {
  const router = useRouter();
  const { creditCards, settings } = useApp();

  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [bank, setBank] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [limitAmount, setLimitAmount] = useState('');
  const [usedAmount, setUsedAmount] = useState('0');
  const [cutoffDay, setCutoffDay] = useState('25');
  const [dueDay, setDueDay] = useState('5');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Number.parseFloat(limitAmount.replace(',', '.'));
    const used = Number.parseFloat(usedAmount.replace(',', '.')) || 0;
    if (!name.trim() || !Number.isFinite(limit) || limit <= 0) return;

    await db.creditCards.put({
      id: generateId('card'),
      name: name.trim(),
      bank: bank.trim() || name.trim(),
      currency,
      limitAmount: limit,
      usedAmount: used,
      cutoffDay: Number.parseInt(cutoffDay, 10) || 25,
      dueDay: Number.parseInt(dueDay, 10) || 5,
      color: '#27272A',
      createdAt: new Date().toISOString(),
    });
    setName('');
    setBank('');
    setLimitAmount('');
    setUsedAmount('0');
    setModalOpen(false);
  };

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
          Tarjetas de crédito
        </h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="w-9 h-9 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] flex items-center justify-center"
        >
          <Plus className="w-5 h-5" />
        </button>
      </header>

      {creditCards.length === 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center flex flex-col items-center space-y-3">
          <CardIcon className="w-8 h-8 text-slate-400" />
          <p className="text-sm font-semibold text-slate-800 dark:text-white">
            Sin tarjetas registradas
          </p>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Controla límites, fechas de corte y saldo disponible sin costo adicional.
          </p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-5 py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-semibold"
          >
            Agregar tarjeta
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {creditCards.map((c) => {
            const pct = Math.min(
              100,
              Math.round((c.usedAmount / Math.max(c.limitAmount, 1)) * 100)
            );
            const available = Math.max(0, c.limitAmount - c.usedAmount);

            return (
              <div
                key={c.id}
                className="rounded-[22px] bg-gradient-to-br from-[#18181B] to-[#27272A] border border-white/10 p-5 space-y-4 text-white"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs text-zinc-400">{c.bank}</div>
                    <div className="text-base font-bold">{c.name}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDialog({
                        title: '¿Eliminar tarjeta?',
                        message: `Se eliminará "${c.name}".`,
                        confirmText: 'Eliminar',
                        cancelText: 'Cancelar',
                        tone: 'danger',
                      });
                      if (!ok) return;
                      await db.creditCards.delete(c.id);
                      showToast('Tarjeta eliminada', 'info');
                    }}
                    className="p-1.5 text-zinc-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-end justify-between">
                  <div>
                    <span className="text-[11px] text-zinc-400 block">Disponible</span>
                    <span className="text-2xl font-extrabold font-mono text-[var(--acc-text)]">
                      {formatCurrency(available, c.currency, {
                        hide: settings.hideBalances,
                      })}
                    </span>
                  </div>
                  <div className="text-right text-xs text-zinc-300 font-mono">
                    Límite: {formatCurrency(c.limitAmount, c.currency, { hide: settings.hideBalances })}
                  </div>
                </div>

                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[var(--acc-primary)] rounded-full"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex justify-between text-[11px] text-zinc-400">
                  <span>Corte: día {c.cutoffDay}</span>
                  <span>Pago: día {c.dueDay}</span>
                  <span>Uso: {pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
              <h3 className="text-base font-extrabold text-slate-900">
                Nueva tarjeta
              </h3>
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
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nombre (Ej. Zinli Virtual)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
              />
              <input
                type="text"
                value={bank}
                onChange={(e) => setBank(e.target.value)}
                placeholder="Banco / Emisor"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  value={limitAmount}
                  onChange={(e) => setLimitAmount(e.target.value)}
                  placeholder="Límite"
                  className="col-span-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200 dark:border-white/10 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[var(--acc-primary)]"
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
                    { value: 'EUR', label: 'EUR' },
                  ]}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="any"
                  value={usedAmount}
                  onChange={(e) => setUsedAmount(e.target.value)}
                  placeholder="Usado"
                  className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-mono text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={cutoffDay}
                  onChange={(e) => setCutoffDay(e.target.value)}
                  placeholder="Día corte"
                  className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
                />
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  placeholder="Día pago"
                  className="px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-semibold"
              >
                Guardar tarjeta
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
