'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calculator,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  HandCoins,
  HelpCircle,
  LayoutGrid,
  Plus,
  RefreshCw,
  Repeat,
  ShoppingCart,
  Sparkles,
  Tag,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BankAvatar } from '@/components/BankLogo';
import { BalanceSparkline, type BalancePoint } from '@/components/BalanceSparkline';
import { CategoryIcon } from '@/components/CategoryIcon';
import { CurrencyFlagBadge } from '@/components/CurrencyFlagBadge';
import type { SpotlightStep } from '@/components/SpotlightTour';
import {
  DEFAULT_BALANCE_PILLS,
  DEFAULT_FALLBACK_CRYPTO_PRICES,
  formatCryptoAmount,
  formatExtraCoinAmount,
  formatUsdMarketPrice,
  getBalancePillMeta,
  getExtraCoinUnitUsd,
  isCryptoPill,
} from '@/lib/crypto-catalog';

const AddBalancePickerSheet = dynamic(
  () => import('@/components/ExtraBalancesSheets').then((m) => m.AddBalancePickerSheet),
  { ssr: false }
);
const ExtraBalanceDetailSheet = dynamic(
  () => import('@/components/ExtraBalancesSheets').then((m) => m.ExtraBalanceDetailSheet),
  { ssr: false }
);
const SpotlightTour = dynamic(
  () => import('@/components/SpotlightTour').then((m) => m.SpotlightTour),
  { ssr: false }
);
import {
  convertAccountsToUsdAtRate,
  convertAccountsToVes,
  convertAmount,
  formatCurrency,
  formatRate,
  isCashUsdAccount,
} from '@/lib/rates';
import { notifyBankScanReminderNative } from '@/lib/rates-sync-native';
import { getCurrentMonthKey } from '@/lib/db';
import { shiftMonthKey } from '@/lib/date-utils';
import type {
  BalanceRatePill,
  Currency,
  ExtraBalanceCoin,
  HomeWidgetId,
  ShortcutId,
} from '@/types/finance';

const SHORTCUT_META: Record<
  ShortcutId,
  { label: string; href: string; icon: typeof Calculator; help: string }
> = {
  tasas: {
    label: 'Calculadora',
    href: '/tasas',
    icon: Calculator,
    help: 'Convierte al instante entre bolívares, dólares BCV, euros, USDT o una tasa personalizada.',
  },
  movimientos: {
    label: 'Movimientos',
    href: '/movimientos',
    icon: ArrowLeftRight,
    help: 'Consulta tu historial completo de ingresos, egresos y transferencias con calendario y filtros.',
  },
  cuentas: {
    label: 'Cuentas',
    href: '/cuentas',
    icon: Wallet,
    help: 'Administra tus bancos, efectivo y billeteras con sus balances actualizados.',
  },
  categorias: {
    label: 'Categorías',
    href: '/categorias',
    icon: Tag,
    help: 'Organiza y personaliza tus categorías de ingresos y gastos.',
  },
  recurrentes: {
    label: 'Recurrentes',
    href: '/recurrentes',
    icon: Repeat,
    help: 'Guarda pagos o ingresos repetitivos para registrarlos en un toque.',
  },
  listas: {
    label: 'Lista de com...',
    href: '/listas',
    icon: ShoppingCart,
    help: 'Lleva el control de tus compras pendientes y sus montos estimados.',
  },
  metas: {
    label: 'Metas',
    href: '/metas',
    icon: Target,
    help: 'Crea objetivos de ahorro y visualiza cuánto te falta para lograrlos.',
  },
  deudas: {
    label: 'Pagar/Cobrar',
    href: '/deudas',
    icon: HandCoins,
    help: 'Lleva el registro del dinero que debes o te deben con fechas de vencimiento.',
  },
  tarjetas: {
    label: 'Tarjetas',
    href: '/tarjetas',
    icon: CreditCard,
    help: 'Controla tus tarjetas de crédito, límites disponibles y fechas de corte.',
  },
};

