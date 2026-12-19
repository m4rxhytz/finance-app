import { formatCurrency } from '@/lib/rates';
import type {
  BalanceRatePill,
  CryptoCoinId,
  CryptoPriceEntry,
  ExchangeRates,
  ExtraBalanceCoin,
} from '@/types/finance';

export const DEFAULT_BALANCE_PILLS: BalanceRatePill[] = ['VES', 'USD', 'EUR', 'USDT'];

export const CRYPTO_PILL_IDS: CryptoCoinId[] = [
  'BTC',
  'ETH',
  'SOL',
  'BNB',
  'USDC',
  'XRP',
  'TRX',
  'TON',
  'LTC',
  'DOGE',
];

export interface BalancePillMeta {
  id: BalanceRatePill;
  label: string;
  name: string;
  kind: 'fiat' | 'crypto';
  symbol?: string;
  logoPath?: string;
  binanceSymbol?: string;
  coingeckoId?: string;
  decimals?: number;
  fallbackPriceUsd?: number;
}

export const BALANCE_PILL_CATALOG: BalancePillMeta[] = [
  { id: 'VES', label: 'Bs', name: 'Bolívares', kind: 'fiat' },
  { id: 'USD', label: 'USD', name: 'Dólar BCV', kind: 'fiat' },
  { id: 'EUR', label: 'EUR', name: 'Euro BCV', kind: 'fiat' },
  {
    id: 'USDT',
    label: 'USDT',
    name: 'Tether',
    kind: 'fiat',
    logoPath: '/crypto/usdt.png',
  },
  {
    id: 'BTC',
    label: 'BTC',
    name: 'Bitcoin',
    kind: 'crypto',
    symbol: '₿',
    logoPath: '/crypto/btc.png',
    binanceSymbol: 'BTCUSDT',
    coingeckoId: 'bitcoin',
    decimals: 6,
    fallbackPriceUsd: 47040.38,
  },
  {
    id: 'ETH',
    label: 'ETH',
    name: 'Ethereum',
    kind: 'crypto',
    symbol: 'Ξ',
    logoPath: '/crypto/eth.png',
    binanceSymbol: 'ETHUSDT',
    coingeckoId: 'ethereum',
    decimals: 5,
    fallbackPriceUsd: 1563.72,
  },
  {
    id: 'SOL',
    label: 'SOL',
    name: 'Solana',
    kind: 'crypto',
    logoPath: '/crypto/sol.png',
    binanceSymbol: 'SOLUSDT',
    coingeckoId: 'solana',
    decimals: 4,
    fallbackPriceUsd: 59.66,
  },
  {
    id: 'BNB',
    label: 'BNB',
    name: 'BNB',
    kind: 'crypto',
    logoPath: '/crypto/bnb.png',
    binanceSymbol: 'BNBUSDT',
    coingeckoId: 'binancecoin',
    decimals: 4,
    fallbackPriceUsd: 452.1,
  },
  {
    id: 'USDC',
    label: 'USDC',
    name: 'USD Coin',
    kind: 'crypto',
    logoPath: '/crypto/usdc.png',
    binanceSymbol: 'USDCUSDT',
    coingeckoId: 'usd-coin',
    decimals: 2,
    fallbackPriceUsd: 1.0,
  },
  {
    id: 'XRP',
    label: 'XRP',
    name: 'XRP',
    kind: 'crypto',
    logoPath: '/crypto/xrp.png',
    binanceSymbol: 'XRPUSDT',
    coingeckoId: 'ripple',
    decimals: 2,
    fallbackPriceUsd: 0.7919,
  },
  {
    id: 'TRX',
    label: 'TRX',
    name: 'TRON',
    kind: 'crypto',
    logoPath: '/crypto/trx.png',
    binanceSymbol: 'TRXUSDT',
    coingeckoId: 'tron',
    decimals: 2,
    fallbackPriceUsd: 0.2814,
  },
  {
    id: 'TON',
    label: 'TON',
    name: 'Toncoin',
    kind: 'crypto',
    logoPath: '/crypto/ton.png',
    binanceSymbol: 'TONUSDT',
    coingeckoId: 'the-open-network',
    decimals: 3,
    fallbackPriceUsd: 1.6,
  },
  {
    id: 'LTC',
    label: 'LTC',
    name: 'Litecoin',
    kind: 'crypto',
    symbol: 'Ł',
    logoPath: '/crypto/ltc.png',
    binanceSymbol: 'LTCUSDT',
    coingeckoId: 'litecoin',
    decimals: 4,
    fallbackPriceUsd: 42.55,
  },
  {
    id: 'DOGE',
    label: 'DOGE',
    name: 'Dogecoin',
    kind: 'crypto',
    symbol: 'Ð',
    logoPath: '/crypto/doge.png',
    binanceSymbol: 'DOGEUSDT',
    coingeckoId: 'dogecoin',
    decimals: 1,
    fallbackPriceUsd: 0.04983,
  },
];

