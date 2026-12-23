import {
  BALANCE_PILL_CATALOG,
  DEFAULT_FALLBACK_CRYPTO_PRICES,
} from '@/lib/crypto-catalog';
import type {
  BalanceRatePill,
  CryptoCoinId,
  CryptoPriceEntry,
  Currency,
  ExchangeRates,
  RatePreference,
} from '@/types/finance';

export const DEFAULT_FALLBACK_RATES: ExchangeRates = {
  bcvUsd: 940.77,
  bcvEur: 1006.78,
  usdtBinance: 1075.9,
  usdtBybit: 1081.0,
  paralelo: 1076.29,
  customUsd: null,
  brechaPct: 14.36,
  updatedAt: new Date(0).toISOString(),
  isFallback: true,
  cryptoPrices: { ...DEFAULT_FALLBACK_CRYPTO_PRICES },
  cryptoUpdatedAt: new Date(0).toISOString(),
};

interface DolarApiEntry {
  moneda?: string;
  fuente?: string;
  nombre?: string;
  promedio?: number;
  fechaActualizacion?: string;
}

interface UsdtVeResponse {
  success?: boolean;
  data?: {
    binance?: { buy_rate?: number; sell_rate?: number };
    bybit?: { buy_rate?: number; sell_rate?: number };
    bcv?: { rate?: number };
    brecha_pct?: number;
    captured_at?: string;
  };
}

