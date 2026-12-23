'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Info,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CurrencyFlagBadge } from '@/components/CurrencyFlagBadge';
import {
  BALANCE_PILL_CATALOG,
  DEFAULT_BALANCE_PILLS,
  DEFAULT_FALLBACK_CRYPTO_PRICES,
  formatUsdMarketPrice,
  getBalancePillMeta,
  isCryptoPill,
} from '@/lib/crypto-catalog';
import { formatRate } from '@/lib/rates';
import type { BalanceRatePill, ExchangeRates, RateHistoryRecord } from '@/types/finance';

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export function getPillPriceAndChange(
  pill: BalanceRatePill,
  rates: ExchangeRates,
  ratesHistory: RateHistoryRecord[]
): { priceText: string; changePct: number | null } {
  if (isCryptoPill(pill)) {
    const entry = rates.cryptoPrices?.[pill] ?? DEFAULT_FALLBACK_CRYPTO_PRICES[pill];
    return {
      priceText: formatUsdMarketPrice(entry.priceUsd),
      changePct: Number.isFinite(entry.change24hPct) ? entry.change24hPct : 0,
    };
  }

  const today = getTodayIso();
  const prevRow = ratesHistory.find((r) => r.date < today);

  if (pill === 'EUR') {
    const prev =
      prevRow && prevRow.bcvEur > 0 ? prevRow.bcvEur : rates.prevBcvEur ?? 0;
    const pct =
      prev > 0 && rates.bcvEur > 0 ? ((rates.bcvEur - prev) / prev) * 100 : null;
    return { priceText: `Bs ${formatRate(rates.bcvEur)}`, changePct: pct };
  }

  if (pill === 'USDT') {
    const prev =
      prevRow && prevRow.usdtBinance > 0
        ? prevRow.usdtBinance
        : rates.prevUsdtBinance ?? 0;
    const pct =
      prev > 0 && rates.usdtBinance > 0
        ? ((rates.usdtBinance - prev) / prev) * 100
        : null;
    return { priceText: `Bs ${formatRate(rates.usdtBinance)}`, changePct: pct };
  }

  const prev = prevRow && prevRow.bcvUsd > 0 ? prevRow.bcvUsd : rates.prevBcvUsd ?? 0;
  const pct =
    prev > 0 && rates.bcvUsd > 0 ? ((rates.bcvUsd - prev) / prev) * 100 : null;
  return { priceText: `Bs ${formatRate(rates.bcvUsd)}`, changePct: pct };
}

