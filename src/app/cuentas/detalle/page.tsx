'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Edit3,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CategoryIcon } from '@/components/CategoryIcon';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { db, getCurrentMonthKey } from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency } from '@/lib/rates';

function DetalleCuentaContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const accountId = searchParams.get('id') || '';

  const {
    accounts,
    categories,
    transactions,
    balances,
    rates,
    settings,
    openAccountModal,
    openQuickEntry,
  } = useApp();

  const [monthKey, setMonthKey] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    setMonthKey(getCurrentMonthKey());
  }, []);

  const account = accounts.find((a) => a.id === accountId) || accounts[0];
  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const accountTxs = useMemo(() => {
    if (!account) return [];
    const q = query.trim().toLowerCase();
    return transactions
      .filter((tx) => {
        if (tx.accountId !== account.id && tx.toAccountId !== account.id) return false;
        if (monthKey && !tx.date.startsWith(monthKey)) return false;
        if (q) {
          const catName = tx.categoryId
            ? categoryMap.get(tx.categoryId)?.name.toLowerCase() || ''
            : '';
          if (!(tx.note || '').toLowerCase().includes(q) && !catName.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [account, transactions, monthKey, query, categoryMap]);

  const monthFlow = useMemo(() => {
    let income = 0;
    let expense = 0;
    if (!account) return { income, expense };
    for (const tx of accountTxs) {
      const val = convertAmount(
        tx.amount,
        tx.currency,
        settings.displayCurrency,
        rates,
        settings.ratePreference
      );
      if (tx.type === 'income' || (tx.type === 'transfer' && tx.toAccountId === account.id)) {
        income += val;
      } else {
        expense += val;
      }
    }
    return { income, expense };
  }, [account, accountTxs, settings.displayCurrency, settings.ratePreference, rates]);

  if (!account) {
    return (
      <div className="p-6 text-center text-sm text-slate-400">
        Cuenta no encontrada.
      </div>
    );
  }

  const bal = balances[account.id] ?? 0;
  const eq = convertAmount(
    bal,
    account.currency,
    settings.displayCurrency,
    rates,
    settings.ratePreference
  );
  const hide = settings.hideBalances;

  const handleDeleteAccount = async () => {
    const ok = await confirmDialog({
      title: '¿Eliminar cuenta?',
      message: `Se eliminará "${account.name}" de tus cuentas.`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await db.accounts.delete(account.id);
    showToast(`Cuenta "${account.name}" eliminada`, 'info');
    router.back();
  };

  return (
    <div className="px-4 pt-3 space-y-5">
      {/* Header matching 15_cuenta_detalle.png */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-lg font-bold truncate px-2">{account.name}</h1>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleDeleteAccount}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center text-rose-500"
            title="Eliminar cuenta"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <Link
            href="/tasas"
            className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
            aria-label="Ayuda"
          >
            <span className="text-[16px] font-black leading-none select-none">?</span>
          </Link>
        </div>
      </header>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar movimiento..."
          className="w-full pl-11 pr-4 py-3 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 text-sm focus:outline-none"
        />
      </div>

      {/* Balance Disponible */}
      <div className="flex items-start justify-between px-1">
        <div>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Balance disponible
          </span>
          <div className="text-3xl font-extrabold tabular-nums mt-0.5">
            {formatCurrency(bal, account.currency, { hide })}
          </div>
          {account.currency !== settings.displayCurrency && (
            <div className="text-xs text-slate-400 tabular-nums">
              ≈ {formatCurrency(eq, settings.displayCurrency, { hide })}
            </div>
          )}
        </div>
        <Wallet className="w-5 h-5 text-slate-400" />
      </div>

      {/* 4 Circular Actions: + Movimiento, ⇄ Transferir, ✎ Editar, 💳 Tarjetas */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          onClick={() =>
            openQuickEntry({
              tab: 'manual',
              type: 'expense',
              accountId: account.id,
              currency: account.currency,
            })
          }
          className="flex flex-col items-center gap-1.5"
        >
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center">
            <Plus className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Movimiento</span>
        </button>

        <button
          type="button"
          onClick={() =>
            openQuickEntry({
              tab: 'manual',
              type: 'transfer',
              accountId: account.id,
              currency: account.currency,
            })
          }
          className="flex flex-col items-center gap-1.5"
        >
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center">
            <ArrowLeftRight className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Transferir</span>
        </button>

        <button
          type="button"
          onClick={() => openAccountModal(account)}
          className="flex flex-col items-center gap-1.5"
        >
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center">
            <Edit3 className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Editar</span>
        </button>

        <Link href="/tarjetas" className="flex flex-col items-center gap-1.5">
          <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <span className="text-[11px] text-slate-600 dark:text-zinc-300">Tarjetas</span>
        </Link>
      </div>

      {/* Month Pill */}
      <div className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-4 py-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, -1))}
          className="p-1 text-slate-500"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold">
          {monthKey ? formatMonthLabel(monthKey) : '...'}
        </span>
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, 1))}
          className="p-1 text-slate-500"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Ingresos / Egresos */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-6 h-6 rounded-full bg-[#16A34A] text-white flex items-center justify-center">
              <ArrowUp className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-medium">Ingresos</span>
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCurrency(monthFlow.income, settings.displayCurrency, { hide })}
          </div>
        </div>

        <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-6 h-6 rounded-full bg-[#EF4444] text-white flex items-center justify-center">
              <ArrowDown className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-medium">Egresos</span>
          </div>
          <div className="text-lg font-extrabold tabular-nums">
            {formatCurrency(monthFlow.expense, settings.displayCurrency, { hide })}
          </div>
        </div>
      </div>

      {/* Historial */}
      <section className="space-y-2.5">
        <h2 className="text-base font-bold">Historial</h2>
        {accountTxs.length === 0 ? (
          <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-8 text-center space-y-2">
            <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center mx-auto text-slate-400">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div className="text-sm font-bold">Sin movimientos</div>
            <p className="text-xs text-slate-400">
              Aquí verás todos los ingresos y egresos de esta cuenta.
            </p>
          </div>
        ) : (
          <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
            {accountTxs.map((tx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => openQuickEntry({ editingTransaction: tx })}
                  className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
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
                        <CategoryIcon icon={cat?.emoji} className="w-4 h-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold truncate">
                        {tx.note || cat?.name || 'Movimiento'}
                      </div>
                      <div className="text-xs text-slate-400">{tx.date}</div>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-bold tabular-nums shrink-0 ${
                      tx.type === 'income'
                        ? 'text-[#16A34A] dark:text-[var(--acc-text)]'
                        : tx.type === 'expense'
                        ? 'text-[#EF4444]'
                        : 'text-sky-400'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                    {formatCurrency(tx.amount, tx.currency, { hide })}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function DetalleCuentaPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Cargando...</div>}>
      <DetalleCuentaContent />
    </Suspense>
  );
}
