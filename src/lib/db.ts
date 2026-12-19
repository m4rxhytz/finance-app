import Dexie, { type Table } from 'dexie';
import type {
  Account,
  AppSettings,
  Budget,
  BudgetPlan,
  Category,
  CreditCard,
  Debt,
  ExtraBalanceHolding,
  Goal,
  RateHistoryRecord,
  RatesCacheRecord,
  RecurringItem,
  ScheduledTransaction,
  ShoppingItem,
  Transaction,
  TransactionTemplate,
} from '@/types/finance';
import { getDefaultCategories } from '@/lib/presets';
import { DEFAULT_FALLBACK_RATES } from '@/lib/rates';
import { resolveIconKey } from '@/components/CategoryIcon';

class FinanzasDB extends Dexie {
  accounts!: Table<Account, string>;
  transactions!: Table<Transaction, string>;
  categories!: Table<Category, string>;
  ratesCache!: Table<RatesCacheRecord, string>;
  settings!: Table<AppSettings, string>;
  budgets!: Table<Budget, string>;
  budgetPlans!: Table<BudgetPlan, string>;
  templates!: Table<TransactionTemplate, string>;
  goals!: Table<Goal, string>;
  debts!: Table<Debt, string>;
  recurring!: Table<RecurringItem, string>;
  scheduledTransactions!: Table<ScheduledTransaction, string>;
  shoppingItems!: Table<ShoppingItem, string>;
  creditCards!: Table<CreditCard, string>;
  ratesHistory!: Table<RateHistoryRecord, string>;
  cryptoHoldings!: Table<ExtraBalanceHolding, string>;

  constructor() {
    super('finanzas-ve-db');
    this.version(1).stores({
      accounts: 'id, group, currency, name, createdAt',
      transactions: 'id, type, accountId, toAccountId, categoryId, currency, date, createdAt',
      categories: 'id, type, name',
      ratesCache: 'id',
      settings: 'id',
    });
    this.version(2).stores({
      accounts: 'id, group, currency, name, createdAt',
      transactions: 'id, type, accountId, toAccountId, categoryId, currency, date, createdAt',
      categories: 'id, type, name',
      ratesCache: 'id',
      settings: 'id',
      budgets: 'id, monthKey, categoryId',
      goals: 'id, createdAt',
      debts: 'id, kind, paid, createdAt',
      recurring: 'id, type, active, dayOfMonth',
      shoppingItems: 'id, checked, createdAt',
      creditCards: 'id, createdAt',
    });
    this.version(3).stores({
      accounts: 'id, group, currency, name, createdAt',
      transactions: 'id, type, accountId, toAccountId, categoryId, currency, date, createdAt',
      categories: 'id, type, name, parentId',
      ratesCache: 'id',
      ratesHistory: 'date',
      settings: 'id',
      budgets: 'id, monthKey, categoryId',
      budgetPlans: 'monthKey',
      templates: 'id, type, createdAt',
      goals: 'id, createdAt',
      debts: 'id, kind, paid, createdAt',
      recurring: 'id, type, active, dayOfMonth',
      shoppingItems: 'id, checked, createdAt',
      creditCards: 'id, createdAt',
    });
    this.version(4).stores({
      accounts: 'id, group, currency, name, createdAt',
      transactions: 'id, type, accountId, toAccountId, categoryId, currency, date, createdAt',
      categories: 'id, type, name, parentId',
      ratesCache: 'id',
      ratesHistory: 'date',
      settings: 'id',
      budgets: 'id, monthKey, categoryId',
      budgetPlans: 'monthKey',
      templates: 'id, type, createdAt',
      goals: 'id, createdAt',
      debts: 'id, kind, paid, createdAt',
      recurring: 'id, type, active, dayOfMonth',
      scheduledTransactions: 'id, status, scheduledDate, accountId, createdAt',
      shoppingItems: 'id, checked, createdAt',
      creditCards: 'id, createdAt',
    });
    this.version(5).stores({
      accounts: 'id, group, currency, name, createdAt',
      transactions: 'id, type, accountId, toAccountId, categoryId, currency, date, createdAt',
      categories: 'id, type, name, parentId',
      ratesCache: 'id',
      ratesHistory: 'date',
      settings: 'id',
      budgets: 'id, monthKey, categoryId',
      budgetPlans: 'monthKey',
      templates: 'id, type, createdAt',
      goals: 'id, createdAt',
      debts: 'id, kind, paid, createdAt',
      recurring: 'id, type, active, dayOfMonth',
      scheduledTransactions: 'id, status, scheduledDate, accountId, createdAt',
      shoppingItems: 'id, checked, createdAt',
      creditCards: 'id, createdAt',
      cryptoHoldings: 'id, coin, accountId, createdAt',
    });
  }
}

