'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  computeAccountBalances,
  db,
  DEFAULT_SETTINGS,
  ensureInitialized,
  getTodayIsoDate,
  processDueScheduledTransactions,
} from '@/lib/db';
import { closeActiveDialog, showToast } from '@/components/DialogHost';
import { DEFAULT_FALLBACK_RATES, fetchLiveRatesClient } from '@/lib/rates';
import {
  checkForAppUpdate,
  getInstalledAppVersion,
  type UpdateCheckResult,
} from '@/lib/app-updater';
import {
  checkIsCloudAdmin,
  fetchActiveAdminNotifications,
  fetchActiveAnnouncements,
  getCurrentCloudUser,
  onCloudAuthStateChange,
  syncUserProfileHeartbeat,
  type AdminAnnouncementRecord,
  type CloudUser,
} from '@/lib/cloud-service';
import {
  configureNativeRatesSync,
  getNativeCachedRates,
  notifyAdminMessageNative,
} from '@/lib/rates-sync-native';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const CRYPTO_REFRESH_MS = 10 * 60 * 1000;
const ANNOUNCEMENTS_POLL_MS = 60 * 1000;
const MAX_ADMIN_NOTIF_AGE_MS = 7 * 24 * 60 * 60 * 1000;
import type {
  Account,
  AppSettings,
  Budget,
  BudgetPlan,
  Category,
  CreditCard,
  Currency,
  Debt,
  ExchangeRates,
  ExtraBalanceHolding,
  Goal,
  RateHistoryRecord,
  RecurringItem,
  ScheduledTransaction,
  ShoppingItem,
  Transaction,
  TransactionTemplate,
  TransactionType,
} from '@/types/finance';

export interface QuickEntryPrefill {
  tab?: 'voice' | 'manual';
  type?: TransactionType;
  amount?: number;
  currency?: Currency;
  accountId?: string;
  note?: string;
  editingTransaction?: Transaction | null;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppContextValue {
  ready: boolean;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  budgetPlans: BudgetPlan[];
  templates: TransactionTemplate[];
  goals: Goal[];
  debts: Debt[];
  recurring: RecurringItem[];
  scheduledTransactions: ScheduledTransaction[];
  shoppingItems: ShoppingItem[];
  creditCards: CreditCard[];
  cryptoHoldings: ExtraBalanceHolding[];
  balances: Record<string, number>;
  rates: ExchangeRates;
  ratesHistory: RateHistoryRecord[];
  settings: AppSettings;
  ratesLoading: boolean;
  refreshRates: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setCustomRate: (customUsd: number | null) => Promise<void>;
  quickEntryOpen: boolean;
  quickEntryPrefill: QuickEntryPrefill;
  openQuickEntry: (prefill?: QuickEntryPrefill) => void;
  closeQuickEntry: () => void;
  accountModalOpen: boolean;
  editingAccount: Account | null;
  openAccountModal: (account?: Account | null) => void;
  closeAccountModal: () => void;
  bankScanOpen: boolean;
  openBankScan: () => void;
  closeBankScan: () => void;
  canInstallPwa: boolean;
  installPwa: () => Promise<boolean>;
  updateInfo: UpdateCheckResult | null;
  updateChecking: boolean;
  checkForUpdates: (silent?: boolean) => Promise<UpdateCheckResult | null>;
  cloudUser: CloudUser | null;
  isCloudAdmin: boolean;
  activeAnnouncements: AdminAnnouncementRecord[];
  refreshAnnouncements: () => Promise<void>;
  refreshCloudSession: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp debe usarse dentro de AppProvider');
  }
  return ctx;
}