function TrendBadge({ pct }: { pct: number | null }) {
  if (pct === null || !Number.isFinite(pct) || Math.abs(pct) < 0.005) {
    return (
      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400 tabular-nums">
        0.00%
      </span>
    );
  }
  const up = pct > 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
        up
          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
          : 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
      }`}
    >
      {up ? '▲' : '▼'} {up ? '+' : ''}
      {pct.toFixed(2)}%
    </span>
  );
}

export function BalancePillsEditor() {
  const { settings, rates, ratesHistory, updateSettings, refreshRates, ratesLoading } =
    useApp();
  const [search, setSearch] = useState('');

  const activePills: BalanceRatePill[] = useMemo(() => {
    const raw = settings.balancePills;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    return DEFAULT_BALANCE_PILLS;
  }, [settings.balancePills]);

  const setActivePills = (next: BalanceRatePill[]) => {
    if (next.length === 0) return;
    const currentSelected = settings.balanceRatePill || 'USD';
    const patch: { balancePills: BalanceRatePill[]; balanceRatePill?: BalanceRatePill } = {
      balancePills: next,
    };
    if (!next.includes(currentSelected)) {
      patch.balanceRatePill = next[0];
    }
    updateSettings(patch);
  };

  const toggleAdd = (id: BalanceRatePill) => {
    if (activePills.includes(id)) {
      if (activePills.length <= 1) return;
      setActivePills(activePills.filter((p) => p !== id));
    } else {
      setActivePills([...activePills, id]);
    }
  };

  const movePill = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activePills.length) return;
    const copy = [...activePills];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    setActivePills(copy);
  };

  const restoreDefaults = () => {
    updateSettings({
      balancePills: [...DEFAULT_BALANCE_PILLS],
      balanceRatePill: DEFAULT_BALANCE_PILLS.includes(settings.balanceRatePill || 'USD')
        ? settings.balanceRatePill
        : 'USD',
    });
  };

  const q = search.trim().toLowerCase();
  const filteredCatalog = useMemo(() => {
    if (!q) return BALANCE_PILL_CATALOG;
    return BALANCE_PILL_CATALOG.filter(
      (item) =>
        item.id.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q)
    );
  }, [q]);

  const fiatItems = filteredCatalog.filter((i) => i.kind === 'fiat');
  const cryptoItems = filteredCatalog.filter((i) => i.kind === 'crypto');

  return (
    <div className="space-y-5">
      {/* Info note matching strict notification rule */}
      <div className="rounded-2xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/10 p-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
        <Info className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0 mt-0.5" />
        <span>
          Las notificaciones automáticas cada 6 horas solo incluyen{' '}
          <strong className="text-slate-800 dark:text-white">USD, EUR y USDT</strong>. Las criptomonedas
          se actualizan dentro de la app.
        </span>
      </div>

      {/* Active Pills */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Mostradas en Mi balance ({activePills.length})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Reordena o quita monedas de la barra principal.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => refreshRates()}
              disabled={ratesLoading}
              className="p-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-200 dark:hover:bg-white/15 transition disabled:opacity-60"
              aria-label="Actualizar precios"
              title="Actualizar precios"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${ratesLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={restoreDefaults}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-[11px] font-bold hover:bg-slate-200 dark:hover:bg-white/15 transition"
            >
              <RotateCcw className="w-3 h-3" />
              Restaurar
            </button>
          </div>
        </div>

        <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {activePills.map((id, idx) => {
            const meta = getBalancePillMeta(id);
            const info = getPillPriceAndChange(id, rates, ratesHistory);
            const canRemove = activePills.length > 1;
            return (
              <div
                key={id}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CurrencyFlagBadge currency={id} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400 truncate">
                        {meta.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                        {info.priceText}
                      </span>
                      <TrendBadge pct={info.changePct} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => movePill(idx, -1)}
                    className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-200 flex items-center justify-center disabled:opacity-30"
                    aria-label={`Subir ${meta.label}`}
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === activePills.length - 1}
                    onClick={() => movePill(idx, 1)}
                    className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-200 flex items-center justify-center disabled:opacity-30"
                    aria-label={`Bajar ${meta.label}`}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!canRemove}
                    onClick={() => toggleAdd(id)}
                    className="w-7 h-7 rounded-lg bg-rose-500 text-white flex items-center justify-center disabled:opacity-35"
                    aria-label={`Quitar ${meta.label}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Catalog Search */}
      <section className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar moneda o cripto..."
            className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 dark:focus:border-white/30"
          />
        </div>

        {fiatItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400 px-1">
              Monedas base
            </div>
            <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
              {fiatItems.map((meta) => {
                const active = activePills.includes(meta.id);
                const info = getPillPriceAndChange(meta.id, rates, ratesHistory);
                const disableRemove = active && activePills.length <= 1;
                return (
                  <div
                    key={meta.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CurrencyFlagBadge currency={meta.id} size="sm" />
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
                            {info.priceText}
                          </span>
                          <TrendBadge pct={info.changePct} />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={disableRemove}
                      onClick={() => toggleAdd(meta.id)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition disabled:opacity-40 ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      }`}
                    >
                      {active ? (
                        'Activa'
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          Agregar
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {cryptoItems.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400 px-1">
              Criptomonedas populares
            </div>
            <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
              {cryptoItems.map((meta) => {
                const active = activePills.includes(meta.id);
                const info = getPillPriceAndChange(meta.id, rates, ratesHistory);
                const disableRemove = active && activePills.length <= 1;
                return (
                  <div
                    key={meta.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CurrencyFlagBadge currency={meta.id} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">
                            {meta.name}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400">
                            {meta.id}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                            {info.priceText}
                          </span>
                          <TrendBadge pct={info.changePct} />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={disableRemove}
                      onClick={() => toggleAdd(meta.id)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1 shrink-0 transition disabled:opacity-40 ${
                        active
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      }`}
                    >
                      {active ? (
                        'Activa'
                      ) : (
                        <>
                          <Plus className="w-3 h-3" />
                          Agregar
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {filteredCatalog.length === 0 && (
          <div className="rounded-2xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200/80 dark:border-white/10 p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
            No se encontró ninguna moneda con &ldquo;{search}&rdquo;.
          </div>
        )}
      </section>
    </div>
  );
}