export const db = new FinanzasDB();

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'main',
  displayCurrency: 'USD',
  balanceRatePill: 'USD',
  balancePills: ['VES', 'USD', 'EUR', 'USDT'],
  extraBalanceCards: [],
  ratePreference: 'bcv',
  hideBalances: false,
  hideOnLaunch: false,
  notificationsEnabled: true,
  pinCode: '',
  theme: 'light',
  colorPalette: 'graphite',
  geminiApiKey: '',
  userName: 'Finance',
  userLastName: '',
  userEmail: '',
  userInitials: 'F',
  userPhotoDataUrl: '',
  homeShortcuts: ['tasas', 'movimientos', 'cuentas'],
  homeWidgets: [],
  bankScanPrompted: false,
};

let initPromise: Promise<void> | null = null;

export async function ensureInitialized(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const nowIso = new Date().toISOString();

    const existingSettings = await db.settings.get('main');
    if (!existingSettings) {
      await db.settings.put(DEFAULT_SETTINGS);
    } else {
      const upgradeDefaultProfile =
        (existingSettings.userInitials === 'MP' && existingSettings.userName === 'Mi Perfil') ||
        (existingSettings.userName === 'Finanzas' &&
          !existingSettings.userLastName &&
          !existingSettings.userEmail &&
          existingSettings.userInitials === 'F');
      const merged: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...existingSettings,
        userName: upgradeDefaultProfile ? 'Finance' : existingSettings.userName || 'Finance',
        userInitials: upgradeDefaultProfile ? 'F' : existingSettings.userInitials || 'F',
        balanceRatePill: existingSettings.balanceRatePill || 'USD',
        colorPalette: existingSettings.colorPalette || 'graphite',
        theme: 'light',
        hideBalances: existingSettings.hideOnLaunch ? true : existingSettings.hideBalances,
        homeShortcuts:
          Array.isArray(existingSettings.homeShortcuts) &&
          existingSettings.homeShortcuts.length > 0
            ? existingSettings.homeShortcuts
            : DEFAULT_SETTINGS.homeShortcuts,
        homeWidgets: Array.isArray(existingSettings.homeWidgets)
          ? existingSettings.homeWidgets
          : DEFAULT_SETTINGS.homeWidgets,
      };
      await db.settings.put(merged);
    }

    const allCats = await db.categories.toArray();
    if (allCats.length === 0 || !allCats.some((c) => Boolean(c.parentId))) {
      await db.categories.bulkPut(getDefaultCategories(nowIso));
    } else {
      const migratedCats = allCats
        .filter((c) => /[^\x00-\x7F]/.test(c.emoji || ''))
        .map((c) => ({ ...c, emoji: resolveIconKey(c.emoji) }));
      if (migratedCats.length > 0) {
        await db.categories.bulkPut(migratedCats);
      }
    }

    const allGoals = await db.goals.toArray();
    const migratedGoals = allGoals
      .filter((g) => /[^\x00-\x7F]/.test(g.emoji || ''))
      .map((g) => ({ ...g, emoji: resolveIconKey(g.emoji) }));
    if (migratedGoals.length > 0) {
      await db.goals.bulkPut(migratedGoals);
    }

    const accCount = await db.accounts.count();
    if (accCount === 0) {
      await db.accounts.bulkPut([
        {
          id: 'acc-efectivo-usd',
          name: 'Efectivo (USD)',
          institution: 'Efectivo',
          group: 'cash',
          currency: 'USD',
          initialBalance: 0,
          color: '#10B981',
          icon: 'Banknote',
          favorite: false,
          createdAt: nowIso,
        },
        {
          id: 'acc-efectivo-ves',
          name: 'Efectivo (Bs)',
          institution: 'Efectivo',
          group: 'cash',
          currency: 'VES',
          initialBalance: 0,
          color: '#F59E0B',
          icon: 'Banknote',
          favorite: false,
          createdAt: nowIso,
        },
      ]);
    }

    const cachedRates = await db.ratesCache.get('latest');
    if (!cachedRates) {
      await db.ratesCache.put({
        id: 'latest',
        ...DEFAULT_FALLBACK_RATES,
      });
    }

    const historyCount = await db.ratesHistory.count();
    if (historyCount === 0) {
      const seed = cachedRates ?? DEFAULT_FALLBACK_RATES;
      await db.ratesHistory.put({
        date: getTodayIsoDate(),
        bcvUsd: seed.bcvUsd,
        bcvEur: seed.bcvEur,
        usdtBinance: seed.usdtBinance,
        paralelo: seed.paralelo,
        updatedAt: seed.updatedAt || nowIso,
      });
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

export function computeAccountBalances(
  accounts: Account[],
  transactions: Transaction[]
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    balances[acc.id] = acc.initialBalance || 0;
  }

  for (const tx of transactions) {
    if (tx.type === 'income') {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] += tx.amount;
      }
    } else if (tx.type === 'expense') {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= tx.amount;
      }
    } else if (tx.type === 'transfer') {
      if (balances[tx.accountId] !== undefined) {
        balances[tx.accountId] -= tx.amount;
      }
      if (tx.toAccountId && balances[tx.toAccountId] !== undefined) {
        balances[tx.toAccountId] += tx.toAmount ?? tx.amount;
      }
    }
  }

  return balances;
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function getTodayIsoDate(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export interface BackupPayload {
  app: 'finanzas-ve' | 'finance-app';
  version: number;
  exportedAt: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets?: Budget[];
  budgetPlans?: BudgetPlan[];
  templates?: TransactionTemplate[];
  goals?: Goal[];
  debts?: Debt[];
  recurring?: RecurringItem[];
  scheduledTransactions?: ScheduledTransaction[];
  shoppingItems?: ShoppingItem[];
  creditCards?: CreditCard[];
  cryptoHoldings?: ExtraBalanceHolding[];
  settings?: AppSettings;
}

export async function exportBackupJson(): Promise<string> {
  const [
    accounts,
    categories,
    transactions,
    budgets,
    budgetPlans,
    templates,
    goals,
    debts,
    recurring,
    scheduledTransactions,
    shoppingItems,
    creditCards,
    cryptoHoldings,
    settings,
  ] = await Promise.all([
    db.accounts.toArray(),
    db.categories.toArray(),
    db.transactions.toArray(),
    db.budgets.toArray(),
    db.budgetPlans.toArray(),
    db.templates.toArray(),
    db.goals.toArray(),
    db.debts.toArray(),
    db.recurring.toArray(),
    db.scheduledTransactions.toArray(),
    db.shoppingItems.toArray(),
    db.creditCards.toArray(),
    db.cryptoHoldings.toArray(),
    db.settings.get('main'),
  ]);

  const payload: BackupPayload = {
    app: 'finanzas-ve',
    version: 5,
    exportedAt: new Date().toISOString(),
    accounts,
    categories,
    transactions,
    budgets,
    budgetPlans,
    templates,
    goals,
    debts,
    recurring,
    scheduledTransactions,
    shoppingItems,
    creditCards,
    cryptoHoldings,
    settings: settings ? { ...settings, geminiApiKey: '' } : undefined,
  };

  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(jsonText: string): Promise<{
  accounts: number;
  categories: number;
  transactions: number;
}> {
  const parsed = JSON.parse(jsonText) as Partial<BackupPayload>;
  if (
    !parsed ||
    (parsed.app !== 'finanzas-ve' && parsed.app !== 'finance-app') ||
    !Array.isArray(parsed.accounts) ||
    !Array.isArray(parsed.categories) ||
    !Array.isArray(parsed.transactions)
  ) {
    throw new Error('El archivo no tiene un formato de respaldo válido.');
  }

  const currentSettings = await db.settings.get('main');

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.categories,
      db.transactions,
      db.budgets,
      db.budgetPlans,
      db.templates,
      db.goals,
      db.debts,
      db.recurring,
      db.scheduledTransactions,
      db.shoppingItems,
      db.creditCards,
      db.cryptoHoldings,
      db.settings,
    ],
    async () => {
      await db.accounts.clear();
      await db.categories.clear();
      await db.transactions.clear();
      await db.budgets.clear();
      await db.budgetPlans.clear();
      await db.templates.clear();
      await db.goals.clear();
      await db.debts.clear();
      await db.recurring.clear();
      await db.scheduledTransactions.clear();
      await db.shoppingItems.clear();
      await db.creditCards.clear();
      await db.cryptoHoldings.clear();

      if (parsed.accounts!.length > 0) await db.accounts.bulkPut(parsed.accounts!);
      if (parsed.categories!.length > 0) await db.categories.bulkPut(parsed.categories!);
      if (parsed.transactions!.length > 0) await db.transactions.bulkPut(parsed.transactions!);
      if (Array.isArray(parsed.budgets) && parsed.budgets.length > 0)
        await db.budgets.bulkPut(parsed.budgets);
      if (Array.isArray(parsed.budgetPlans) && parsed.budgetPlans.length > 0)
        await db.budgetPlans.bulkPut(parsed.budgetPlans);
      if (Array.isArray(parsed.templates) && parsed.templates.length > 0)
        await db.templates.bulkPut(parsed.templates);
      if (Array.isArray(parsed.goals) && parsed.goals.length > 0)
        await db.goals.bulkPut(parsed.goals);
      if (Array.isArray(parsed.debts) && parsed.debts.length > 0)
        await db.debts.bulkPut(parsed.debts);
      if (Array.isArray(parsed.recurring) && parsed.recurring.length > 0)
        await db.recurring.bulkPut(parsed.recurring);
      if (Array.isArray(parsed.scheduledTransactions) && parsed.scheduledTransactions.length > 0)
        await db.scheduledTransactions.bulkPut(parsed.scheduledTransactions);
      if (Array.isArray(parsed.shoppingItems) && parsed.shoppingItems.length > 0)
        await db.shoppingItems.bulkPut(parsed.shoppingItems);
      if (Array.isArray(parsed.creditCards) && parsed.creditCards.length > 0)
        await db.creditCards.bulkPut(parsed.creditCards);
      if (Array.isArray(parsed.cryptoHoldings) && parsed.cryptoHoldings.length > 0)
        await db.cryptoHoldings.bulkPut(parsed.cryptoHoldings);

      if (parsed.settings) {
        await db.settings.put({
          ...DEFAULT_SETTINGS,
          ...parsed.settings,
          id: 'main',
          geminiApiKey: currentSettings?.geminiApiKey || parsed.settings.geminiApiKey || '',
        });
      }
    }
  );

  return {
    accounts: parsed.accounts.length,
    categories: parsed.categories.length,
    transactions: parsed.transactions.length,
  };
}