declare global {
  interface Window {
    __financeHandleBack?: () => boolean;
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [ratesLoading, setRatesLoading] = useState(false);
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [quickEntryPrefill, setQuickEntryPrefill] = useState<QuickEntryPrefill>({
    tab: 'manual',
  });
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [bankScanOpen, setBankScanOpen] = useState(false);
  const autoScanPromptedRef = useRef(false);
  const ratesFetchingRef = useRef(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const updateCheckingRef = useRef(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [activeAnnouncements, setActiveAnnouncements] = useState<AdminAnnouncementRecord[]>([]);

  useEffect(() => {
    let active = true;
    ensureInitialized().then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const rawAccounts = useLiveQuery(() => db.accounts.orderBy('createdAt').toArray(), []);
  const rawCategories = useLiveQuery(() => db.categories.toArray(), []);
  const rawTransactions = useLiveQuery(
    () => db.transactions.orderBy('date').reverse().toArray(),
    []
  );
  const rawBudgets = useLiveQuery(() => db.budgets.toArray(), []);
  const rawBudgetPlans = useLiveQuery(() => db.budgetPlans.toArray(), []);
  const rawTemplates = useLiveQuery(() => db.templates.orderBy('createdAt').reverse().toArray(), []);
  const rawGoals = useLiveQuery(() => db.goals.orderBy('createdAt').toArray(), []);
  const rawDebts = useLiveQuery(() => db.debts.orderBy('createdAt').reverse().toArray(), []);
  const rawRecurring = useLiveQuery(() => db.recurring.orderBy('dayOfMonth').toArray(), []);
  const rawScheduled = useLiveQuery(
    () => db.scheduledTransactions.orderBy('scheduledDate').toArray(),
    []
  );
  const rawShopping = useLiveQuery(() => db.shoppingItems.orderBy('createdAt').toArray(), []);
  const rawCards = useLiveQuery(() => db.creditCards.orderBy('createdAt').toArray(), []);
  const rawCryptoHoldings = useLiveQuery(
    () => db.cryptoHoldings.orderBy('createdAt').reverse().toArray(),
    []
  );
  const rawSettings = useLiveQuery(() => db.settings.get('main'), []);
  const rawRates = useLiveQuery(() => db.ratesCache.get('latest'), []);
  const rawRatesHistory = useLiveQuery(() => db.ratesHistory.orderBy('date').reverse().toArray(), []);

  const accounts = useMemo(
    () => (rawAccounts ?? []).filter((a) => !a.archived),
    [rawAccounts]
  );
  const categories = useMemo(() => rawCategories ?? [], [rawCategories]);
  const transactions = useMemo(() => rawTransactions ?? [], [rawTransactions]);
  const budgets = useMemo(() => rawBudgets ?? [], [rawBudgets]);
  const budgetPlans = useMemo(() => rawBudgetPlans ?? [], [rawBudgetPlans]);
  const templates = useMemo(() => rawTemplates ?? [], [rawTemplates]);
  const goals = useMemo(() => rawGoals ?? [], [rawGoals]);
  const debts = useMemo(() => rawDebts ?? [], [rawDebts]);
  const recurring = useMemo(() => rawRecurring ?? [], [rawRecurring]);
  const scheduledTransactions = useMemo(() => rawScheduled ?? [], [rawScheduled]);
  const shoppingItems = useMemo(() => rawShopping ?? [], [rawShopping]);
  const creditCards = useMemo(() => rawCards ?? [], [rawCards]);
  const cryptoHoldings = useMemo(() => rawCryptoHoldings ?? [], [rawCryptoHoldings]);
  const settings = useMemo(() => rawSettings ?? DEFAULT_SETTINGS, [rawSettings]);
  const rates = useMemo(() => rawRates ?? DEFAULT_FALLBACK_RATES, [rawRates]);
  const ratesHistory = useMemo(() => rawRatesHistory ?? [], [rawRatesHistory]);

  const balances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.classList.remove('dark');
  }, [settings.theme]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.palette = settings.colorPalette || 'graphite';
  }, [settings.colorPalette]);

  const mergeNativeRatesIntoDb = useCallback(async () => {
    try {
      const snap = await getNativeCachedRates();
      if (!snap || !snap.hasData || !snap.updatedAt) return false;
      const existing = await db.ratesCache.get('latest');
      const existingMs = existing?.updatedAt ? Date.parse(existing.updatedAt) : 0;
      const snapMs = Date.parse(snap.updatedAt);
      if (Number.isFinite(snapMs) && snapMs > existingMs) {
        await db.ratesCache.put({
          id: 'latest',
          bcvUsd: snap.bcvUsd || existing?.bcvUsd || DEFAULT_FALLBACK_RATES.bcvUsd,
          bcvEur: snap.bcvEur || existing?.bcvEur || DEFAULT_FALLBACK_RATES.bcvEur,
          usdtBinance:
            snap.usdtBinance || existing?.usdtBinance || DEFAULT_FALLBACK_RATES.usdtBinance,
          usdtBybit:
            snap.usdtBybit || existing?.usdtBybit || DEFAULT_FALLBACK_RATES.usdtBybit,
          paralelo: snap.paralelo || existing?.paralelo || DEFAULT_FALLBACK_RATES.paralelo,
          brechaPct: snap.brechaPct || existing?.brechaPct || DEFAULT_FALLBACK_RATES.brechaPct,
          customUsd: existing?.customUsd ?? null,
          updatedAt: snap.updatedAt,
          isFallback: false,
        });
        await db.ratesHistory.put({
          date: snap.updatedAt.slice(0, 10) || getTodayIsoDate(),
          bcvUsd: snap.bcvUsd || existing?.bcvUsd || DEFAULT_FALLBACK_RATES.bcvUsd,
          bcvEur: snap.bcvEur || existing?.bcvEur || DEFAULT_FALLBACK_RATES.bcvEur,
          usdtBinance:
            snap.usdtBinance || existing?.usdtBinance || DEFAULT_FALLBACK_RATES.usdtBinance,
          paralelo: snap.paralelo || existing?.paralelo || DEFAULT_FALLBACK_RATES.paralelo,
          updatedAt: snap.updatedAt,
        });
        return true;
      }
    } catch {
      // Ignore native cache merge failures
    }
    return false;
  }, []);

  const refreshRates = useCallback(async () => {
    if (ratesFetchingRef.current) return;
    ratesFetchingRef.current = true;
    setRatesLoading(true);
    try {
      const live = await fetchLiveRatesClient();
      const existing = await db.ratesCache.get('latest');
      // Always preserve the last known live data if offline/fallback
      const mergedCrypto = {
        ...DEFAULT_FALLBACK_RATES.cryptoPrices,
        ...existing?.cryptoPrices,
        ...(live.cryptoPrices ?? {}),
      };
      const mergedCryptoUpdatedAt = live.cryptoUpdatedAt || existing?.cryptoUpdatedAt;

      if (!live.isFallback) {
        const prevBcvUsd =
          existing?.bcvUsd && Math.abs(live.bcvUsd - existing.bcvUsd) > 0.0001
            ? existing.bcvUsd
            : existing?.prevBcvUsd;
        const prevBcvEur =
          existing?.bcvEur && Math.abs(live.bcvEur - existing.bcvEur) > 0.0001
            ? existing.bcvEur
            : existing?.prevBcvEur;
        const prevUsdtBinance =
          existing?.usdtBinance && Math.abs(live.usdtBinance - existing.usdtBinance) > 0.0001
            ? existing.usdtBinance
            : existing?.prevUsdtBinance;

        await db.ratesCache.put({
          id: 'latest',
          ...live,
          customUsd: existing?.customUsd ?? null,
          prevBcvUsd,
          prevBcvEur,
          prevUsdtBinance,
          cryptoPrices: mergedCrypto,
          cryptoUpdatedAt: mergedCryptoUpdatedAt,
        });
        await db.ratesHistory.put({
          date: getTodayIsoDate(),
          bcvUsd: live.bcvUsd,
          bcvEur: live.bcvEur,
          usdtBinance: live.usdtBinance,
          paralelo: live.paralelo,
          updatedAt: live.updatedAt,
        });
      } else if (live.cryptoPrices && existing) {
        await db.ratesCache.put({
          ...existing,
          cryptoPrices: mergedCrypto,
          cryptoUpdatedAt: mergedCryptoUpdatedAt,
        });
      } else if (!existing) {
        await db.ratesCache.put({
          id: 'latest',
          ...live,
          customUsd: null,
          cryptoPrices: mergedCrypto,
          cryptoUpdatedAt: mergedCryptoUpdatedAt,
        });
      }
    } catch {
      // Offline: keep last saved rates intact
    } finally {
      ratesFetchingRef.current = false;
      setRatesLoading(false);
    }
  }, []);

  const runDueScheduled = useCallback(async () => {
    try {
      const executed = await processDueScheduledTransactions();
      if (executed.length === 1) {
        showToast(`Descontado automáticamente: ${executed[0].title}`, 'info', 3500);
      } else if (executed.length > 1) {
        showToast(`Se descontaron ${executed.length} gastos programados`, 'info', 3500);
      }
    } catch {
      // Keep running silently if IndexedDB is temporarily busy
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    configureNativeRatesSync(settings.notificationsEnabled ?? true);
  }, [ready, settings.notificationsEnabled]);

  useEffect(() => {
    if (ready) {
      (async () => {
        await mergeNativeRatesIntoDb();
        const cached = await db.ratesCache.get('latest');
        const lastMs = cached?.updatedAt ? Date.parse(cached.updatedAt) : 0;
        const lastCryptoMs = cached?.cryptoUpdatedAt ? Date.parse(cached.cryptoUpdatedAt) : 0;
        const stale =
          !cached ||
          cached.isFallback ||
          !Number.isFinite(lastMs) ||
          Date.now() - lastMs >= SIX_HOURS_MS ||
          !cached.cryptoPrices ||
          !Number.isFinite(lastCryptoMs) ||
          Date.now() - lastCryptoMs >= CRYPTO_REFRESH_MS;
        if (stale) {
          refreshRates();
        }
      })();
      runDueScheduled();
      const scheduledTimer = window.setInterval(() => {
        runDueScheduled();
      }, 15_000);
      const ratesTimer = window.setInterval(() => {
        if (document.visibilityState === 'visible') {
          refreshRates();
        }
      }, CRYPTO_REFRESH_MS);
      return () => {
        window.clearInterval(scheduledTimer);
        window.clearInterval(ratesTimer);
      };
    }
  }, [ready, mergeNativeRatesIntoDb, refreshRates, runDueScheduled]);

  useEffect(() => {
    if (!ready || typeof document === 'undefined') return;
    const maybeRefreshRates = async () => {
      await mergeNativeRatesIntoDb();
      const cached = await db.ratesCache.get('latest');
      const lastMs = cached?.updatedAt ? Date.parse(cached.updatedAt) : 0;
      const lastCryptoMs = cached?.cryptoUpdatedAt ? Date.parse(cached.cryptoUpdatedAt) : 0;
      const stale =
        !cached ||
        cached.isFallback ||
        !Number.isFinite(lastMs) ||
        Date.now() - lastMs >= SIX_HOURS_MS ||
        !cached.cryptoPrices ||
        !Number.isFinite(lastCryptoMs) ||
        Date.now() - lastCryptoMs >= CRYPTO_REFRESH_MS;
      if (stale) {
        refreshRates();
      }
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      runDueScheduled();
      maybeRefreshRates();
    };
    const onFocus = () => {
      runDueScheduled();
      maybeRefreshRates();
    };
    const onOnline = () => {
      maybeRefreshRates();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [ready, mergeNativeRatesIntoDb, refreshRates, runDueScheduled]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const current = (await db.settings.get('main')) ?? DEFAULT_SETTINGS;
    await db.settings.put({ ...current, ...patch, id: 'main' });
  }, []);

  const setCustomRate = useCallback(async (customUsd: number | null) => {
    const current = (await db.ratesCache.get('latest')) ?? {
      id: 'latest' as const,
      ...DEFAULT_FALLBACK_RATES,
    };
    await db.ratesCache.put({ ...current, customUsd });
  }, []);

  const openQuickEntry = useCallback((prefill?: QuickEntryPrefill) => {
    setQuickEntryPrefill(prefill ?? { tab: 'manual' });
    setQuickEntryOpen(true);
  }, []);

  const closeQuickEntry = useCallback(() => {
    setQuickEntryOpen(false);
    setQuickEntryPrefill({ tab: 'manual' });
  }, []);

  const openAccountModal = useCallback((account?: Account | null) => {
    setEditingAccount(account ?? null);
    setAccountModalOpen(true);
  }, []);

  const closeAccountModal = useCallback(() => {
    setAccountModalOpen(false);
    setEditingAccount(null);
  }, []);

  useEffect(() => {
    if (!ready || autoScanPromptedRef.current) return;
    if (rawSettings === undefined) return; // Wait for settings row from Dexie
    autoScanPromptedRef.current = true;
    if (!settings.bankScanPrompted) {
      setBankScanOpen(true);
    }
  }, [ready, rawSettings, settings.bankScanPrompted]);

  const openBankScan = useCallback(() => {
    setBankScanOpen(true);
  }, []);

  const closeBankScan = useCallback(() => {
    setBankScanOpen(false);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.__financeHandleBack = () => {
      if (closeActiveDialog()) return true;
      if (quickEntryOpen) {
        closeQuickEntry();
        return true;
      }
      if (accountModalOpen) {
        closeAccountModal();
        return true;
      }
      if (bankScanOpen) {
        closeBankScan();
        return true;
      }
      return false;
    };
    return () => {
      delete window.__financeHandleBack;
    };
  }, [
    quickEntryOpen,
    accountModalOpen,
    bankScanOpen,
    closeQuickEntry,
    closeAccountModal,
    closeBankScan,
  ]);

  const checkForUpdates = useCallback(async (silent = false) => {
    if (updateCheckingRef.current) return null;
    updateCheckingRef.current = true;
    setUpdateChecking(true);
    try {
      const result = await checkForAppUpdate();
      setUpdateInfo(result);
      return result;
    } catch {
      if (!silent) {
        showToast('No se pudo verificar actualizaciones. Revisa tu conexión.', 'error');
      }
      return null;
    } finally {
      updateCheckingRef.current = false;
      setUpdateChecking(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => {
      checkForUpdates(true);
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [ready, checkForUpdates]);

  useEffect(() => {
    if (!ready || typeof document === 'undefined') return;
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const lastMs = updateInfo?.checkedAt ? Date.parse(updateInfo.checkedAt) : 0;
      if (!lastMs || Date.now() - lastMs > 6 * 60 * 60 * 1000) {
        checkForUpdates(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [ready, updateInfo?.checkedAt, checkForUpdates]);

  const refreshCloudSession = useCallback(async () => {
    try {
      const user = await getCurrentCloudUser();
      setCloudUser(user);
      if (user) {
        const installed = await getInstalledAppVersion();
        const display = (rawSettings?.userName || 'Finance').trim();
        await Promise.all([
          syncUserProfileHeartbeat(display, installed.versionName || '6.0'),
          checkIsCloudAdmin().then(setIsCloudAdmin),
        ]);
      } else {
        setIsCloudAdmin(false);
      }
    } catch {
      // Keep running offline
    }
  }, [rawSettings?.userName]);

  const refreshAnnouncements = useCallback(async () => {
    try {
      const [anns, notifs] = await Promise.all([
        fetchActiveAnnouncements(),
        fetchActiveAdminNotifications(),
      ]);
      setActiveAnnouncements(anns);
      const nowMs = Date.now();
      for (const n of [...notifs].reverse()) {
        const createdMs = n.created_at ? Date.parse(n.created_at) : 0;
        if (createdMs > 0 && nowMs - createdMs > MAX_ADMIN_NOTIF_AGE_MS) continue;
        await notifyAdminMessageNative({
          id: n.id,
          title: n.title,
          body: n.body,
          force: false,
        });
      }
    } catch {
      // Keep running offline
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    refreshCloudSession();
    refreshAnnouncements();

    const unsubscribe = onCloudAuthStateChange((user) => {
      setCloudUser(user);
      if (user) {
        getInstalledAppVersion().then((installed) => {
          syncUserProfileHeartbeat(
            (rawSettings?.userName || 'Finance').trim(),
            installed.versionName || '6.0'
          );
        });
        checkIsCloudAdmin().then(setIsCloudAdmin);
      } else {
        setIsCloudAdmin(false);
      }
    });
    return () => unsubscribe();
  }, [ready, refreshCloudSession, refreshAnnouncements, rawSettings?.userName]);

  useEffect(() => {
    if (!ready || typeof window === 'undefined' || typeof document === 'undefined') return;
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        refreshAnnouncements();
      }
    };
    const onOnline = () => {
      refreshAnnouncements();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', onOnline);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshAnnouncements();
      }
    }, ANNOUNCEMENTS_POLL_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', onOnline);
      window.clearInterval(interval);
    };
  }, [ready, refreshAnnouncements]);

  const installPwa = useCallback(async () => {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    if (result.outcome === 'accepted') {
      setInstallPrompt(null);
      return true;
    }
    return false;
  }, [installPrompt]);

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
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
      balances,
      rates,
      ratesHistory,
      settings,
      ratesLoading,
      refreshRates,
      updateSettings,
      setCustomRate,
      quickEntryOpen,
      quickEntryPrefill,
      openQuickEntry,
      closeQuickEntry,
      accountModalOpen,
      editingAccount,
      openAccountModal,
      closeAccountModal,
      bankScanOpen,
      openBankScan,
      closeBankScan,
      canInstallPwa: Boolean(installPrompt),
      installPwa,
      updateInfo,
      updateChecking,
      checkForUpdates,
      cloudUser,
      isCloudAdmin,
      activeAnnouncements,
      refreshAnnouncements,
      refreshCloudSession,
    }),
    [
      ready,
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
      balances,
      rates,
      ratesHistory,
      settings,
      ratesLoading,
      refreshRates,
      updateSettings,
      setCustomRate,
      quickEntryOpen,
      quickEntryPrefill,
      openQuickEntry,
      closeQuickEntry,
      accountModalOpen,
      editingAccount,
      openAccountModal,
      closeAccountModal,
      bankScanOpen,
      openBankScan,
      closeBankScan,
      installPrompt,
      installPwa,
      updateInfo,
      updateChecking,
      checkForUpdates,
      cloudUser,
      isCloudAdmin,
      activeAnnouncements,
      refreshAnnouncements,
      refreshCloudSession,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