async function fetchJsonWithTimeout<T>(url: string, ms = 7000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface BinanceTicker24h {
  symbol?: string;
  lastPrice?: string;
  priceChangePercent?: string;
}

type CoinGeckoSimpleResponse = Record<
  string,
  { usd?: number; usd_24h_change?: number } | undefined
>;

export async function fetchLiveCryptoPricesClient(): Promise<
  Partial<Record<CryptoCoinId, CryptoPriceEntry>> | null
> {
  const cryptoItems = BALANCE_PILL_CATALOG.filter((c) => c.kind === 'crypto');
  const binanceSymbols = cryptoItems
    .map((c) => c.binanceSymbol)
    .filter((s): s is string => Boolean(s));

  try {
    const encoded = encodeURIComponent(JSON.stringify(binanceSymbols));
    const list = await fetchJsonWithTimeout<BinanceTicker24h[]>(
      `https://api.binance.com/api/v3/ticker/24hr?symbols=${encoded}`,
      7000
    );
    if (Array.isArray(list) && list.length > 0) {
      const out: Partial<Record<CryptoCoinId, CryptoPriceEntry>> = {};
      for (const row of list) {
        const meta = cryptoItems.find((c) => c.binanceSymbol === row.symbol);
        if (!meta || meta.kind !== 'crypto') continue;
        const priceUsd = Number.parseFloat(row.lastPrice || '0');
        const change24hPct = Number.parseFloat(row.priceChangePercent || '0');
        if (Number.isFinite(priceUsd) && priceUsd > 0) {
          out[meta.id as CryptoCoinId] = {
            priceUsd,
            change24hPct: Number.isFinite(change24hPct)
              ? Number(change24hPct.toFixed(2))
              : 0,
          };
        }
      }
      if (Object.keys(out).length > 0) return out;
    }
  } catch {
    // Fallback to CoinGecko below
  }

  try {
    const ids = cryptoItems
      .map((c) => c.coingeckoId)
      .filter((s): s is string => Boolean(s))
      .join(',');
    const data = await fetchJsonWithTimeout<CoinGeckoSimpleResponse>(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(
        ids
      )}&vs_currencies=usd&include_24hr_change=true`,
      7000
    );
    if (data && typeof data === 'object') {
      const out: Partial<Record<CryptoCoinId, CryptoPriceEntry>> = {};
      for (const meta of cryptoItems) {
        if (!meta.coingeckoId) continue;
        const entry = data[meta.coingeckoId];
        if (entry?.usd && Number.isFinite(entry.usd) && entry.usd > 0) {
          out[meta.id as CryptoCoinId] = {
            priceUsd: entry.usd,
            change24hPct:
              typeof entry.usd_24h_change === 'number' &&
              Number.isFinite(entry.usd_24h_change)
                ? Number(entry.usd_24h_change.toFixed(2))
                : 0,
          };
        }
      }
      if (Object.keys(out).length > 0) return out;
    }
  } catch {
    // Both crypto providers unavailable
  }

  return null;
}

export async function fetchLiveRatesClient(): Promise<ExchangeRates> {
  const [dolaresRes, euroRes, usdtRes, cryptoRes] = await Promise.allSettled([
    fetchJsonWithTimeout<DolarApiEntry[]>('https://ve.dolarapi.com/v1/dolares'),
    fetchJsonWithTimeout<DolarApiEntry>('https://ve.dolarapi.com/v1/euros/oficial'),
    fetchJsonWithTimeout<UsdtVeResponse>('https://www.usdt.com.ve/api/v1/rates/current'),
    fetchLiveCryptoPricesClient(),
  ]);

  let bcvUsd = 0;
  let paralelo = 0;
  let bcvEur = 0;
  let usdtBinance = 0;
  let usdtBybit = 0;
  let brechaPct = 0;
  let anySuccess = false;

  if (dolaresRes.status === 'fulfilled' && Array.isArray(dolaresRes.value)) {
    const oficial = dolaresRes.value.find((d) => d.fuente === 'oficial');
    const paral = dolaresRes.value.find((d) => d.fuente === 'paralelo');
    if (oficial?.promedio && oficial.promedio > 0) {
      bcvUsd = oficial.promedio;
      anySuccess = true;
    }
    if (paral?.promedio && paral.promedio > 0) {
      paralelo = paral.promedio;
      anySuccess = true;
    }
  }

  if (euroRes.status === 'fulfilled' && euroRes.value?.promedio && euroRes.value.promedio > 0) {
    bcvEur = euroRes.value.promedio;
    anySuccess = true;
  } else {
    try {
      const eurosList = await fetchJsonWithTimeout<DolarApiEntry[]>(
        'https://ve.dolarapi.com/v1/euros'
      );
      const eurOficial = Array.isArray(eurosList)
        ? eurosList.find((e) => e.fuente === 'oficial')
        : undefined;
      if (eurOficial?.promedio && eurOficial.promedio > 0) {
        bcvEur = eurOficial.promedio;
        anySuccess = true;
      }
    } catch {
      // Keep fallback EUR calculation below
    }
  }

  if (usdtRes.status === 'fulfilled' && usdtRes.value?.data) {
    const d = usdtRes.value.data;
    if (d.binance?.buy_rate && d.binance.buy_rate > 0) {
      usdtBinance = d.binance.buy_rate;
      anySuccess = true;
    }
    if (d.bybit?.buy_rate && d.bybit.buy_rate > 0) {
      usdtBybit = d.bybit.buy_rate;
      anySuccess = true;
    }
    if (bcvUsd <= 0 && d.bcv?.rate && d.bcv.rate > 0) {
      bcvUsd = d.bcv.rate;
      anySuccess = true;
    }
    if (typeof d.brecha_pct === 'number' && Number.isFinite(d.brecha_pct)) {
      brechaPct = d.brecha_pct;
    }
  }

  const finalBcvUsd = bcvUsd > 0 ? bcvUsd : DEFAULT_FALLBACK_RATES.bcvUsd;
  const finalUsdtBinance =
    usdtBinance > 0
      ? usdtBinance
      : paralelo > 0
      ? paralelo
      : DEFAULT_FALLBACK_RATES.usdtBinance;
  const finalUsdtBybit = usdtBybit > 0 ? usdtBybit : finalUsdtBinance;
  const finalParalelo = paralelo > 0 ? paralelo : finalUsdtBinance;
  const finalBcvEur =
    bcvEur > 0
      ? bcvEur
      : Number(
          (
            finalBcvUsd *
            (DEFAULT_FALLBACK_RATES.bcvEur / DEFAULT_FALLBACK_RATES.bcvUsd)
          ).toFixed(2)
        );
  const finalBrecha =
    brechaPct > 0
      ? brechaPct
      : finalBcvUsd > 0
      ? ((finalUsdtBinance - finalBcvUsd) / finalBcvUsd) * 100
      : DEFAULT_FALLBACK_RATES.brechaPct;

  const liveCrypto =
    cryptoRes.status === 'fulfilled' && cryptoRes.value ? cryptoRes.value : null;

  return {
    bcvUsd: Number(finalBcvUsd.toFixed(4)),
    bcvEur: Number(finalBcvEur.toFixed(4)),
    usdtBinance: Number(finalUsdtBinance.toFixed(4)),
    usdtBybit: Number(finalUsdtBybit.toFixed(4)),
    paralelo: Number(finalParalelo.toFixed(4)),
    customUsd: null,
    brechaPct: Number(finalBrecha.toFixed(2)),
    updatedAt: new Date().toISOString(),
    isFallback: !anySuccess,
    cryptoPrices: liveCrypto ?? undefined,
    cryptoUpdatedAt: liveCrypto ? new Date().toISOString() : undefined,
  };
}

export function getEffectiveUsdVesRate(
  rates: ExchangeRates,
  preference: RatePreference
): number {
  if (preference === 'custom' && rates.customUsd && rates.customUsd > 0) {
    return rates.customUsd;
  }
  if (preference === 'usdt') {
    return rates.usdtBinance > 0
      ? rates.usdtBinance
      : rates.paralelo > 0
      ? rates.paralelo
      : rates.bcvUsd;
  }
  return rates.bcvUsd > 0 ? rates.bcvUsd : rates.paralelo || 1;
}

export function getRateToVes(
  currency: Currency,
  rates: ExchangeRates,
  preference: RatePreference
): number {
  switch (currency) {
    case 'VES':
      return 1;
    case 'USD':
      return getEffectiveUsdVesRate(rates, preference);
    case 'USDT':
      if (preference === 'custom' && rates.customUsd && rates.customUsd > 0) {
        return rates.customUsd;
      }
      return rates.usdtBinance > 0
        ? rates.usdtBinance
        : rates.paralelo > 0
        ? rates.paralelo
        : rates.bcvUsd;
    case 'EUR':
      if (rates.bcvEur > 0) {
        if (preference === 'usdt' && rates.bcvUsd > 0 && rates.usdtBinance > 0) {
          const eurUsdRatio = rates.bcvEur / rates.bcvUsd;
          return rates.usdtBinance * eurUsdRatio;
        }
        return rates.bcvEur;
      }
      return getEffectiveUsdVesRate(rates, preference) * 1.07;
  }
}

export function convertAmount(
  amount: number,
  from: Currency,
  to: Currency,
  rates: ExchangeRates,
  preference: RatePreference
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return amount;
  const fromToVes = getRateToVes(from, rates, preference);
  const toToVes = getRateToVes(to, rates, preference);
  if (toToVes <= 0) return amount;
  return (amount * fromToVes) / toToVes;
}

export function isCashUsdAccount(acc?: { group?: string; currency?: string } | null): boolean {
  return Boolean(acc && acc.group === 'cash' && acc.currency === 'USD');
}

export function convertAccountsToUsdAtRate(
  vesTotal: number,
  usdTotal: number,
  usdtTotal: number,
  eurTotal: number,
  ratePill: BalanceRatePill,
  rates: ExchangeRates,
  cashUsdTotal = 0
): number {
  const selectedRate =
    ratePill === 'EUR'
      ? rates.bcvEur > 0
        ? rates.bcvEur
        : rates.bcvUsd * 1.07
      : ratePill === 'USDT'
      ? rates.usdtBinance > 0
        ? rates.usdtBinance
        : rates.bcvUsd
      : rates.bcvUsd > 0
      ? rates.bcvUsd
      : 1;

  const safeSelected = selectedRate > 0 ? selectedRate : 1;
  const safeEur = rates.bcvEur > 0 ? rates.bcvEur : safeSelected;
  const safeUsdt = rates.usdtBinance > 0 ? rates.usdtBinance : safeSelected;

  const vesAsUsd = vesTotal / safeSelected;
  const usdtAsUsd = ratePill === 'USDT' ? usdtTotal : (usdtTotal * safeUsdt) / safeSelected;
  // Physical cash USD is always valued at USDT rate, never BCV
  const cashUsdAsUsd = ratePill === 'USDT' ? cashUsdTotal : (cashUsdTotal * safeUsdt) / safeSelected;
  const eurAsUsd = ratePill === 'EUR' ? eurTotal : (eurTotal * safeEur) / safeSelected;

  const total = usdTotal + vesAsUsd + usdtAsUsd + cashUsdAsUsd + eurAsUsd;
  return Number.isFinite(total) ? total : 0;
}

export function convertAccountsToVes(
  vesTotal: number,
  usdTotal: number,
  usdtTotal: number,
  eurTotal: number,
  rates: ExchangeRates,
  cashUsdTotal = 0
): number {
  const bcvUsd = rates.bcvUsd > 0 ? rates.bcvUsd : 1;
  const bcvEur = rates.bcvEur > 0 ? rates.bcvEur : bcvUsd * 1.07;
  const usdt = rates.usdtBinance > 0 ? rates.usdtBinance : bcvUsd;
  // Physical cash USD is always valued at USDT rate
  const total =
    vesTotal + usdTotal * bcvUsd + eurTotal * bcvEur + (usdtTotal + cashUsdTotal) * usdt;
  return Number.isFinite(total) ? total : 0;
}

export function formatCurrency(
  amount: number,
  currency: Currency,
  options?: { compact?: boolean; hide?: boolean; decimals?: number; spaceAfterSymbol?: boolean }
): string {
  if (options?.hide) {
    return currency === 'VES'
      ? 'Bs. ▪▪▪▪▪'
      : currency === 'EUR'
      ? '€ ▪▪▪▪'
      : currency === 'USDT'
      ? '▪▪▪▪ USDT'
      : '$ ▪▪▪▪';
  }

  const safe = Number.isFinite(amount) ? amount : 0;
  const abs = Math.abs(safe);
  const sign = safe < 0 ? '-' : '';
  const decimals = options?.decimals ?? 2;
  const gap = options?.spaceAfterSymbol ? ' ' : '';

  if (options?.compact && abs >= 1_000_000) {
    const compactNum = new Intl.NumberFormat('es-VE', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 1,
    }).format(abs / 1_000_000);
    if (currency === 'VES') return `${sign}Bs. ${compactNum}M`;
    if (currency === 'EUR') return `${sign}€${gap}${compactNum}M`;
    if (currency === 'USDT') return `${sign}${compactNum}M USDT`;
    return `${sign}$${gap}${compactNum}M`;
  }

  if (currency === 'VES') {
    const formatted = new Intl.NumberFormat('es-VE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(abs);
    return `${sign}Bs. ${formatted}`;
  }

  if (currency === 'EUR') {
    const formatted = new Intl.NumberFormat('es-VE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(abs);
    return `${sign}€${gap}${formatted}`;
  }

  if (currency === 'USDT') {
    const formatted = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(abs);
    return `${sign}${formatted} USDT`;
  }

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${sign}$${gap}${formatted}`;
}

export function formatRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '—';
  return new Intl.NumberFormat('es-VE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(rate);
}
