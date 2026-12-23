'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  ChevronLeft,
  Copy,
  Delete,
  MoreHorizontal,
  PlusCircle,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CurrencyFlagBadge } from '@/components/CurrencyFlagBadge';
import { showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { convertAmount, formatCurrency, formatRate } from '@/lib/rates';
import type { Currency } from '@/types/finance';

const DROPDOWN_OPTIONS: Array<{ id: Currency | 'CUSTOM'; label: string }> = [
  { id: 'USD', label: 'USD (Dólar BCV)' },
  { id: 'EUR', label: 'EUR (Euro BCV)' },
  { id: 'USDT', label: 'USDT (Binance)' },
  { id: 'VES', label: 'Bs. VES' },
  { id: 'CUSTOM', label: 'Personalizado' },
];

const CALC_HELP_ITEMS = [
  {
    heading: 'Selector de monedas y tasa personalizada',
    text: 'Toca cualquier moneda (USD, EUR, USDT, Bs. VES) para abrir el menú desplegable y elegir otra moneda o ingresar tu tasa personalizada en bolívares.',
  },
  {
    heading: 'Operaciones y registro rápido',
    text: 'Puedes sumar, restar, multiplicar o dividir en el teclado y luego tocar "Anotar" o ">" para registrar el monto convertido como un movimiento.',
  },
  {
    heading: 'Historial diario automático',
    text: 'Cada día la app consulta y guarda las tasas de Venezuela en la base local del teléfono para que tengas historial incluso sin conexión.',
  },
];

function evaluateExpression(expr: string): number {
  const normalized = expr
    .replace(/,/g, '.')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');

  const tokens = normalized.match(/\d+(?:\.\d+)?|[+\-*/]/g);
  if (!tokens || tokens.length === 0) return 0;

  let result = Number.parseFloat(tokens[0]) || 0;
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const next = Number.parseFloat(tokens[i + 1] ?? '');
    if (!Number.isFinite(next)) break;
    if (op === '+') result += next;
    else if (op === '-') result -= next;
    else if (op === '*') result *= next;
    else if (op === '/' && next !== 0) result /= next;
  }
  return Number.isFinite(result) ? Math.max(0, result) : 0;
}

