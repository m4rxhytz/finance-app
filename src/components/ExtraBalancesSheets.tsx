'use client';

import { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BankAvatar } from '@/components/BankLogo';
import { CurrencyFlagBadge } from '@/components/CurrencyFlagBadge';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect, type StyledSelectOption } from '@/components/StyledSelect';
import {
  BALANCE_PILL_CATALOG,
  CRYPTO_PILL_IDS,
  DEFAULT_FALLBACK_CRYPTO_PRICES,
  formatCryptoAmount,
  formatExtraCoinAmount,
  formatUsdMarketPrice,
  getBalancePillMeta,
  getExtraCoinUnitUsd,
  isCryptoPill,
} from '@/lib/crypto-catalog';
import { db, generateId } from '@/lib/db';
import { formatCurrency, formatRate } from '@/lib/rates';
import type { ExtraBalanceCoin } from '@/types/finance';

export { formatExtraCoinAmount, getExtraCoinUnitUsd };

export const EXTRA_BALANCE_COINS: ExtraBalanceCoin[] = ['EUR', ...CRYPTO_PILL_IDS];

const QUICK_WALLET_PRESETS = [
  'Binance',
  'Bybit',
  'Kontigo',
  'El Dorado',
  'Trust Wallet',
  'MetaMask',
  'Efectivo',
];

