export type Currency = 'VES' | 'USD' | 'EUR' | 'USDT';

export type ColorPalette = 'graphite' | 'blue' | 'green' | 'purple';

export type AccountGroup = 'national' | 'international' | 'crypto' | 'cash';

export type RatePreference = 'bcv' | 'usdt' | 'custom';

export type CryptoCoinId =
  | 'BTC'
  | 'ETH'
  | 'SOL'
  | 'BNB'
  | 'USDC'
  | 'XRP'
  | 'TRX'
  | 'TON'
  | 'LTC'
  | 'DOGE';

export type BalanceRatePill = 'VES' | 'USD' | 'EUR' | 'USDT' | CryptoCoinId;

export type ExtraBalanceCoin = 'EUR' | CryptoCoinId;

export interface ExtraBalanceHolding {
  id: string;
  coin: ExtraBalanceCoin;
  amount: number;
  accountId?: string;
  accountName: string;
  institution: string;
  note?: string;
  createdAt: string;
}

export interface CryptoPriceEntry {
  priceUsd: number;
  change24hPct: number;
}

export type TransactionType = 'expense' | 'income' | 'transfer';

export type TransactionSource = 'manual' | 'voice-ai' | 'voice-local';

export interface Account {
  id: string;
  name: string;
  institution: string;
  group: AccountGroup;
  currency: Currency;
  initialBalance: number;
  color: string;
  icon: string;
  favorite?: boolean;
  archived?: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  emoji: string;
  color: string;
  parentId?: string;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: Currency;
  accountId: string;
  toAccountId?: string;
  toAmount?: number;
  toCurrency?: Currency;
  exchangeRateUsed?: number;
  categoryId?: string;
  note: string;
  date: string; // YYYY-MM-DD
  source?: TransactionSource;
  receiptDataUrl?: string;
  sharedWith?: string;
  sharedSplitCount?: number;
  createdAt: string;
}

export interface ExchangeRates {
  bcvUsd: number;
  bcvEur: number;
  usdtBinance: number;
  usdtBybit: number;
  paralelo: number;
  customUsd: number | null;
  brechaPct: number;
  updatedAt: string;
  isFallback?: boolean;
  prevBcvUsd?: number;
  prevBcvEur?: number;
  prevUsdtBinance?: number;
  cryptoPrices?: Partial<Record<CryptoCoinId, CryptoPriceEntry>>;
  cryptoUpdatedAt?: string;
}

export interface RatesCacheRecord extends ExchangeRates {
  id: 'latest';
}

export interface RateHistoryRecord {
  date: string; // YYYY-MM-DD
  bcvUsd: number;
  bcvEur: number;
  usdtBinance: number;
  paralelo: number;
  updatedAt: string;
}

export type ShortcutId =
  | 'tasas'
  | 'movimientos'
  | 'cuentas'
  | 'categorias'
  | 'recurrentes'
  | 'listas'
  | 'metas'
  | 'deudas'
  | 'tarjetas';

export type HomeWidgetId =
  | 'tendencia'
  | 'proximos'
  | 'metas'
  | 'categorias'
  | 'movimientos'
  | 'tarjetas';

export interface AppSettings {
  id: 'main';
  displayCurrency: Currency;
  balanceRatePill?: BalanceRatePill;
  balancePills?: BalanceRatePill[];
  extraBalanceCards?: ExtraBalanceCoin[];
  ratePreference: RatePreference;
  hideBalances: boolean;
  hideOnLaunch?: boolean;
  notificationsEnabled?: boolean;
  pinCode?: string;
  biometricEnabled?: boolean;
  requireLockOnLaunch?: boolean;
  language?: 'es' | 'en';
  isBetaTester?: boolean;
  showInventoryTab?: boolean;
  firstLaunchHelpShown?: boolean;
  theme: 'light' | 'dark' | 'system';
  colorPalette?: ColorPalette;
  geminiApiKey: string;
  userName: string;
  userLastName?: string;
  userEmail?: string;
  userInitials: string;
  userPhotoDataUrl?: string;
  homeShortcuts: ShortcutId[];
  homeWidgets: HomeWidgetId[];
  bankScanPrompted?: boolean;
}

export interface ParsedTransactionDraft {
  type: TransactionType;
  amount: number;
  currency: Currency;
  accountId: string;
  toAccountId?: string;
  toAmount?: number;
  toCurrency?: Currency;
  categoryId?: string;
  note: string;
}

export interface Budget {
  id: string;
  monthKey: string; // YYYY-MM
  categoryId: string;
  amount: number;
  currency: Currency;
  createdAt: string;
}

export interface BudgetPlan {
  monthKey: string;
  period: 'quincenal' | 'mensual' | 'personalizado';
  startDay: '1' | '15';
  customPayDays?: number[];
  incomeType: 'fijos' | 'variables';
  incomeSources: Array<{
    name: string;
    amountUsd: number;
    originalAmount?: number;
    currency?: Currency;
  }>;
  expectedIncomeUsd: number;
  savingsPct: number;
  savingsAmountUsd: number;
  updatedAt: string;
}

export interface TransactionTemplate {
  id: string;
  name: string;
  type: 'expense' | 'income';
  amount: number;
  currency: Currency;
  accountId: string;
  categoryId?: string;
  note: string;
  createdAt: string;
}

export interface Goal {
  id: string;
  name: string;
  emoji: string;
  goalKind?: 'emergency' | 'general' | 'custom';
  targetAmount: number;
  currentAmount: number;
  currency: Currency;
  deadline?: string;
  createdAt: string;
}

export interface Debt {
  id: string;
  kind: 'payable' | 'receivable';
  person: string;
  amount: number;
  currency: Currency;
  note: string;
  dateLent?: string;
  dueDate?: string;
  paid: boolean;
  createdAt: string;
}

export interface RecurringItem {
  id: string;
  type: 'expense' | 'income';
  title: string;
  amount: number;
  currency: Currency;
  accountId: string;
  categoryId?: string;
  dayOfMonth: number;
  active: boolean;
  createdAt: string;
}

export interface ScheduledTransaction {
  id: string;
  type: 'expense' | 'income';
  title: string;
  amount: number;
  currency: Currency;
  accountId: string;
  categoryId?: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime?: string; // HH:MM (24h)
  repeatMonthly?: boolean;
  status: 'pending' | 'executed';
  executedAt?: string;
  executedTransactionId?: string;
  createdAt: string;
}

export interface ShoppingItem {
  id: string;
  name: string;
  quantity: string;
  estimatedPrice: number;
  currency: Currency;
  listName?: string;
  note?: string;
  checked: boolean;
  createdAt: string;
}

export interface CreditCard {
  id: string;
  name: string;
  bank: string;
  currency: Currency;
  limitAmount: number;
  usedAmount: number;
  cutoffDay: number;
  dueDay: number;
  color: string;
  createdAt: string;
}

export type InventoryCategory =
  | 'pantry'
  | 'fridge'
  | 'cleaning'
  | 'hygiene'
  | 'home'
  | 'other';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
  minQuantity: number;
  location?: string;
  note?: string;
  updatedAt: string;
  createdAt: string;
}