export default function CalculadoraPage() {
  const router = useRouter();
  const {
    rates,
    ratesHistory,
    ratesLoading,
    refreshRates,
    settings,
    updateSettings,
    setCustomRate,
    openQuickEntry,
  } = useApp();

  const [fromCurrency, setFromCurrency] = useState<Currency>('USD');
  const [toCurrency, setToCurrency] = useState<Currency>('VES');
  const [expression, setExpression] = useState('1');
  const [copied, setCopied] = useState(false);

  const [openDropdown, setOpenDropdown] = useState<'from' | 'to' | null>(null);
  const [showCustomInputInDropdown, setShowCustomInputInDropdown] = useState(false);
  const [ratesModalOpen, setRatesModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [customInput, setCustomInput] = useState(
    rates.customUsd ? String(rates.customUsd) : ''
  );

  const numericValue = useMemo(() => evaluateExpression(expression), [expression]);

  const effectivePref = useMemo(() => {
    if (settings.ratePreference === 'custom' && rates.customUsd && rates.customUsd > 0) {
      return 'custom' as const;
    }
    return 'bcv' as const;
  }, [settings.ratePreference, rates.customUsd]);

  const convertedValue = useMemo(
    () =>
      convertAmount(numericValue, fromCurrency, toCurrency, rates, effectivePref),
    [numericValue, fromCurrency, toCurrency, rates, effectivePref]
  );

  const unitRate = useMemo(
    () => convertAmount(1, fromCurrency, toCurrency, rates, effectivePref),
    [fromCurrency, toCurrency, rates, effectivePref]
  );

  const hasOperator = /[+\-×÷−]/.test(expression.slice(1));

  const pressKey = (key: string) => {
    if (key === 'C') {
      setExpression('0');
      return;
    }
    if (key === 'BACK') {
      setExpression((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
      return;
    }
    if (key === '=') {
      setExpression(String(Number(numericValue.toFixed(2))));
      return;
    }
    if (['÷', '×', '−', '+'].includes(key)) {
      setExpression((prev) => {
        const last = prev.slice(-1);
        if (['÷', '×', '−', '+'].includes(last)) {
          return prev.slice(0, -1) + key;
        }
        return prev + key;
      });
      return;
    }
    if (key === ',') {
      const parts = expression.split(/[+\-×÷−]/);
      const lastPart = parts[parts.length - 1] || '';
      if (lastPart.includes(',') || lastPart.includes('.')) return;
      setExpression((prev) => prev + ',');
      return;
    }
    if (key === '00') {
      setExpression((prev) => (prev === '0' ? '0' : prev + '00'));
      return;
    }
    setExpression((prev) => (prev === '0' ? key : prev + key));
  };

  const handleSwap = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(convertedValue.toFixed(2)).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
    showToast('Resultado copiado', 'success', 1800);
  };

  const handleSaveAsTransaction = () => {
    openQuickEntry({
      tab: 'manual',
      type: 'expense',
      amount: Number(convertedValue.toFixed(2)) || numericValue,
      currency: toCurrency,
    });
  };

  const applyCustomRate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const num = Number.parseFloat(customInput.replace(',', '.'));
    if (Number.isFinite(num) && num > 0) {
      await setCustomRate(num);
      await updateSettings({ ratePreference: 'custom' });
      setOpenDropdown(null);
      setShowCustomInputInDropdown(false);
      setRatesModalOpen(false);
    } else {
      await setCustomRate(null);
      await updateSettings({ ratePreference: 'bcv' });
      setOpenDropdown(null);
      setShowCustomInputInDropdown(false);
      setRatesModalOpen(false);
    }
  };

  const selectDropdownOption = async (
    target: 'from' | 'to',
    optionId: Currency | 'CUSTOM'
  ) => {
    if (optionId === 'CUSTOM') {
      setShowCustomInputInDropdown(true);
      return;
    }

    if (optionId === 'USD' || optionId === 'EUR' || optionId === 'USDT') {
      if (effectivePref === 'custom') {
        await updateSettings({ ratePreference: 'bcv' });
      }
    }

    if (target === 'from') {
      setFromCurrency(optionId);
    } else {
      setToCurrency(optionId);
    }
    setOpenDropdown(null);
    setShowCustomInputInDropdown(false);
  };

  const labelForCurrency = (curr: Currency) => {
    const base =
      curr === 'VES'
        ? 'Bs. VES'
        : curr === 'USD'
        ? 'USD'
        : curr === 'EUR'
        ? 'EUR'
        : 'USDT';
    if (
      effectivePref === 'custom' &&
      (curr === 'USD' || curr === 'USDT')
    ) {
      return `${base} (Pers.)`;
    }
    return base;
  };

  return (
    <div className="min-h-[calc(100vh-1rem)] flex flex-col justify-between px-4 pt-3 pb-4 relative">
      {/* Click-outside backdrop for dropdown / top-right menu */}
      {(openDropdown || menuOpen) && (
        <div
          onClick={() => {
            setOpenDropdown(null);
            setShowCustomInputInDropdown(false);
            setMenuOpen(false);
          }}
          className="fixed inset-0 z-20"
        />
      )}

      {/* Top Bar */}
      <header className="flex items-center justify-between relative z-40">
        <button
          type="button"
          onClick={() => router.back()}
          className="p-2 -ml-2 rounded-full text-slate-700 dark:text-white hover:bg-white/10"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Calculadora
        </h1>

        <div className="relative flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
            title="Ayuda de Calculadora"
            aria-label="Ayuda"
          >
            <span className="text-[16px] font-black leading-none select-none">?</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenDropdown(null);
              setMenuOpen((v) => !v);
            }}
            className="p-1.5 rounded-full text-slate-700 dark:text-white hover:bg-white/10"
            title="Opciones y tasas"
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-10 z-30 w-52 rounded-2xl bg-white dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 shadow-xl p-1.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setRatesModalOpen(true);
                }}
                className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5 flex items-center justify-between"
              >
                <span>Tasas e historial</span>
                <span className="text-[10px] text-[var(--acc-text)]">Ver</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  setMenuOpen(false);
                  await updateSettings({ ratePreference: 'bcv' });
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between ${
                  effectivePref === 'bcv'
                    ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                    : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <span>Tasa oficial / USDT</span>
                {effectivePref === 'bcv' && <Check className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setRatesModalOpen(true);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-between ${
                  effectivePref === 'custom'
                    ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                    : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <span>Tasa personalizada</span>
                {effectivePref === 'custom' && <Check className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Conversion Display Area */}
      <div className="flex-1 flex flex-col justify-center py-4 space-y-5 relative z-30">
        {/* Source Currency */}
        <div className="space-y-2 relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setShowCustomInputInDropdown(false);
              setOpenDropdown((v) => (v === 'from' ? null : 'from'));
            }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm font-semibold text-slate-800 dark:text-white shadow-sm"
          >
            <CurrencyFlagBadge currency={fromCurrency} size="xs" />
            <span>{labelForCurrency(fromCurrency)}</span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {openDropdown === 'from' && (
            <div className="absolute left-0 top-11 z-40 w-64 rounded-2xl bg-white dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 shadow-2xl p-2 space-y-1">
              {DROPDOWN_OPTIONS.map((opt) => {
                const active =
                  opt.id === 'CUSTOM'
                    ? effectivePref === 'custom'
                    : fromCurrency === opt.id &&
                      !(effectivePref === 'custom' && (opt.id === 'USD' || opt.id === 'USDT'));
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectDropdownOption('from', opt.id)}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                      active
                        ? 'bg-[var(--acc-soft-bg)] dark:bg-[var(--acc-primary)] text-[var(--acc-text)] dark:text-white'
                        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {opt.id === 'CUSTOM' ? (
                        <SlidersHorizontal className="w-4 h-4 text-[var(--acc-text)]" />
                      ) : (
                        <CurrencyFlagBadge currency={opt.id} size="xs" />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}

              {showCustomInputInDropdown && (
                <form
                  onSubmit={applyCustomRate}
                  className="pt-2 mt-1 border-t border-slate-100 dark:border-white/10 space-y-2"
                >
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Tasa personalizada (Bs por $1)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Ej. 1050"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#131315] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                    >
                      Usar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="text-4xl font-extrabold text-slate-900 dark:text-zinc-200 tabular-nums truncate">
            {hasOperator
              ? `${fromCurrency === 'VES' ? 'Bs. ' : fromCurrency === 'USD' ? '$ ' : ''}${expression}`
              : formatCurrency(numericValue, fromCurrency, { spaceAfterSymbol: true })}
          </div>
        </div>

        {/* Divider with Centered Swap Button */}
        <div className="relative flex items-center py-2">
          <div className="w-full h-px bg-slate-200 dark:bg-white/10" />
          <button
            type="button"
            onClick={handleSwap}
            className="absolute left-1/2 -translate-x-1/2 w-11 h-11 rounded-full bg-[var(--acc-primary)] hover:opacity-90 text-[var(--acc-on-primary)] flex items-center justify-center shadow-lg transition active:scale-95"
            aria-label="Invertir monedas"
          >
            <ArrowDownUp className="w-5 h-5" />
          </button>
        </div>

        {/* Target Currency */}
        <div className="space-y-2 relative">
          <button
            type="button"
            onClick={() => {
              setMenuOpen(false);
              setShowCustomInputInDropdown(false);
              setOpenDropdown((v) => (v === 'to' ? null : 'to'));
            }}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm font-semibold text-slate-800 dark:text-white shadow-sm"
          >
            <CurrencyFlagBadge currency={toCurrency} size="xs" />
            <span>{labelForCurrency(toCurrency)}</span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {openDropdown === 'to' && (
            <div className="absolute left-0 top-11 z-40 w-64 rounded-2xl bg-white dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 shadow-2xl p-2 space-y-1">
              {DROPDOWN_OPTIONS.map((opt) => {
                const active =
                  opt.id === 'CUSTOM'
                    ? effectivePref === 'custom'
                    : toCurrency === opt.id &&
                      !(effectivePref === 'custom' && (opt.id === 'USD' || opt.id === 'USDT'));
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => selectDropdownOption('to', opt.id)}
                    className={`w-full px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between transition ${
                      active
                        ? 'bg-[var(--acc-soft-bg)] dark:bg-[var(--acc-primary)] text-[var(--acc-text)] dark:text-white'
                        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {opt.id === 'CUSTOM' ? (
                        <SlidersHorizontal className="w-4 h-4 text-[var(--acc-text)]" />
                      ) : (
                        <CurrencyFlagBadge currency={opt.id} size="xs" />
                      )}
                      <span>{opt.label}</span>
                    </span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}

              {showCustomInputInDropdown && (
                <form
                  onSubmit={applyCustomRate}
                  className="pt-2 mt-1 border-t border-slate-100 dark:border-white/10 space-y-2"
                >
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    Tasa personalizada (Bs por $1)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="number"
                      step="any"
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                      placeholder="Ej. 1050"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#131315] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                    >
                      Usar
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <div className="text-4xl font-extrabold text-slate-900 dark:text-zinc-200 tabular-nums truncate">
              {formatCurrency(convertedValue, toCurrency, { spaceAfterSymbol: true })}
            </div>

            <div className="flex items-center gap-2 shrink-0 text-slate-400 dark:text-zinc-400">
              <button
                type="button"
                onClick={handleCopy}
                className="p-2 rounded-xl hover:bg-white/10"
                title="Copiar resultado"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-[var(--acc-text)]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={handleSaveAsTransaction}
                className="p-2 rounded-xl hover:bg-white/10 text-[var(--acc-text)]"
                title="Registrar como movimiento"
              >
                <PlusCircle className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Centered Rate Subtitle + Quick Custom Pill if active */}
        <div className="text-center space-y-1 pt-2">
          <div className="text-sm font-semibold text-slate-800 dark:text-zinc-100 tabular-nums">
            {formatCurrency(1, fromCurrency, { decimals: 0 })} ={' '}
            {formatCurrency(unitRate, toCurrency)}
            {effectivePref === 'custom' && rates.customUsd && (
              <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]">
                Personalizada
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => refreshRates()}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-[var(--acc-text)]"
          >
            <RefreshCw className={`w-3 h-3 ${ratesLoading ? 'animate-spin' : ''}`} />
            <span>
              {rates.updatedAt && rates.updatedAt !== new Date(0).toISOString()
                ? `Actualizado ${new Date(rates.updatedAt).toLocaleTimeString('es-VE', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`
                : 'Toca para actualizar tasas'}
            </span>
          </button>
        </div>
      </div>

      {/* Keypad */}
      <div className="grid grid-cols-4 gap-2.5 pt-2">
        {['÷', '×', '−', '+'].map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => pressKey(op)}
            className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xl font-medium text-slate-700 dark:text-zinc-200 active:scale-95 transition"
          >
            {op}
          </button>
        ))}

        {['1', '2', '3'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => pressKey(n)}
            className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xl font-semibold text-slate-900 dark:text-white active:scale-95 transition"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => pressKey('BACK')}
          className="h-14 rounded-2xl bg-white dark:bg-[#141416] flex items-center justify-center text-slate-700 dark:text-zinc-200 active:scale-95 transition"
          aria-label="Borrar"
        >
          <Delete className="w-5 h-5" />
        </button>

        {['4', '5', '6'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => pressKey(n)}
            className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xl font-semibold text-slate-900 dark:text-white active:scale-95 transition"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => pressKey('C')}
          className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xl font-bold text-amber-500 active:scale-95 transition"
        >
          C
        </button>

        {['7', '8', '9'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => pressKey(n)}
            className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xl font-semibold text-slate-900 dark:text-white active:scale-95 transition"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => (hasOperator ? pressKey('=') : handleSaveAsTransaction())}
          className="h-14 rounded-full bg-[var(--acc-primary)] hover:opacity-90 text-[var(--acc-on-primary)] text-xl font-bold flex items-center justify-center active:scale-95 transition"
          title={hasOperator ? 'Calcular' : 'Registrar movimiento'}
        >
          {hasOperator ? '=' : '>'}
        </button>

        {[',', '0', '00'].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => pressKey(n)}
            className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xl font-semibold text-slate-900 dark:text-white active:scale-95 transition"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={handleSaveAsTransaction}
          className="h-14 rounded-2xl bg-white dark:bg-[#141416] text-xs font-bold text-[var(--acc-text)] active:scale-95 transition"
        >
          Anotar
        </button>
      </div>

      {/* Live Rates, Custom Rate & Daily History Modal */}
      {ratesModalOpen && (
        <div
          onClick={() => setRatesModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900">
                Tasas de referencia e historial
              </h2>
              <button
                type="button"
                onClick={() => setRatesModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`rounded-2xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 border ${
                rates.isFallback
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    rates.isFallback ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                />
                <span className="font-bold truncate">
                  {rates.isFallback
                    ? 'Modo sin conexión'
                    : 'Actualización automática cada 6 h'}
                </span>
              </div>
              <span className="shrink-0 text-[11px] font-medium tabular-nums opacity-85">
                {(() => {
                  const ts = rates.updatedAt ? Date.parse(rates.updatedAt) : 0;
                  if (!Number.isFinite(ts) || ts <= 86_400_000) return 'Sin sincronizar';
                  const d = new Date(ts);
                  const now = new Date();
                  const isToday =
                    d.getFullYear() === now.getFullYear() &&
                    d.getMonth() === now.getMonth() &&
                    d.getDate() === now.getDate();
                  const timeStr = d.toLocaleTimeString('es-VE', {
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  });
                  return isToday
                    ? `Hoy, ${timeStr}`
                    : `${d.toLocaleDateString('es-VE', { day: '2-digit', month: 'short' })}, ${timeStr}`;
                })()}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#1A1A1D]">
                <span className="text-[11px] text-slate-400">Dólar BCV</span>
                <div className="text-base font-mono font-bold text-[var(--acc-text)]">
                  Bs. {formatRate(rates.bcvUsd)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#1A1A1D]">
                <span className="text-[11px] text-slate-400">Euro BCV</span>
                <div className="text-base font-mono font-bold text-violet-500 dark:text-violet-400">
                  Bs. {formatRate(rates.bcvEur)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#1A1A1D]">
                <span className="text-[11px] text-slate-400">USDT Binance</span>
                <div className="text-base font-mono font-bold text-teal-600 dark:text-teal-400">
                  Bs. {formatRate(rates.usdtBinance)}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#1A1A1D]">
                <span className="text-[11px] text-slate-400">Paralelo / Brecha</span>
                <div className="text-base font-mono font-bold text-amber-500 dark:text-amber-400">
                  {formatRate(rates.paralelo)} ({rates.brechaPct.toFixed(1)}%)
                </div>
              </div>
            </div>

            <form
              onSubmit={applyCustomRate}
              className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10"
            >
              <label className="block text-xs font-semibold text-slate-500 dark:text-zinc-300">
                Tasa manual personalizada (USD → Bs)
              </label>
              <div className="flex gap-2">
                <input
                  type="number"
                  step="any"
                  placeholder="Vacío = usar tasa BCV"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1A1A1D] text-sm font-mono text-slate-900 dark:text-white"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  Aplicar
                </button>
              </div>
            </form>

            {/* Historial diario local (auto-saved daily on device) */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                  Historial diario guardado
                </span>
                <button
                  type="button"
                  onClick={() => refreshRates()}
                  className="text-[11px] font-semibold text-[var(--acc-text)]"
                >
                  Actualizar hoy
                </button>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] divide-y divide-slate-200/60 dark:divide-white/5 max-h-44 overflow-y-auto">
                {ratesHistory.length === 0 ? (
                  <p className="p-3 text-xs text-slate-400">
                    Aún no hay días anteriores guardados en este dispositivo.
                  </p>
                ) : (
                  ratesHistory.slice(0, 14).map((row) => (
                    <div
                      key={row.date}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-[11px] tabular-nums"
                    >
                      <span className="font-semibold text-slate-600 dark:text-zinc-300 shrink-0">
                        {row.date}
                      </span>
                      <span className="text-slate-700 dark:text-zinc-200 text-right">
                        USD {formatRate(row.bcvUsd)} · EUR {formatRate(row.bcvEur)} · USDT{' '}
                        {formatRate(row.usdtBinance)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ayuda de Calculadora"
        items={CALC_HELP_ITEMS}
      />
    </div>
  );
}