export default function InicioPage() {
  const {
    accounts,
    categories,
    transactions,
    goals,
    recurring,
    creditCards,
    cryptoHoldings,
    balances,
    rates,
    ratesHistory,
    ratesLoading,
    refreshRates,
    settings,
    updateSettings,
    openQuickEntry,
    openBankScan,
    openAccountModal,
    isCloudAdmin,
    isBetaTester,
    activeAnnouncements,
  } = useApp();

  const canUseBetaVisuals = Boolean(isCloudAdmin || isBetaTester);
  const hasNonCashAccounts = useMemo(
    () => accounts.some((a) => a.group !== 'cash'),
    [accounts]
  );

  const [dismissedAnnouncementIds, setDismissedAnnouncementIds] = useState<string[]>([]);
  useEffect(() => {
    try {
      const rawArr = localStorage.getItem('finance_dismissed_ann_ids');
      let ids: string[] = [];
      if (rawArr) {
        const parsed = JSON.parse(rawArr);
        if (Array.isArray(parsed)) {
          ids = parsed.filter((x): x is string => typeof x === 'string');
        }
      }
      const legacy = localStorage.getItem('finance_dismissed_ann_id');
      if (legacy && !ids.includes(legacy)) {
        ids.push(legacy);
      }
      setDismissedAnnouncementIds(ids);
    } catch {
      // ignore storage errors
    }
  }, []);
  const visibleAnnouncement = useMemo(
    () => activeAnnouncements.find((a) => !dismissedAnnouncementIds.includes(a.id)) || null,
    [activeAnnouncements, dismissedAnnouncementIds]
  );

  const [monthKey, setMonthKey] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [detailSheetCurrency, setDetailSheetCurrency] = useState<'VES' | 'USD' | 'USDT' | null>(null);
  const [addBalancePickerOpen, setAddBalancePickerOpen] = useState(false);
  const [activeExtraCoin, setActiveExtraCoin] = useState<ExtraBalanceCoin | null>(null);
  const [extraDisplayMode, setExtraDisplayMode] = useState<Record<string, 'USD' | 'VES'>>({});

  useEffect(() => {
    setMonthKey(getCurrentMonthKey());
  }, []);

  const activePills: BalanceRatePill[] = useMemo(() => {
    const raw = settings.balancePills;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    return DEFAULT_BALANCE_PILLS;
  }, [settings.balancePills]);

  const rawRatePill: BalanceRatePill = settings.balanceRatePill || 'USD';
  const ratePill: BalanceRatePill = activePills.includes(rawRatePill)
    ? rawRatePill
    : activePills[0];
  const hide = settings.hideBalances;

  const currencyTotals = useMemo(() => {
    const sums: Record<Currency, number> = { VES: 0, USD: 0, EUR: 0, USDT: 0 };
    let bankUsd = 0;
    let cashUsd = 0;
    for (const acc of accounts) {
      const bal = balances[acc.id] ?? 0;
      sums[acc.currency] += bal;
      if (acc.currency === 'USD') {
        if (isCashUsdAccount(acc)) cashUsd += bal;
        else bankUsd += bal;
      }
    }
    return { ...sums, bankUsd, cashUsd };
  }, [accounts, balances]);

  const extraBalanceCards: ExtraBalanceCoin[] = useMemo(
    () => settings.extraBalanceCards ?? [],
    [settings.extraBalanceCards]
  );

  const extraCoinTotals = useMemo(() => {
    const totals = new Map<ExtraBalanceCoin, number>();
    for (const h of cryptoHoldings) {
      totals.set(h.coin, (totals.get(h.coin) ?? 0) + (h.amount || 0));
    }
    return totals;
  }, [cryptoHoldings]);

  const extraHoldingsTotalUsd = useMemo(() => {
    let sum = 0;
    for (const [coin, qty] of extraCoinTotals.entries()) {
      if (qty > 0) {
        sum += qty * getExtraCoinUnitUsd(coin, rates);
      }
    }
    return sum;
  }, [extraCoinTotals, rates]);

  // Top hero "Mi balance" always displays in USD ($), with physical cash USD valued at USDT rate
  const heroTotalUsd = useMemo(
    () =>
      convertAccountsToUsdAtRate(
        currencyTotals.VES,
        currencyTotals.bankUsd,
        currencyTotals.USDT,
        currencyTotals.EUR,
        ratePill,
        rates,
        currencyTotals.cashUsd
      ) + extraHoldingsTotalUsd,
    [currencyTotals, ratePill, rates, extraHoldingsTotalUsd]
  );

  const prevMonthKey = useMemo(
    () => (monthKey ? shiftMonthKey(monthKey, -1) : ''),
    [monthKey]
  );

  // Ingresos, Egresos & vs mes pasado always stay in USD at BCV
  const monthFlow = useMemo(() => {
    let income = 0;
    let expense = 0;
    let prevNet = 0;
    const catSpend = new Map<string, number>();

    for (const tx of transactions) {
      const val = convertAmount(tx.amount, tx.currency, 'USD', rates, 'bcv');
      if (monthKey && tx.date.startsWith(monthKey)) {
        if (tx.type === 'income') income += val;
        else if (tx.type === 'expense') {
          expense += val;
          const cid = tx.categoryId || 'cat-exp-otros';
          catSpend.set(cid, (catSpend.get(cid) ?? 0) + val);
        }
      } else if (prevMonthKey && tx.date.startsWith(prevMonthKey)) {
        if (tx.type === 'income') prevNet += val;
        else if (tx.type === 'expense') prevNet -= val;
      }
    }

    const net = income - expense;
    const diffVsLastMonth = net - prevNet;
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const topCats = [...catSpend.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id, value]) => ({
        id,
        name: catMap.get(id)?.name || 'Otros',
        emoji: catMap.get(id)?.emoji || 'Receipt',
        value,
      }));

    return { income, expense, net, diffVsLastMonth, topCats };
  }, [transactions, monthKey, prevMonthKey, rates, categories]);

  const activeCryptoInfo = useMemo(() => {
    if (!isCryptoPill(ratePill)) return null;
    const entry = rates.cryptoPrices?.[ratePill] ?? DEFAULT_FALLBACK_CRYPTO_PRICES[ratePill];
    const meta = getBalancePillMeta(ratePill);
    const amountInCoin = entry.priceUsd > 0 ? heroTotalUsd / entry.priceUsd : 0;
    return {
      coin: ratePill,
      name: meta.name,
      priceUsd: entry.priceUsd,
      changePct: Number.isFinite(entry.change24hPct) ? entry.change24hPct : 0,
      amountInCoin,
    };
  }, [ratePill, rates.cryptoPrices, heroTotalUsd]);

  const activeRateMeta = useMemo(() => {
    if (activeCryptoInfo) {
      return {
        text: `${activeCryptoInfo.name} · ${formatUsdMarketPrice(activeCryptoInfo.priceUsd)}`,
        changePct: activeCryptoInfo.changePct,
      };
    }

    const d = new Date();
    const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const prevRow = ratesHistory.find((r) => r.date < today);

    if (ratePill === 'EUR') {
      const prev =
        prevRow && prevRow.bcvEur > 0 ? prevRow.bcvEur : rates.prevBcvEur ?? 0;
      const pct =
        prev > 0 && rates.bcvEur > 0 ? ((rates.bcvEur - prev) / prev) * 100 : null;
      return { text: `Bs ${formatRate(rates.bcvEur)} / €`, changePct: pct };
    }
    if (ratePill === 'USDT') {
      const prev =
        prevRow && prevRow.usdtBinance > 0
          ? prevRow.usdtBinance
          : rates.prevUsdtBinance ?? 0;
      const pct =
        prev > 0 && rates.usdtBinance > 0
          ? ((rates.usdtBinance - prev) / prev) * 100
          : null;
      return { text: `Bs ${formatRate(rates.usdtBinance)} / USDT`, changePct: pct };
    }
    const prev =
      prevRow && prevRow.bcvUsd > 0 ? prevRow.bcvUsd : rates.prevBcvUsd ?? 0;
    const pct =
      prev > 0 && rates.bcvUsd > 0 ? ((rates.bcvUsd - prev) / prev) * 100 : null;
    return { text: `Bs ${formatRate(rates.bcvUsd)} / $`, changePct: pct };
  }, [activeCryptoInfo, rates, ratesHistory, ratePill]);

  const shortcuts = useMemo(
    () => (settings.homeShortcuts || ['tasas', 'movimientos', 'cuentas']).slice(0, 3),
    [settings.homeShortcuts]
  );

  const inicioTourSteps = useMemo<SpotlightStep[]>(() => {
    const shortcutSteps: SpotlightStep[] = shortcuts
      .map((id, idx) => {
        const meta = SHORTCUT_META[id];
        if (!meta) return null;
        return {
          target: `shortcut-${idx}`,
          title: `Acceso rápido: ${meta.label}`,
          description: meta.help,
          padding: 8,
          radius: 22,
        };
      })
      .filter(Boolean) as SpotlightStep[];

    return [
      {
        target: 'perfil',
        title: 'Tu perfil',
        description:
          'Toca tu foto para cambiar tu nombre, imagen de perfil y ver tus niveles y hábitos financieros.',
        padding: 6,
        radius: 999,
      },
      {
        target: 'asistente',
        title: 'Asistente financiero',
        description:
          'Acceso directo al asistente inteligente de Finanshin (próximamente disponible).',
        padding: 6,
        radius: 999,
      },
      {
        target: 'balance',
        title: 'Mi balance total',
        description:
          'Muestra la suma de todas tus cuentas en tiempo real. Usa el ojito para ocultar los montos y abajo ves la diferencia vs el mes pasado en dólares.',
        padding: 10,
        radius: 20,
      },
      {
        target: 'monedas',
        title: 'Selector de monedas y criptos',
        description:
          'Cambia entre Bs, USD, EUR, USDT o tus criptomonedas favoritas para ver tu saldo convertido y su variación en vivo (Subió o Bajó).',
        padding: 6,
        radius: 22,
      },
      {
        target: 'grafica',
        title: 'Gráfica de evolución',
        description:
          'Refleja cómo sube o baja tu balance durante los últimos 30 días según tus movimientos.',
        padding: 4,
        radius: 16,
      },
      ...shortcutSteps,
      {
        target: 'shortcut-ajustes',
        title: 'Ajustes de Inicio',
        description:
          'Personaliza qué accesos rápidos, monedas del balance y widgets aparecen en esta pantalla.',
        padding: 8,
        radius: 22,
      },
      {
        target: 'ingresos',
        title: 'Ingresos del mes',
        description:
          'Total de dinero que ha entrado este mes (en dólares a tasa BCV). Tócalo para ver el detalle o registrar un ingreso.',
        padding: 6,
        radius: 24,
      },
      {
        target: 'egresos',
        title: 'Egresos del mes',
        description:
          'Total de gastos registrados este mes (en dólares a tasa BCV). Tócalo para revisar tu calendario de gastos o añadir uno.',
        padding: 6,
        radius: 24,
      },
      {
        target: 'mis-balances',
        title: 'Mis balances',
        description:
          'Resume tu dinero separado en Bolívares, Dólares, USDT y cualquier cripto adicional. Toca "Detalles" en una tarjeta para ver cada cuenta.',
        padding: 6,
        radius: 24,
      },
      {
        target: 'agregar-balance',
        title: 'Agregar más balances',
        description:
          'Añade tarjetas extra de euros o criptomonedas populares para llevar su saldo y convertirlo entre USD y Bs.',
        padding: 6,
        radius: 999,
      },
      {
        target: 'fab',
        title: 'Botón de acción rápida (+)',
        description:
          'Úsalo desde cualquier lugar para registrar un nuevo movimiento, transferencia, deuda o usar una plantilla recurrente.',
        padding: 8,
        radius: 999,
      },
      {
        target: 'nav-tabs',
        title: 'Barra de navegación',
        description:
          'Muévete rápido entre Inicio, Presupuestos y el Menú completo con todas las herramientas de Finanshin.',
        padding: 4,
        radius: 18,
      },
    ];
  }, [shortcuts]);

  const recentTxs = useMemo(
    () =>
      [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        .slice(0, 4),
    [transactions]
  );

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const detailAccounts = useMemo(() => {
    if (!detailSheetCurrency) return [];
    return accounts
      .filter((a) => a.currency === detailSheetCurrency)
      .sort((a, b) => {
        const aCash = a.group === 'cash' ? 0 : 1;
        const bCash = b.group === 'cash' ? 0 : 1;
        return aCash - bCash || a.name.localeCompare(b.name);
      });
  }, [accounts, detailSheetCurrency]);

  const heroTotalVes = useMemo(
    () =>
      convertAccountsToVes(
        currencyTotals.VES,
        currencyTotals.USD,
        currencyTotals.USDT,
        currencyTotals.EUR,
        rates
      ) +
      extraHoldingsTotalUsd * (rates.bcvUsd > 0 ? rates.bcvUsd : 1),
    [currencyTotals, rates, extraHoldingsTotalUsd]
  );

  const usdtEquivalentUsd = useMemo(
    () => convertAmount(currencyTotals.USDT, 'USDT', 'USD', rates, 'bcv'),
    [currencyTotals.USDT, rates]
  );

  const vesEquivalentUsd = useMemo(
    () => convertAmount(currencyTotals.VES, 'VES', 'USD', rates, 'bcv'),
    [currencyTotals.VES, rates]
  );

  // First-time onboarding: show interactive Help Tour on Inicio once, then prompt Bank Scan
  useEffect(() => {
    if (settings.firstLaunchHelpShown) return;
    const t = window.setTimeout(() => setHelpOpen(true), 680);
    return () => window.clearTimeout(t);
  }, [settings.firstLaunchHelpShown]);

  // If user has no bank/wallet accounts yet, trigger a gentle reminder notification (max 1/24h)
  useEffect(() => {
    if (hasNonCashAccounts || !settings.firstLaunchHelpShown) return;
    const t = window.setTimeout(() => {
      notifyBankScanReminderNative();
    }, 2800);
    return () => window.clearTimeout(t);
  }, [hasNonCashAccounts, settings.firstLaunchHelpShown]);

  const monthDaysCount = useMemo(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  }, []);

  // Current-month progressive balance history from Day 1 up to TODAY
  const balanceSeries = useMemo<BalancePoint[]>(() => {
    const today = new Date();
    const year = today.getFullYear();
    const monthIdx = today.getMonth();
    const currentDay = today.getDate();
    const toIso = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const accMap = new Map(accounts.map((a) => [a.id, a]));

    const deltaByDate = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type === 'transfer') continue;
      const isCashUsd =
        tx.currency === 'USD' && isCashUsdAccount(accMap.get(tx.accountId));
      const single = convertAccountsToUsdAtRate(
        tx.currency === 'VES' ? tx.amount : 0,
        tx.currency === 'USD' && !isCashUsd ? tx.amount : 0,
        tx.currency === 'USDT' ? tx.amount : 0,
        tx.currency === 'EUR' ? tx.amount : 0,
        ratePill,
        rates,
        isCashUsd ? tx.amount : 0
      );
      const signed = tx.type === 'income' ? single : -single;
      deltaByDate.set(tx.date, (deltaByDate.get(tx.date) ?? 0) + signed);
    }

    const rev: BalancePoint[] = [];
    let running = heroTotalUsd;
    for (let day = currentDay; day >= 1; day--) {
      const iso = toIso(new Date(year, monthIdx, day));
      rev.push({ date: iso, value: running });
      running -= deltaByDate.get(iso) ?? 0;
    }
    return rev.reverse();
  }, [transactions, accounts, heroTotalUsd, rates, ratePill]);

  return (
    <div className="min-h-full">
      {/* Top Hero Forest / Lime Glow */}
      <div className="hero-forest-glow px-4 pt-3 pb-4">
        {/* Header Bar: Avatar Left | Blank Center (No Logo) | Help & AI Assistant Right */}
        <header className="relative flex items-center justify-between mb-6">
          <Link
            href="/perfil-financiero"
            data-tour="perfil"
            className="w-10 h-10 rounded-full p-[1.5px] bg-gradient-to-br from-zinc-400 via-zinc-500 to-zinc-800 dark:from-zinc-600 dark:via-zinc-400 dark:to-white flex items-center justify-center shrink-0"
            title="Perfil"
          >
            <div className="w-full h-full rounded-full bg-gradient-to-br from-[#18181B] to-[#3F3F46] flex items-center justify-center text-white text-xs font-bold tracking-wide overflow-hidden">
              {settings.userPhotoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={settings.userPhotoDataUrl}
                  alt="Foto de perfil"
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                settings.userInitials || 'F'
              )}
            </div>
          </Link>

          <div className="absolute left-1/2 -translate-x-1/2 pointer-events-none select-none">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-wordmark.png"
              alt="Finanshin"
              className="h-6 w-auto rounded-[7px] shadow-sm object-contain dark:ring-1 dark:ring-white/10"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
              title="Ayuda de Inicio"
              aria-label="Ayuda"
            >
              <span className="text-[17px] font-black leading-none select-none">?</span>
            </button>
          </div>
        </header>

        {/* Centered Hero Balance (ALWAYS in USD) */}
        <div className="text-center space-y-1.5">
          <div data-tour="balance" className="inline-block px-2 py-0.5 space-y-1.5">
          <div className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-zinc-300">
            <span>Mi balance</span>
            <button
              type="button"
              onClick={() => updateSettings({ hideBalances: !hide })}
              className="text-slate-600 dark:text-zinc-300"
              aria-label="Ocultar o mostrar saldo"
            >
              {hide ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div
            className={`${
              ratePill === 'VES' || activeCryptoInfo ? 'text-[34px] sm:text-[38px]' : 'text-[52px]'
            } leading-[1.08] font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums`}
          >
            {activeCryptoInfo
              ? formatCryptoAmount(activeCryptoInfo.amountInCoin, activeCryptoInfo.coin, hide)
              : ratePill === 'VES'
              ? formatCurrency(heroTotalVes, 'VES', { hide })
              : formatCurrency(heroTotalUsd, 'USD', {
                  hide,
                  spaceAfterSymbol: true,
                })}
          </div>

          {/* Always USD */}
          <div
            className={`flex items-center justify-center gap-1 text-xs font-semibold tabular-nums pt-0.5 ${
              monthFlow.diffVsLastMonth < 0
                ? 'text-rose-500 dark:text-rose-400'
                : 'text-[var(--acc-text)]'
            }`}
          >
            <span>{monthFlow.diffVsLastMonth >= 0 ? '↑' : '↓'}</span>
            <span>
              {formatCurrency(Math.abs(monthFlow.diffVsLastMonth), 'USD', {
                hide,
                spaceAfterSymbol: true,
              })}{' '}
              vs mes pasado
            </span>
          </div>

          <div className="flex items-center justify-center gap-1.5 flex-wrap text-xs text-slate-600 dark:text-zinc-400 tabular-nums">
            <span>{activeRateMeta.text}</span>
            {activeRateMeta.changePct !== null &&
            Number.isFinite(activeRateMeta.changePct) &&
            Math.abs(activeRateMeta.changePct) >= 0.005 ? (
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                  activeRateMeta.changePct > 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {activeRateMeta.changePct > 0 ? '▲ Subió' : '▼ Bajó'}{' '}
                {activeRateMeta.changePct > 0 ? '+' : ''}
                {activeRateMeta.changePct.toFixed(2)}%
              </span>
            ) : (
              <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-black/5 text-slate-500">
                0.00%
              </span>
            )}
            <button
              type="button"
              onClick={() => refreshRates()}
              disabled={ratesLoading}
              className="p-0.5 rounded-full text-slate-400 hover:text-slate-700 transition disabled:opacity-50"
              aria-label="Actualizar cotización"
              title="Actualizar cotización"
            >
              <RefreshCw className={`w-3 h-3 ${ratesLoading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* Customizable Rate & Crypto Pills */}
          </div>
          <div data-tour="monedas" className="pt-2 flex items-center justify-center gap-1.5 flex-wrap">
            {activePills.map((pill) => {
              const active = ratePill === pill;
              const label = getBalancePillMeta(pill).label;
              return (
                <button
                  key={pill}
                  type="button"
                  onClick={() => updateSettings({ balanceRatePill: pill })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    active
                      ? 'bg-black/10 dark:bg-[#1E1E22] text-slate-900 dark:text-white'
                      : 'text-slate-500 dark:text-zinc-400 opacity-75 hover:opacity-100'
                  }`}
                >
                  <CurrencyFlagBadge currency={pill} size="xs" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic monthly progressive balance sparkline */}
        <div data-tour="grafica">
          <BalanceSparkline
            points={balanceSeries}
            hideBalances={hide}
            totalSlots={monthDaysCount}
            spinVortexMarker={canUseBetaVisuals}
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="px-4 space-y-5 pt-2">
        {visibleAnnouncement && (
          <div
            className={`rounded-2xl border p-3.5 flex items-start justify-between gap-2.5 text-xs ${
              visibleAnnouncement.kind === 'warning'
                ? 'bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                : visibleAnnouncement.kind === 'update'
                ? 'bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                : 'bg-white dark:bg-[#141416] border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-zinc-100 shadow-sm'
            }`}
          >
            <div className="min-w-0">
              <div className="font-extrabold">{visibleAnnouncement.title}</div>
              <p className="opacity-85 mt-0.5 leading-snug">{visibleAnnouncement.message}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setDismissedAnnouncementIds((prev) => {
                  const next = prev.includes(visibleAnnouncement.id)
                    ? prev
                    : [...prev.slice(-24), visibleAnnouncement.id];
                  try {
                    localStorage.setItem('finance_dismissed_ann_ids', JSON.stringify(next));
                  } catch {
                    // ignore
                  }
                  return next;
                });
              }}
              className="p-1 rounded-full opacity-60 hover:opacity-100 shrink-0"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {/* 4 Circular Quick Shortcuts */}
        <div className="grid grid-cols-4 gap-2">
          {shortcuts.map((id, idx) => {
            const item = SHORTCUT_META[id];
            if (!item) return null;
            const Icon = item.icon;
            return (
              <Link
                key={id}
                href={item.href}
                data-tour={`shortcut-${idx}`}
                className="flex flex-col items-center gap-2 group"
              >
                <div className="w-15 h-15 rounded-full bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 shadow-sm flex items-center justify-center text-slate-800 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
                  <Icon className="w-5 h-5 stroke-[1.8]" />
                </div>
                <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 text-center truncate w-full">
                  {item.label}
                </span>
              </Link>
            );
          })}

          <Link href="/personalizar" data-tour="shortcut-ajustes" className="flex flex-col items-center gap-2 group">
            <div className="w-15 h-15 rounded-full bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 shadow-sm flex items-center justify-center text-slate-800 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
              <LayoutGrid className="w-5 h-5 stroke-[1.8]" />
            </div>
            <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300 text-center">
              Ajustes
            </span>
          </Link>
        </div>

        {/* Ingresos / Egresos 2-Column Cards (Always USD) */}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/ingresos"
            data-tour="ingresos"
            className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 shadow-sm p-4 hover:border-[var(--acc-border)] transition"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#16A34A] dark:bg-[#16A34A] flex items-center justify-center text-white">
                  <ArrowUp className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
                  Ingresos
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
              {formatCurrency(monthFlow.income, 'USD', {
                hide,
                spaceAfterSymbol: true,
              })}
            </div>
          </Link>

          <Link
            href="/egresos"
            data-tour="egresos"
            className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 shadow-sm p-4 hover:border-rose-500/40 transition"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-[#EF4444] dark:bg-[#DC2626] flex items-center justify-center text-white">
                  <ArrowDown className="w-4 h-4" />
                </div>
                <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
                  Egresos
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
            </div>
            <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
              {formatCurrency(monthFlow.expense, 'USD', {
                hide,
                spaceAfterSymbol: true,
              })}
            </div>
          </Link>
        </div>

        {/* Suggest adding bank/wallet accounts when user only has cash or zero accounts */}
        {!hasNonCashAccounts && (
          <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-dashed border-slate-300 dark:border-white/15 p-4 space-y-2.5">
            <div className="space-y-0.5">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                Agrega tus cuentas bancarias o billeteras
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                Solo tienes cuentas de efectivo. Analiza las apps de tu teléfono o agrega una manualmente para llevar todo controlado.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={openBankScan}
                className="py-2 px-3 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-[11px] font-bold"
              >
                Analizar apps
              </button>
              <button
                type="button"
                onClick={() => openAccountModal(null)}
                className="py-2 px-3 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-zinc-100 text-[11px] font-bold"
              >
                Agregar manual
              </button>
            </div>
          </div>
        )}

        {/* Mis balances — Bolívares, Dólares, USDT & Extra Balances */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Mis balances
            </h2>
            <button
              type="button"
              data-tour="agregar-balance"
              onClick={() => setAddBalancePickerOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-slate-200/80 shadow-sm text-xs font-bold text-slate-700 hover:border-[var(--acc-border)] transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar</span>
            </button>
          </div>

          <div data-tour="mis-balances" className="grid grid-cols-2 gap-3">
            {/* Bolívares */}
            <button
              type="button"
              onClick={() => setDetailSheetCurrency('VES')}
              className="text-left rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 shadow-sm p-4 flex flex-col justify-between gap-3 hover:border-[var(--acc-border)] transition min-h-[152px]"
            >
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <CurrencyFlagBadge currency="VES" size="sm" />
                  <span className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                    Bolívares
                  </span>
                </div>

                <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
                  {formatCurrency(currencyTotals.VES, 'VES', {
                    hide,
                    spaceAfterSymbol: true,
                  })}
                </div>

                <div className="mt-1 text-xs text-slate-400 dark:text-zinc-400 tabular-nums">
                  ≈ {formatCurrency(vesEquivalentUsd, 'USD', { hide })}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-300">
                <span>Detalles</span>
                <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-400" />
              </div>
            </button>

            {/* Dólares */}
            <button
              type="button"
              onClick={() => setDetailSheetCurrency('USD')}
              className="text-left rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 shadow-sm p-4 flex flex-col justify-between gap-3 hover:border-[var(--acc-border)] transition min-h-[152px]"
            >
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <CurrencyFlagBadge currency="USD" size="sm" />
                  <span className="text-sm font-semibold text-slate-800 dark:text-zinc-100">
                    Dólares
                  </span>
                </div>

                <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
                  {formatCurrency(currencyTotals.USD, 'USD', {
                    hide,
                    spaceAfterSymbol: true,
                  })}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-100 dark:border-white/10 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-300">
                <span>Detalles</span>
                <ChevronRight className="w-4 h-4 text-slate-400 dark:text-zinc-400" />
              </div>
            </button>

            {/* USDT */}
            <button
              type="button"
              onClick={() => setDetailSheetCurrency('USDT')}
              className="col-span-2 text-left rounded-[22px] bg-white border border-slate-200/70 shadow-sm p-4 flex items-center justify-between gap-3 hover:border-[var(--acc-border)] transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <CurrencyFlagBadge currency="USDT" size="sm" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-800">USDT</div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    ≈ {formatCurrency(usdtEquivalentUsd, 'USD', { hide })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xl font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(currencyTotals.USDT, 'USDT', { hide })}
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </div>
            </button>

            {/* User-Added Extra Currency / Crypto Balances */}
            {extraBalanceCards.map((coin) => {
              const meta = getBalancePillMeta(coin);
              const qty = extraCoinTotals.get(coin) ?? 0;
              const unitUsd = getExtraCoinUnitUsd(coin, rates);
              const valUsd = qty * unitUsd;
              const valVes = valUsd * (rates.bcvUsd > 0 ? rates.bcvUsd : 1);
              const mode = extraDisplayMode[coin] || 'USD';
              return (
                <div
                  key={coin}
                  role="button"
                  tabIndex={0}
                  onClick={() => setActiveExtraCoin(coin)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveExtraCoin(coin);
                    }
                  }}
                  className="text-left rounded-[22px] bg-white border border-slate-200/70 shadow-sm p-4 flex flex-col justify-between gap-3 hover:border-[var(--acc-border)] transition min-h-[152px] cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5 mb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <CurrencyFlagBadge currency={coin} size="sm" />
                        <span className="text-sm font-semibold text-slate-800 truncate">
                          {meta.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExtraDisplayMode((prev) => ({
                            ...prev,
                            [coin]: mode === 'USD' ? 'VES' : 'USD',
                          }));
                        }}
                        className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 shrink-0 hover:bg-slate-200 transition"
                        title="Cambiar equivalente entre USD y Bs"
                      >
                        {mode === 'USD' ? 'USD' : 'Bs'}
                      </button>
                    </div>

                    <div className="text-lg font-extrabold text-slate-900 tabular-nums truncate">
                      {formatExtraCoinAmount(qty, coin, hide)}
                    </div>

                    <div className="mt-1 text-xs text-slate-400 tabular-nums truncate">
                      ≈{' '}
                      {mode === 'VES'
                        ? formatCurrency(valVes, 'VES', { hide })
                        : formatCurrency(valUsd, 'USD', { hide })}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>Detalles</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Active Home Widgets */}
        {(settings.homeWidgets || []).map((widgetId: HomeWidgetId) => {
          if (widgetId === 'movimientos') {
            return (
              <section
                key="movimientos"
                className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Movimientos recientes</span>
                  <Link
                    href="/movimientos"
                    className="text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Ver todos
                  </Link>
                </div>
                {recentTxs.length === 0 ? (
                  <p className="text-xs text-slate-400 py-2">
                    Toca el botón + para anotar tu primer movimiento.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-white/5">
                    {recentTxs.map((tx) => {
                      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => openQuickEntry({ editingTransaction: tx })}
                          className="w-full py-2.5 flex items-center justify-between gap-3 text-left"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-[#1D1D20] flex items-center justify-center text-slate-600 dark:text-zinc-200 shrink-0">
                              {tx.type === 'transfer' ? (
                                <ArrowLeftRight className="w-4 h-4" />
                              ) : (
                                <CategoryIcon icon={cat?.emoji} className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">
                                {tx.note || cat?.name || 'Movimiento'}
                              </div>
                              <div className="text-[10px] text-slate-400">{tx.date}</div>
                            </div>
                          </div>
                          <span
                            className={`text-xs font-bold tabular-nums shrink-0 ${
                              tx.type === 'income'
                                ? 'text-[#16A34A] dark:text-[var(--acc-text)]'
                                : tx.type === 'expense'
                                ? 'text-rose-500'
                                : 'text-sky-500'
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
            );
          }

          if (widgetId === 'categorias') {
            return (
              <section
                key="categorias"
                className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Top categorías del mes</span>
                  <Link
                    href="/egresos"
                    className="text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Detalle
                  </Link>
                </div>
                {monthFlow.topCats.length === 0 ? (
                  <p className="text-xs text-slate-400 py-1">Sin gastos este mes.</p>
                ) : (
                  monthFlow.topCats.map((c) => (
                    <div key={c.id} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2">
                        <CategoryIcon icon={c.emoji} className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-300" />
                        <span>{c.name}</span>
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(c.value, 'USD', { hide })}
                      </span>
                    </div>
                  ))
                )}
              </section>
            );
          }

          if (widgetId === 'metas') {
            return (
              <section
                key="metas"
                className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Metas de ahorro</span>
                  <Link
                    href="/metas"
                    className="text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Ver metas
                  </Link>
                </div>
                {goals.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin metas creadas.</p>
                ) : (
                  goals.slice(0, 2).map((g) => {
                    const pct = Math.min(
                      100,
                      Math.round((g.currentAmount / Math.max(g.targetAmount, 1)) * 100)
                    );
                    return (
                      <div key={g.id} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="inline-flex items-center gap-2">
                            <CategoryIcon icon={g.emoji} className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                            <span>{g.name}</span>
                          </span>
                          <span className="font-bold text-[var(--acc-text)]">
                            {pct}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                          <div
                            className="h-full bg-[var(--acc-primary)]"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </section>
            );
          }

          if (widgetId === 'proximos') {
            return (
              <section
                key="proximos"
                className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Próximos pagos</span>
                  <Link
                    href="/recurrentes"
                    className="text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Gestionar
                  </Link>
                </div>
                {recurring.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin pagos recurrentes.</p>
                ) : (
                  recurring.slice(0, 2).map((r) => (
                    <div key={r.id} className="flex justify-between text-xs">
                      <span>
                        Día {r.dayOfMonth} · {r.title}
                      </span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(r.amount, r.currency, { hide })}
                      </span>
                    </div>
                  ))
                )}
              </section>
            );
          }

          if (widgetId === 'tarjetas') {
            return (
              <section
                key="tarjetas"
                className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">Tarjetas</span>
                  <Link
                    href="/tarjetas"
                    className="text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Ver todas
                  </Link>
                </div>
                {creditCards.length === 0 ? (
                  <p className="text-xs text-slate-400">Sin tarjetas registradas.</p>
                ) : (
                  creditCards.slice(0, 2).map((c) => (
                    <div key={c.id} className="flex justify-between text-xs">
                      <span>{c.name}</span>
                      <span className="font-bold tabular-nums">
                        {formatCurrency(c.usedAmount, c.currency, { hide })} /{' '}
                        {formatCurrency(c.limitAmount, c.currency, { hide })}
                      </span>
                    </div>
                  ))
                )}
              </section>
            );
          }

          return (
            <section
              key="tendencia"
              className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/70 dark:border-white/5 p-4 flex items-center justify-between"
            >
              <div>
                <span className="text-xs text-slate-400">Balance neto del mes</span>
                <div className="text-lg font-extrabold tabular-nums">
                  {formatCurrency(monthFlow.net, 'USD', { hide })}
                </div>
              </div>
              <Link
                href="/analiticas"
                className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-[#1D1D20] text-xs font-semibold text-[var(--acc-text)]"
              >
                Analíticas
              </Link>
            </section>
          );
        })}

        {/* Centered "+ Agregar widgets" */}
        <div className="pt-1 pb-2 flex justify-center">
          <Link
            href="/personalizar?tab=widgets"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 dark:text-zinc-300 hover:text-[var(--acc-text)] transition py-2 px-4"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar widgets</span>
          </Link>
        </div>
      </div>

      {/* Focused Currency Accounts Detail Bottom Sheet */}
      {detailSheetCurrency && (
        <div
          onClick={() => setDetailSheetCurrency(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white border border-slate-200/80 px-5 pt-3 space-y-4 max-h-[80vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CurrencyFlagBadge currency={detailSheetCurrency} size="sm" />
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {detailSheetCurrency === 'VES'
                    ? 'Cuenta en Bolívares'
                    : detailSheetCurrency === 'USDT'
                    ? 'Cuenta en USDT'
                    : 'Cuenta en Dólares'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailSheetCurrency(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200/70 dark:border-white/5 p-4">
              <span className="text-[11px] font-semibold text-slate-400">
                Balance total
              </span>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatCurrency(currencyTotals[detailSheetCurrency], detailSheetCurrency, {
                  hide,
                  spaceAfterSymbol: true,
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
              {detailAccounts.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No tienes cuentas registradas en esta moneda.
                </div>
              ) : (
                detailAccounts.map((acc) => {
                  const bal = balances[acc.id] ?? 0;
                  const typeLabel =
                    acc.group === 'cash'
                      ? 'Efectivo'
                      : acc.institution || 'Cuenta';
                  return (
                    <Link
                      key={acc.id}
                      href={`/cuentas/detalle?id=${encodeURIComponent(acc.id)}`}
                      onClick={() => setDetailSheetCurrency(null)}
                      className="px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/5 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <BankAvatar
                          name={acc.name}
                          institution={acc.institution}
                          icon={acc.icon}
                          color={acc.color}
                          group={acc.group}
                          currency={acc.currency}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {acc.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {typeLabel}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatCurrency(bal, acc.currency, { hide })}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {addBalancePickerOpen && (
        <AddBalancePickerSheet
          open={addBalancePickerOpen}
          onClose={() => setAddBalancePickerOpen(false)}
        />
      )}

      {activeExtraCoin && (
        <ExtraBalanceDetailSheet
          coin={activeExtraCoin}
          displayMode={extraDisplayMode[activeExtraCoin] || 'USD'}
          onToggleMode={(mode) => {
            setExtraDisplayMode((prev) => ({ ...prev, [activeExtraCoin]: mode }));
          }}
          onClose={() => setActiveExtraCoin(null)}
        />
      )}

      {helpOpen && (
        <SpotlightTour
          open={helpOpen}
          onClose={() => {
            setHelpOpen(false);
            if (!settings.firstLaunchHelpShown) {
              updateSettings({ firstLaunchHelpShown: true }).then(() => {
                if (!settings.bankScanPrompted) {
                  window.setTimeout(() => openBankScan(), 260);
                }
              });
            }
          }}
          steps={inicioTourSteps}
        />
      )}
    </div>
  );
}