export function AddBalancePickerSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { settings, rates, updateSettings } = useApp();
  const activeCards: ExtraBalanceCoin[] = useMemo(
    () => settings.extraBalanceCards ?? [],
    [settings.extraBalanceCards]
  );

  if (!open) return null;

  const toggleCoin = async (coin: ExtraBalanceCoin) => {
    const exists = activeCards.includes(coin);
    const next = exists
      ? activeCards.filter((c) => c !== coin)
      : [...activeCards, coin];
    await updateSettings({ extraBalanceCards: next });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fin-sheet-in w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 px-5 pt-3 space-y-4 max-h-[82vh] overflow-y-auto shadow-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-white/15 mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              Agregar balances
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Elige las monedas que quieres mostrar en Mis balances.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-300 shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#1A1A1E] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {EXTRA_BALANCE_COINS.map((coin) => {
            const meta =
              BALANCE_PILL_CATALOG.find((p) => p.id === coin) ??
              getBalancePillMeta(coin);
            const active = activeCards.includes(coin);
            const priceText =
              coin === 'EUR'
                ? `Bs ${formatRate(rates.bcvEur)} / €`
                : formatUsdMarketPrice(
                    (rates.cryptoPrices?.[coin] ?? DEFAULT_FALLBACK_CRYPTO_PRICES[coin])
                      .priceUsd
                  );
            const changePct =
              coin === 'EUR'
                ? null
                : (rates.cryptoPrices?.[coin] ?? DEFAULT_FALLBACK_CRYPTO_PRICES[coin])
                    .change24hPct;

            return (
              <button
                key={coin}
                type="button"
                onClick={() => toggleCoin(coin)}
                className="w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CurrencyFlagBadge currency={coin} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {meta.name}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-400">
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                        {priceText}
                      </span>
                      {changePct !== null &&
                        Number.isFinite(changePct) &&
                        Math.abs(changePct) >= 0.005 && (
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                              changePct > 0
                                ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {changePct > 0 ? '▲ +' : '▼ '}
                            {changePct.toFixed(2)}%
                          </span>
                        )}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 ${
                    active
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                  }`}
                >
                  {active ? (
                    <>
                      <Check className="w-3 h-3" />
                      Agregada
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      Agregar
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ExtraBalanceDetailSheet({
  coin,
  displayMode,
  onToggleMode,
  onClose,
}: {
  coin: ExtraBalanceCoin | null;
  displayMode: 'USD' | 'VES';
  onToggleMode: (mode: 'USD' | 'VES') => void;
  onClose: () => void;
}) {
  const { accounts, cryptoHoldings, rates, settings, updateSettings } = useApp();
  const [adding, setAdding] = useState(false);
  const [amountInput, setAmountInput] = useState('');
  const [selectedAccountKey, setSelectedAccountKey] = useState('preset:Binance');
  const [customAccountName, setCustomAccountName] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [saving, setSaving] = useState(false);

  const hide = settings.hideBalances;

  const holdings = useMemo(() => {
    if (!coin) return [];
    return cryptoHoldings.filter((h) => h.coin === coin);
  }, [coin, cryptoHoldings]);

  if (!coin) return null;

  const meta = getBalancePillMeta(coin);
  const unitUsd = getExtraCoinUnitUsd(coin, rates);
  const bcvUsd = rates.bcvUsd > 0 ? rates.bcvUsd : 1;
  const totalAmount = holdings.reduce((acc, h) => acc + (h.amount || 0), 0);
  const totalUsd = totalAmount * unitUsd;
  const totalVes = totalUsd * bcvUsd;

  const parsedAmount = Number.parseFloat(amountInput.replace(',', '.')) || 0;
  const previewUsd = parsedAmount > 0 ? parsedAmount * unitUsd : 0;
  const previewVes = previewUsd * bcvUsd;

  const cryptoEntry = isCryptoPill(coin)
    ? rates.cryptoPrices?.[coin] ?? DEFAULT_FALLBACK_CRYPTO_PRICES[coin]
    : null;

  const handleSaveHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedAmount <= 0 || saving) {
      showToast('Ingresa un monto válido mayor a 0', 'warning');
      return;
    }

    let accountId: string | undefined;
    let accountName = '';
    let institution = '';

    if (selectedAccountKey.startsWith('acc:')) {
      const id = selectedAccountKey.slice(4);
      const found = accounts.find((a) => a.id === id);
      if (found) {
        accountId = found.id;
        accountName = found.name;
        institution = found.institution || found.name;
      }
    } else if (selectedAccountKey.startsWith('preset:')) {
      const pName = selectedAccountKey.slice(7);
      accountName = pName;
      institution = pName;
    } else {
      accountName = customAccountName.trim() || 'Cuenta externa';
      institution = accountName;
    }

    if (!accountName) {
      showToast('Selecciona o escribe de qué cuenta es', 'warning');
      return;
    }

    setSaving(true);
    try {
      await db.cryptoHoldings.put({
        id: generateId('hold'),
        coin,
        amount: parsedAmount,
        accountId,
        accountName,
        institution,
        note: noteInput.trim(),
        createdAt: new Date().toISOString(),
      });
      setAmountInput('');
      setNoteInput('');
      setCustomAccountName('');
      setAdding(false);
      showToast(`Agregado a ${meta.name}`, 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHolding = async (id: string, label: string) => {
    const ok = await confirmDialog({
      title: '¿Eliminar registro?',
      message: `Se eliminará este saldo de ${meta.name} (${label}).`,
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await db.cryptoHoldings.delete(id);
    showToast('Registro eliminado', 'info');
  };

  const handleRemoveCard = async () => {
    const current = settings.extraBalanceCards ?? [];
    await updateSettings({
      extraBalanceCards: current.filter((c) => c !== coin),
    });
    onClose();
    showToast(`${meta.name} quitado de Mis balances`, 'info');
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fin-sheet-in w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 px-5 pt-3 space-y-4 max-h-[86vh] overflow-y-auto shadow-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 22px)' }}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-white/15 mx-auto sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <CurrencyFlagBadge currency={coin} size="sm" />
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                Balance en {meta.name}
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                <span>
                  {coin === 'EUR'
                    ? `Bs ${formatRate(rates.bcvEur)} / €`
                    : `${formatUsdMarketPrice(unitUsd)} / ${coin}`}
                </span>
                {cryptoEntry && Math.abs(cryptoEntry.change24hPct) >= 0.005 && (
                  <span
                    className={`font-bold px-1.5 py-0.5 rounded-full text-[10px] ${
                      cryptoEntry.change24hPct > 0
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    }`}
                  >
                    {cryptoEntry.change24hPct > 0 ? '▲ +' : '▼ '}
                    {cryptoEntry.change24hPct.toFixed(2)}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-300 shrink-0"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary + USD / Bs Toggle */}
        <div className="rounded-2xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-400">
              Total acumulado
            </span>
            <div className="inline-flex rounded-full bg-slate-200/80 dark:bg-white/10 p-0.5 text-[11px] font-bold">
              <button
                type="button"
                onClick={() => onToggleMode('USD')}
                className={`px-2.5 py-1 rounded-full transition ${
                  displayMode === 'USD'
                    ? 'bg-white dark:bg-[#2C2C32] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                USD
              </button>
              <button
                type="button"
                onClick={() => onToggleMode('VES')}
                className={`px-2.5 py-1 rounded-full transition ${
                  displayMode === 'VES'
                    ? 'bg-white dark:bg-[#2C2C32] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                Bs
              </button>
            </div>
          </div>

          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatExtraCoinAmount(totalAmount, coin, hide)}
          </div>
          <div className="text-sm font-bold text-[var(--acc-text)] tabular-nums">
            ≈{' '}
            {displayMode === 'VES'
              ? formatCurrency(totalVes, 'VES', { hide, spaceAfterSymbol: true })
              : formatCurrency(totalUsd, 'USD', { hide, spaceAfterSymbol: true })}
          </div>
        </div>

        {/* Add Money Button / Inline Form */}
        {!adding ? (
          <button
            type="button"
            onClick={() => {
              if (coin === 'EUR') {
                setSelectedAccountKey('preset:Efectivo');
              } else {
                setSelectedAccountKey('preset:Binance');
              }
              setAdding(true);
            }}
            className="w-full py-3 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-[0.99] transition"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar dinero en {meta.label}</span>
          </button>
        ) : (
          <form
            onSubmit={handleSaveHolding}
            className="rounded-2xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                Agregar saldo en {meta.label}
              </span>
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400"
              >
                Cancelar
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1">
                Cantidad ({meta.label})
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={coin === 'BTC' ? '0.005' : coin === 'ETH' ? '0.1' : '10'}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-400 dark:focus:border-white/30"
                autoFocus
              />
              {parsedAmount > 0 && (
                <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums flex-wrap">
                  <span>≈ {formatCurrency(previewUsd, 'USD')}</span>
                  <span className="text-slate-300 dark:text-zinc-600">·</span>
                  <span>≈ {formatCurrency(previewVes, 'VES')}</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1">
                ¿De qué cuenta o billetera es?
              </label>
              <StyledSelect
                title="¿De qué cuenta o billetera es?"
                value={selectedAccountKey}
                onChange={setSelectedAccountKey}
                options={([
                  ...QUICK_WALLET_PRESETS.map((p): StyledSelectOption => ({
                    value: `preset:${p}`,
                    label: p,
                    group: 'Billeteras y exchanges populares',
                    icon: (
                      <BankAvatar
                        name={p}
                        institution={p}
                        group={p === 'Efectivo' ? 'cash' : 'crypto'}
                        currency={coin === 'EUR' ? 'EUR' : 'USDT'}
                        size="xs"
                      />
                    ),
                  })),
                  ...accounts.map((acc): StyledSelectOption => ({
                    value: `acc:${acc.id}`,
                    label: acc.name.includes(`(${acc.currency})`)
                      ? acc.name
                      : `${acc.name} (${acc.currency})`,
                    group: 'Tus cuentas registradas',
                    icon: (
                      <BankAvatar
                        name={acc.name}
                        institution={acc.institution}
                        group={acc.group}
                        currency={acc.currency}
                        color={acc.color}
                        size="xs"
                      />
                    ),
                  })),
                  {
                    value: 'custom',
                    label: 'Otra cuenta...',
                    subtitle: 'Escribe el nombre manualmente',
                    group: 'Personalizada',
                    icon: (
                      <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-600 dark:text-zinc-300 flex items-center justify-center">
                        <Plus className="w-3.5 h-3.5" />
                      </span>
                    ),
                  },
                ]) as StyledSelectOption[]}
              />
            </div>

            {selectedAccountKey === 'custom' && (
              <input
                type="text"
                value={customAccountName}
                onChange={(e) => setCustomAccountName(e.target.value)}
                placeholder="Nombre de la cuenta o wallet"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
              />
            )}

            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Nota opcional (ej. Ahorro largo plazo)"
              className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar saldo'}
            </button>
          </form>
        )}

        {/* Saved Holdings List */}
        <div className="rounded-2xl bg-white dark:bg-[#1A1A1E] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {holdings.length === 0 ? (
            <div className="p-5 text-center text-xs text-slate-400">
              Aún no has agregado dinero en {meta.name}. Toca &ldquo;Agregar dinero&rdquo; arriba.
            </div>
          ) : (
            holdings.map((h) => {
              const hUsd = h.amount * unitUsd;
              const hVes = hUsd * bcvUsd;
              return (
                <div
                  key={h.id}
                  className="px-3.5 py-3 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BankAvatar
                      name={h.accountName}
                      institution={h.institution}
                      group={coin === 'EUR' ? 'international' : 'crypto'}
                      currency={coin === 'EUR' ? 'EUR' : 'USDT'}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {h.accountName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        {formatExtraCoinAmount(h.amount, coin, hide)}
                      </div>
                      {h.note && (
                        <div className="text-[10px] text-slate-400 truncate">
                          {h.note}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right tabular-nums">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {displayMode === 'VES'
                          ? formatCurrency(hVes, 'VES', { hide })
                          : formatCurrency(hUsd, 'USD', { hide })}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {displayMode === 'VES'
                          ? `≈ ${formatCurrency(hUsd, 'USD', { hide })}`
                          : `≈ ${formatCurrency(hVes, 'VES', { hide })}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteHolding(h.id, h.accountName)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 transition"
                      aria-label="Eliminar"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <button
          type="button"
          onClick={handleRemoveCard}
          className="w-full py-2 rounded-xl text-[11px] font-semibold text-slate-400 hover:text-rose-600 transition"
        >
          Quitar {meta.name} de Mis balances
        </button>
      </div>
    </div>
  );
}
