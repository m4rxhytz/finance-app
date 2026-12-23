'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowUpDown,
  ChevronLeft,
  Eye,
  EyeOff,
  LayoutGrid,
  Smartphone,
  Star,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BankAvatar } from '@/components/BankLogo';
import { CurrencyFlagBadge } from '@/components/CurrencyFlagBadge';
import { HalfDonutChart } from '@/components/HalfDonutChart';
import { HelpSheet } from '@/components/HelpSheet';
import { db } from '@/lib/db';
import {
  convertAccountsToUsdAtRate,
  convertAmount,
  formatCurrency,
  isCashUsdAccount,
} from '@/lib/rates';
import type { Account, BalanceRatePill, Currency } from '@/types/finance';

const CUENTAS_HELP_ITEMS = [
  {
    heading: 'Orden de cuentas y favoritas',
    text: 'Por defecto verás primero Efectivo (USD), luego Efectivo (Bs) y por último tus cuentas bancarias. Toca la estrella en cualquier cuenta para fijarla siempre de primera.',
  },
  {
    heading: 'Selector USD / EUR / USDT',
    text: 'Cambia únicamente la tasa con la que se calcula el Balance total superior en dólares ($), sin alterar el formato de las cuentas de abajo.',
  },
  {
    heading: 'Cuentas ilimitadas',
    text: 'Puedes crear todas las cuentas bancarias, billeteras digitales, cripto o efectivo que necesites desde el botón +.',
  },
];

function getAccountPriorityRank(acc: Account): number {
  if (acc.group === 'cash' && acc.currency === 'USD') return 0;
  if (acc.group === 'cash' && acc.currency === 'VES') return 1;
  if (acc.group === 'cash') return 2;
  if (acc.group === 'international') return 3;
  if (acc.group === 'crypto') return 4;
  return 5; // national banks last
}

function CuentasContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    accounts,
    balances,
    rates,
    settings,
    updateSettings,
    openBankScan,
  } = useApp();

  const [currFilter, setCurrFilter] = useState<'all' | Currency>('all');
  const [sortMode, setSortMode] = useState<'default' | 'balance' | 'favorites'>(
    'default'
  );
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    const c = searchParams.get('currency');
    if (c === 'VES' || c === 'USD' || c === 'USDT' || c === 'EUR') {
      setCurrFilter(c);
    }
  }, [searchParams]);

  const rawRatePill: BalanceRatePill = settings.balanceRatePill || 'USD';
  const ratePill: 'USD' | 'EUR' | 'USDT' =
    rawRatePill === 'EUR' || rawRatePill === 'USDT' ? rawRatePill : 'USD';
  const hide = settings.hideBalances;

  const filteredAccounts = useMemo(() => {
    const base =
      currFilter === 'all'
        ? accounts
        : accounts.filter((a) => a.currency === currFilter);

    const copy = [...base];
    if (sortMode === 'balance') {
      copy.sort((a, b) => {
        const favDiff = Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
        if (favDiff !== 0) return favDiff;
        const va = convertAmount(balances[a.id] ?? 0, a.currency, 'USD', rates, 'bcv');
        const vb = convertAmount(balances[b.id] ?? 0, b.currency, 'USD', rates, 'bcv');
        return vb - va;
      });
    } else {
      // Both 'default' and 'favorites' always place favorites first, then Efectivo USD -> Efectivo Bs -> Banks
      copy.sort((a, b) => {
        const favDiff = Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
        if (favDiff !== 0) return favDiff;
        const rankDiff = getAccountPriorityRank(a) - getAccountPriorityRank(b);
        if (rankDiff !== 0) return rankDiff;
        return a.name.localeCompare(b.name);
      });
    }
    return copy;
  }, [accounts, currFilter, sortMode, balances, rates]);

  // Top hero balance always rendered in USD ($), with physical cash USD valued at USDT rate
  const totalBalanceUsd = useMemo(() => {
    let ves = 0;
    let usd = 0;
    let cashUsd = 0;
    let usdt = 0;
    let eur = 0;
    for (const acc of filteredAccounts) {
      const bal = balances[acc.id] ?? 0;
      if (acc.currency === 'VES') ves += bal;
      else if (acc.currency === 'USD') {
        if (isCashUsdAccount(acc)) cashUsd += bal;
        else usd += bal;
      } else if (acc.currency === 'USDT') usdt += bal;
      else if (acc.currency === 'EUR') eur += bal;
    }
    return convertAccountsToUsdAtRate(ves, usd, usdt, eur, ratePill, rates, cashUsd);
  }, [filteredAccounts, balances, ratePill, rates]);

  const donutSegments = useMemo(
    () =>
      filteredAccounts
        .map((acc) => ({
          id: acc.id,
          color: acc.color || '#27272A',
          value: Math.max(
            0,
            convertAmount(balances[acc.id] ?? 0, acc.currency, 'USD', rates, 'bcv')
          ),
        }))
        .filter((s) => s.value > 0),
    [filteredAccounts, balances, rates]
  );

  const toggleFavorite = async (acc: Account, e: React.MouseEvent) => {
    e.stopPropagation();
    await db.accounts.update(acc.id, { favorite: !acc.favorite });
  };

  const cycleSort = () => {
    setSortMode((prev) =>
      prev === 'default' ? 'balance' : prev === 'balance' ? 'favorites' : 'default'
    );
  };

  return (
    <div className="px-4 pt-3 pb-24 space-y-6">
      {/* Top Bar */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="p-2 -ml-2 rounded-full text-slate-700 dark:text-white hover:bg-white/10"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <h1 className="text-lg font-bold text-slate-900 dark:text-white">Cuentas</h1>

        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </button>
      </header>

      {/* Filter Pill Tabs (Todas | Bolívares | Dólares | USDT | EUR) */}
      <div className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {(
          [
            { id: 'all', label: 'Todas', prefix: 'grid' },
            { id: 'VES', label: 'Bolívares', prefix: 'Bs' },
            { id: 'USD', label: 'Dólares', prefix: '$' },
            { id: 'USDT', label: 'USDT', prefix: '₮' },
            { id: 'EUR', label: 'Euros', prefix: '€' },
          ] as const
        ).map((tab) => {
          const active = currFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCurrFilter(tab.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition ${
                active
                  ? 'bg-slate-200 dark:bg-[#27272A] text-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {tab.prefix === 'grid' ? (
                <LayoutGrid className="w-3.5 h-3.5" />
              ) : (
                <span className="font-bold">{tab.prefix}</span>
              )}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Half-Donut + Total Balance Hero (Centered 180°, Always USD $) */}
      <div className="flex flex-col items-center pt-1 pb-1 space-y-3">
        <HalfDonutChart segments={donutSegments} size={256} strokeWidth={22}>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-300">
            <span>Balance total</span>
            <button
              type="button"
              onClick={() => updateSettings({ hideBalances: !hide })}
              aria-label="Mostrar u ocultar balances"
            >
              {hide ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="text-3xl font-extrabold text-slate-900 dark:text-white tabular-nums tracking-tight mt-0.5">
            {formatCurrency(totalBalanceUsd, 'USD', { hide })}
          </div>
        </HalfDonutChart>

        <div className="flex items-center justify-center gap-1.5 flex-wrap">
          {(['USD', 'EUR', 'USDT'] as BalanceRatePill[]).map((curr) => (
            <button
              key={curr}
              type="button"
              onClick={() => updateSettings({ balanceRatePill: curr })}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                ratePill === curr
                  ? 'bg-white dark:bg-[#1E1E22] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-400 opacity-75'
              }`}
            >
              <CurrencyFlagBadge currency={curr} size="xs" />
              <span>{curr}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Count & Sort Header */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-zinc-300 px-1">
        <span className="truncate">
          {filteredAccounts.length}{' '}
          {filteredAccounts.length === 1 ? 'cuenta' : 'cuentas'} · Ilimitadas
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={openBankScan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] font-semibold"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Detectar apps</span>
          </button>
          <button
            type="button"
            onClick={cycleSort}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 font-medium"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>
              {sortMode === 'default'
                ? 'Ordenar'
                : sortMode === 'balance'
                ? 'Mayor saldo'
                : 'Favoritas'}
            </span>
          </button>
        </div>
      </div>

      {/* Unified Accounts Card List — always USD equivalent (never € / USDT on VES or USD rows) */}
      <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
        {filteredAccounts.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            Sin cuentas en esta moneda. Toca + para agregar una.
          </div>
        ) : (
          filteredAccounts.map((acc) => {
            const bal = balances[acc.id] ?? 0;
            const eqUsd = convertAmount(bal, acc.currency, 'USD', rates, 'bcv');

            return (
              <div
                key={acc.id}
                onClick={() => router.push(`/cuentas/detalle?id=${encodeURIComponent(acc.id)}`)}
                className="px-4 py-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 transition"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <BankAvatar
                    name={acc.name}
                    institution={acc.institution}
                    icon={acc.icon}
                    color={acc.color}
                    group={acc.group}
                    currency={acc.currency}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {acc.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums truncate flex items-center gap-1.5">
                      <span>
                        {formatCurrency(bal, acc.currency, { hide })}
                        {acc.currency !== 'USD' &&
                          ` ≈ ${formatCurrency(eqUsd, 'USD', { hide })}`}
                      </span>
                      {isCashUsdAccount(acc) && (
                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-bold shrink-0">
                          Tasa USDT
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => toggleFavorite(acc, e)}
                  className={`p-2 rounded-full transition ${
                    acc.favorite
                      ? 'text-[var(--acc-text)]'
                      : 'text-slate-400 dark:text-zinc-500 hover:text-amber-400'
                  }`}
                  aria-label="Marcar favorita"
                >
                  <Star
                    className="w-5 h-5"
                    fill={acc.favorite ? 'currentColor' : 'none'}
                  />
                </button>
              </div>
            );
          })
        )}
      </div>

      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ayuda de Cuentas"
        items={CUENTAS_HELP_ITEMS}
      />
    </div>
  );
}

export default function CuentasPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-xs text-slate-400">
          Cargando cuentas...
        </div>
      }
    >
      <CuentasContent />
    </Suspense>
  );
}