export function exportTransactionsCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[]
): string {
  const accountMap = new Map(accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(categories.map((c) => [c.id, c]));

  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;

  const headers = [
    'Fecha',
    'Tipo',
    'Monto',
    'Moneda',
    'Cuenta',
    'Cuenta Destino',
    'Monto Destino',
    'Moneda Destino',
    'Categoría',
    'Nota',
    'Origen',
  ];

  const typeLabel: Record<string, string> = {
    expense: 'Gasto',
    income: 'Ingreso',
    transfer: 'Transferencia',
  };

  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .map((tx) => {
      const acc = accountMap.get(tx.accountId);
      const toAcc = tx.toAccountId ? accountMap.get(tx.toAccountId) : undefined;
      const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      return [
        escapeCsv(tx.date),
        escapeCsv(typeLabel[tx.type] || tx.type),
        String(tx.amount),
        escapeCsv(tx.currency),
        escapeCsv(acc?.name || tx.accountId),
        escapeCsv(toAcc?.name || ''),
        tx.toAmount !== undefined ? String(tx.toAmount) : '',
        escapeCsv(tx.toCurrency || ''),
        escapeCsv(cat ? cat.name : ''),
        escapeCsv(tx.note || ''),
        escapeCsv(tx.source || 'manual'),
      ].join(',');
    });

  return '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
}

export async function loadDemoData(): Promise<void> {
  const now = new Date();
  const nowIso = now.toISOString();
  const monthKey = getCurrentMonthKey();
  const dayOffset = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  };

  const demoAccounts: Account[] = [
    {
      id: 'acc-banesco-ves',
      name: 'Banesco',
      institution: 'Banesco',
      group: 'national',
      currency: 'VES',
      initialBalance: 18500,
      color: '#007A33',
      icon: 'Landmark',
      favorite: true,
      createdAt: nowIso,
    },
    {
      id: 'acc-mercantil-ves',
      name: 'Mercantil Pago Móvil',
      institution: 'Mercantil',
      group: 'national',
      currency: 'VES',
      initialBalance: 9400,
      color: '#004B87',
      icon: 'Smartphone',
      favorite: false,
      createdAt: nowIso,
    },
    {
      id: 'acc-zelle-usd',
      name: 'Zelle Personal',
      institution: 'Zelle',
      group: 'international',
      currency: 'USD',
      initialBalance: 320,
      color: '#6D1ED4',
      icon: 'Globe',
      favorite: true,
      createdAt: nowIso,
    },
    {
      id: 'acc-zinli-usd',
      name: 'Zinli',
      institution: 'Zinli',
      group: 'international',
      currency: 'USD',
      initialBalance: 65,
      color: '#059669',
      icon: 'CreditCard',
      favorite: false,
      createdAt: nowIso,
    },
    {
      id: 'acc-binance-usdt',
      name: 'Binance P2P',
      institution: 'Binance',
      group: 'crypto',
      currency: 'USDT',
      initialBalance: 240,
      color: '#F59E0B',
      icon: 'Coins',
      favorite: true,
      createdAt: nowIso,
    },
    {
      id: 'acc-efectivo-usd',
      name: 'Efectivo (USD)',
      institution: 'Efectivo',
      group: 'cash',
      currency: 'USD',
      initialBalance: 145,
      color: '#10B981',
      icon: 'Banknote',
      favorite: false,
      createdAt: nowIso,
    },
    {
      id: 'acc-efectivo-ves',
      name: 'Efectivo (Bs)',
      institution: 'Efectivo',
      group: 'cash',
      currency: 'VES',
      initialBalance: 2500,
      color: '#F59E0B',
      icon: 'Banknote',
      favorite: false,
      createdAt: nowIso,
    },
  ];

  const demoTransactions: Transaction[] = [
    {
      id: 'tx-demo-1',
      type: 'income',
      amount: 450,
      currency: 'USD',
      accountId: 'acc-zelle-usd',
      categoryId: 'cat-inc-ventas',
      note: 'Proyecto freelance de diseño',
      date: dayOffset(6),
      source: 'manual',
      createdAt: nowIso,
    },
    {
      id: 'tx-demo-2',
      type: 'income',
      amount: 180,
      currency: 'USDT',
      accountId: 'acc-binance-usdt',
      categoryId: 'cat-inc-salario',
      note: 'Pago quincenal en USDT',
      date: dayOffset(4),
      source: 'manual',
      createdAt: nowIso,
    },
    {
      id: 'tx-demo-3',
      type: 'transfer',
      amount: 50,
      currency: 'USDT',
      accountId: 'acc-binance-usdt',
      toAccountId: 'acc-banesco-ves',
      toAmount: 53795,
      toCurrency: 'VES',
      exchangeRateUsed: 1075.9,
      note: 'Cambio P2P Binance a Banesco',
      date: dayOffset(3),
      source: 'manual',
      createdAt: nowIso,
    },
    {
      id: 'tx-demo-4',
      type: 'expense',
      amount: 18400,
      currency: 'VES',
      accountId: 'acc-banesco-ves',
      categoryId: 'cat-exp-mercado',
      note: 'Compra semanal en supermercado',
      date: dayOffset(2),
      source: 'voice-local',
      createdAt: nowIso,
    },
    {
      id: 'tx-demo-5',
      type: 'expense',
      amount: 4200,
      currency: 'VES',
      accountId: 'acc-mercantil-ves',
      categoryId: 'cat-exp-cafe',
      note: 'Café y almuerzo ejecutivo',
      date: dayOffset(1),
      source: 'voice-ai',
      createdAt: nowIso,
    },
    {
      id: 'tx-demo-6',
      type: 'expense',
      amount: 25,
      currency: 'USD',
      accountId: 'acc-zinli-usd',
      categoryId: 'cat-exp-servicios',
      note: 'Fibra óptica e internet mensual',
      date: dayOffset(1),
      source: 'manual',
      createdAt: nowIso,
    },
    {
      id: 'tx-demo-7',
      type: 'expense',
      amount: 15,
      currency: 'USD',
      accountId: 'acc-efectivo-usd',
      categoryId: 'cat-exp-transporte',
      note: 'Gasolina y estacionamiento',
      date: dayOffset(0),
      source: 'voice-local',
      createdAt: nowIso,
    },
  ];

  const demoBudgets: Budget[] = [
    {
      id: 'bud-demo-1',
      monthKey,
      categoryId: 'cat-exp-mercado',
      amount: 160,
      currency: 'USD',
      createdAt: nowIso,
    },
    {
      id: 'bud-demo-2',
      monthKey,
      categoryId: 'cat-exp-cafe',
      amount: 60,
      currency: 'USD',
      createdAt: nowIso,
    },
    {
      id: 'bud-demo-3',
      monthKey,
      categoryId: 'cat-exp-servicios',
      amount: 50,
      currency: 'USD',
      createdAt: nowIso,
    },
  ];

  const demoGoals: Goal[] = [
    {
      id: 'goal-demo-1',
      name: 'Fondo de Emergencia',
      emoji: 'ShieldCheck',
      targetAmount: 1000,
      currentAmount: 420,
      currency: 'USD',
      createdAt: nowIso,
    },
    {
      id: 'goal-demo-2',
      name: 'Teléfono nuevo',
      emoji: 'Smartphone',
      targetAmount: 450,
      currentAmount: 180,
      currency: 'USDT',
      createdAt: nowIso,
    },
  ];

  const demoDebts: Debt[] = [
    {
      id: 'debt-demo-1',
      kind: 'receivable',
      person: 'Carlos Méndez',
      amount: 45,
      currency: 'USD',
      note: 'Almuerzo y entradas',
      paid: false,
      createdAt: nowIso,
    },
    {
      id: 'debt-demo-2',
      kind: 'payable',
      person: 'Condominio',
      amount: 3200,
      currency: 'VES',
      note: 'Cuota del mes',
      paid: false,
      createdAt: nowIso,
    },
  ];

  const demoRecurring: RecurringItem[] = [
    {
      id: 'rec-demo-1',
      type: 'expense',
      title: 'Fibra Óptica',
      amount: 25,
      currency: 'USD',
      accountId: 'acc-zinli-usd',
      categoryId: 'cat-exp-servicios',
      dayOfMonth: 15,
      active: true,
      createdAt: nowIso,
    },
  ];

  const demoShopping: ShoppingItem[] = [
    {
      id: 'shop-demo-1',
      name: 'Harina PAN (2 kg)',
      quantity: '2',
      estimatedPrice: 2.5,
      currency: 'USD',
      checked: false,
      createdAt: nowIso,
    },
    {
      id: 'shop-demo-2',
      name: 'Café molido 500g',
      quantity: '1',
      estimatedPrice: 6.0,
      currency: 'USD',
      checked: true,
      createdAt: nowIso,
    },
  ];

  const demoCards: CreditCard[] = [
    {
      id: 'card-demo-1',
      name: 'Zinli Virtual',
      bank: 'Zinli Visa',
      currency: 'USD',
      limitAmount: 500,
      usedAmount: 65,
      cutoffDay: 25,
      dueDay: 5,
      color: '#059669',
      createdAt: nowIso,
    },
  ];

  await db.transaction(
    'rw',
    [
      db.accounts,
      db.categories,
      db.transactions,
      db.budgets,
      db.goals,
      db.debts,
      db.recurring,
      db.shoppingItems,
      db.creditCards,
    ],
    async () => {
      const catCount = await db.categories.count();
      if (catCount === 0) {
        await db.categories.bulkPut(getDefaultCategories(nowIso));
      }
      await db.accounts.clear();
      await db.transactions.clear();
      await db.budgets.clear();
      await db.goals.clear();
      await db.debts.clear();
      await db.recurring.clear();
      await db.shoppingItems.clear();
      await db.creditCards.clear();

      await db.accounts.bulkPut(demoAccounts);
      await db.transactions.bulkPut(demoTransactions);
      await db.budgets.bulkPut(demoBudgets);
      await db.goals.bulkPut(demoGoals);
      await db.debts.bulkPut(demoDebts);
      await db.recurring.bulkPut(demoRecurring);
      await db.shoppingItems.bulkPut(demoShopping);
      await db.creditCards.bulkPut(demoCards);
    }
  );
}