export const DEFAULT_FALLBACK_CRYPTO_PRICES: Record<CryptoCoinId, CryptoPriceEntry> = {
  BTC: { priceUsd: 47040.38, change24hPct: 0 },
  ETH: { priceUsd: 1563.72, change24hPct: 0 },
  SOL: { priceUsd: 59.66, change24hPct: 0 },
  BNB: { priceUsd: 452.1, change24hPct: 0 },
  USDC: { priceUsd: 1.0, change24hPct: 0 },
  XRP: { priceUsd: 0.7919, change24hPct: 0 },
  TRX: { priceUsd: 0.2814, change24hPct: 0 },
  TON: { priceUsd: 1.6, change24hPct: 0 },
  LTC: { priceUsd: 42.55, change24hPct: 0 },
  DOGE: { priceUsd: 0.04983, change24hPct: 0 },
};

const PILL_META_MAP = new Map<BalanceRatePill, BalancePillMeta>(
  BALANCE_PILL_CATALOG.map((item) => [item.id, item])
);

export function isCryptoPill(pill: BalanceRatePill): pill is CryptoCoinId {
  return CRYPTO_PILL_IDS.includes(pill as CryptoCoinId);
}

export function getBalancePillMeta(pill: BalanceRatePill): BalancePillMeta {
  return (
    PILL_META_MAP.get(pill) ?? {
      id: 'USD',
      label: 'USD',
      name: 'Dólar BCV',
      kind: 'fiat',
    }
  );
}

export function formatUsdMarketPrice(price: number): string {
  if (!Number.isFinite(price) || price <= 0) return '$0.00';
  if (price >= 1000) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (price >= 1) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (price >= 0.01) {
    return `$${price.toLocaleString('en-US', {
      minimumFractionDigits: 4,
      maximumFractionDigits: 4,
    })}`;
  }
  return `$${price.toLocaleString('en-US', {
    minimumFractionDigits: 5,
    maximumFractionDigits: 5,
  })}`;
}

export function formatCryptoAmount(
  amount: number,
  coin: CryptoCoinId,
  hide = false
): string {
  if (hide) return `•••• ${coin}`;
  const meta = getBalancePillMeta(coin);
  const decimals = meta.decimals ?? 4;
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = safe.toLocaleString('en-US', {
    minimumFractionDigits: Math.min(2, decimals),
    maximumFractionDigits: decimals,
  });
  return `${formatted} ${coin}`;
}

export function getExtraCoinUnitUsd(
  coin: ExtraBalanceCoin,
  rates: ExchangeRates
): number {
  if (coin === 'EUR') {
    const usd = rates.bcvUsd > 0 ? rates.bcvUsd : 1;
    const eur = rates.bcvEur > 0 ? rates.bcvEur : usd * 1.07;
    return eur / usd;
  }
  const entry = rates.cryptoPrices?.[coin] ?? DEFAULT_FALLBACK_CRYPTO_PRICES[coin];
  return entry.priceUsd > 0 ? entry.priceUsd : 0;
}

export function formatExtraCoinAmount(
  amount: number,
  coin: ExtraBalanceCoin,
  hide = false
): string {
  if (coin === 'EUR') {
    return formatCurrency(amount, 'EUR', { hide, spaceAfterSymbol: true });
  }
  return formatCryptoAmount(amount, coin, hide);
}