export async function resetAllData(): Promise<void> {
  initPromise = null;
  await db.transaction(
    'rw',
    [
      db.accounts,
      db.categories,
      db.transactions,
      db.settings,
      db.budgets,
      db.budgetPlans,
      db.templates,
      db.goals,
      db.debts,
      db.recurring,
      db.scheduledTransactions,
      db.shoppingItems,
      db.creditCards,
      db.cryptoHoldings,
    ],
    async () => {
      await db.accounts.clear();
      await db.categories.clear();
      await db.transactions.clear();
      await db.settings.clear();
      await db.budgets.clear();
      await db.budgetPlans.clear();
      await db.templates.clear();
      await db.goals.clear();
      await db.debts.clear();
      await db.recurring.clear();
      await db.scheduledTransactions.clear();
      await db.shoppingItems.clear();
      await db.creditCards.clear();
      await db.cryptoHoldings.clear();
    }
  );
  await ensureInitialized();
}

export function addOneMonthIso(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return getTodayIsoDate();
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const maxDay = new Date(nextYear, nextMonth, 0).getDate();
  const clampedDay = Math.min(d, maxDay);
  return `${nextYear}-${String(nextMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

let runningScheduled = false;

export function getCurrentTimeHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function isFutureDateTime(isoDate: string, hhmm?: string): boolean {
  const today = getTodayIsoDate();
  if (!isoDate) return false;
  if (isoDate > today) return true;
  if (isoDate < today) return false;
  if (!hhmm) return false;
  return hhmm > getCurrentTimeHHMM();
}

export function buildIsoTimestamp(isoDate: string, hhmm?: string): string {
  const [y, m, d] = isoDate.split('-').map((n) => Number.parseInt(n, 10));
  const [hh, mm] = (hhmm || getCurrentTimeHHMM()).split(':').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return new Date().toISOString();
  const dt = new Date(
    y,
    m - 1,
    d,
    Number.isFinite(hh) ? hh : 12,
    Number.isFinite(mm) ? mm : 0,
    0,
    0
  );
  return dt.toISOString();
}

export async function processDueScheduledTransactions(): Promise<ScheduledTransaction[]> {
  if (runningScheduled) return [];
  runningScheduled = true;
  const executed: ScheduledTransaction[] = [];
  try {
    const pending = await db.scheduledTransactions
      .where('status')
      .equals('pending')
      .toArray();

    for (const item of pending) {
      if (!item.scheduledDate || isFutureDateTime(item.scheduledDate, item.scheduledTime)) {
        continue;
      }
      let nextDate = item.scheduledDate;
      let iterations = 0;

      while (!isFutureDateTime(nextDate, item.scheduledTime) && iterations < 12) {
        const txId = generateId('tx');
        const nowIso = new Date().toISOString();
        const txCreatedAt = buildIsoTimestamp(nextDate, item.scheduledTime);
        await db.transactions.put({
          id: txId,
          type: item.type,
          amount: item.amount,
          currency: item.currency,
          accountId: item.accountId,
          categoryId: item.categoryId,
          note: item.title,
          date: nextDate,
          source: 'manual',
          createdAt: txCreatedAt,
        });
        executed.push({ ...item, scheduledDate: nextDate, executedTransactionId: txId });
        iterations++;

        if (item.repeatMonthly) {
          nextDate = addOneMonthIso(nextDate);
          await db.scheduledTransactions.update(item.id, {
            scheduledDate: nextDate,
            executedAt: nowIso,
            executedTransactionId: txId,
            status: 'pending',
          });
        } else {
          await db.scheduledTransactions.update(item.id, {
            status: 'executed',
            executedAt: nowIso,
            executedTransactionId: txId,
          });
          break;
        }
      }
    }
  } finally {
    runningScheduled = false;
  }
  return executed;
}

export async function executeScheduledTransactionNow(item: ScheduledTransaction): Promise<void> {
  const txId = generateId('tx');
  const nowIso = new Date().toISOString();
  const todayIso = getTodayIsoDate();
  await db.transactions.put({
    id: txId,
    type: item.type,
    amount: item.amount,
    currency: item.currency,
    accountId: item.accountId,
    categoryId: item.categoryId,
    note: item.title,
    date: todayIso,
    source: 'manual',
    createdAt: nowIso,
  });

  if (item.repeatMonthly) {
    const nextDate = addOneMonthIso(item.scheduledDate > todayIso ? item.scheduledDate : todayIso);
    await db.scheduledTransactions.update(item.id, {
      scheduledDate: nextDate,
      executedAt: nowIso,
      executedTransactionId: txId,
      status: 'pending',
    });
  } else {
    await db.scheduledTransactions.update(item.id, {
      status: 'executed',
      executedAt: nowIso,
      executedTransactionId: txId,
    });
  }
}
