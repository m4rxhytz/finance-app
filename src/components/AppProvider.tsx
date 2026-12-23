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
import { usePathname } from 'next/navigation';
import { Capacitor } from '@capacitor/core';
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
import type { UpdateCheckResult } from '@/lib/app-updater';
import type {
  AdminAnnouncementRecord,
  CloudUser,
  RemoteConfigRecord,
} from '@/lib/cloud-service';
import {
  configureNativeRatesSync,
  getNativeCachedRates,
  notifyAdminMessageNative,
  setNativeUserTopic,
} from '@/lib/rates-sync-native';

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const CRYPTO_REFRESH_MS = 10 * 60 * 1000;
const ANNOUNCEMENTS_POLL_MS = 60 * 1000;
const MAX_ADMIN_NOTIF_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const RESUME_COOLDOWN_MS = 15 * 1000;
const SCHEDULED_POLL_MS = 60 * 1000;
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
  InventoryItem,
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
  coreReady: boolean;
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
  inventoryItems: InventoryItem[];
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
  isBetaTester: boolean;
  activeAnnouncements: AdminAnnouncementRecord[];
  remoteConfig: RemoteConfigRecord | null;
  refreshAnnouncements: () => Promise<void>;
  refreshRemoteConfig: () => Promise<void>;
  refreshCloudSession: () => Promise<void>;
  refreshBetaStatus: () => Promise<void>;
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
  const rawPathname = usePathname();
  const isHomeRoute = !rawPathname || rawPathname === '/' || rawPathname === '/index.html';
  const [ready, setReady] = useState(false);
  const [deferredReady, setDeferredReady] = useState(!isHomeRoute);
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
  const lastResumeCheckRef = useRef(0);
  const announcementsFpRef = useRef('');
  const scheduledCountRef = useRef(0);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const updateCheckingRef = useRef(false);
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [isBetaTester, setIsBetaTester] = useState(false);
  const [activeAnnouncements, setActiveAnnouncements] = useState<AdminAnnouncementRecord[]>([]);
  const [remoteConfig, setRemoteConfig] = useState<RemoteConfigRecord | null>(null);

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
      if (Capacitor.isNativePlatform()) {
        // Inside Capacitor Android, WebView serves bundled assets straight from disk;
        // unregister any old SW so it never intercepts/delays cold-start requests.
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => regs.forEach((r) => r.unregister()))
          .catch(() => undefined);
      } else {
        navigator.serviceWorker.register('/sw.js').catch(() => undefined);
      }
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

  // Core queries needed immediately by Inicio before the splash fades out
  const rawAccounts = useLiveQuery(() => db.accounts.orderBy('createdAt').toArray(), []);
  const rawCategories = useLiveQuery(() => db.categories.toArray(), []);
  const rawTransactions = useLiveQuery(
    () => db.transactions.orderBy('date').reverse().toArray(),
    []
  );
  const rawCryptoHoldings = useLiveQuery(
    () => db.cryptoHoldings.orderBy('createdAt').reverse().toArray(),
    []
  );
  const rawSettings = useLiveQuery(() => db.settings.get('main'), []);
  const rawRates = useLiveQuery(() => db.ratesCache.get('latest'), []);

  // Secondary queries deferred until after splash dissolve (or immediately on subpages/modals)
  const rawBudgets = useLiveQuery(
    () => (deferredReady ? db.budgets.toArray() : []),
    [deferredReady]
  );
  const rawBudgetPlans = useLiveQuery(
    () => (deferredReady ? db.budgetPlans.toArray() : []),
    [deferredReady]
  );
  const rawTemplates = useLiveQuery(
    () => (deferredReady ? db.templates.orderBy('createdAt').reverse().toArray() : []),
    [deferredReady]
  );
  const rawGoals = useLiveQuery(
    () => (deferredReady ? db.goals.orderBy('createdAt').toArray() : []),
    [deferredReady]
  );
  const rawDebts = useLiveQuery(
    () => (deferredReady ? db.debts.orderBy('createdAt').reverse().toArray() : []),
    [deferredReady]
  );
  const rawRecurring = useLiveQuery(
    () => (deferredReady ? db.recurring.orderBy('dayOfMonth').toArray() : []),
    [deferredReady]
  );
  const rawScheduled = useLiveQuery(
    () => (deferredReady ? db.scheduledTransactions.orderBy('scheduledDate').toArray() : []),
    [deferredReady]
  );
  const rawShopping = useLiveQuery(
    () => (deferredReady ? db.shoppingItems.orderBy('createdAt').toArray() : []),
    [deferredReady]
  );
  const rawCards = useLiveQuery(
    () => (deferredReady ? db.creditCards.orderBy('createdAt').toArray() : []),
    [deferredReady]
  );
  const rawRatesHistory = useLiveQuery(
    () => (deferredReady ? db.ratesHistory.orderBy('date').reverse().toArray() : []),
    [deferredReady]
  );
  const rawInventoryItems = useLiveQuery(
    () => (deferredReady ? db.inventoryItems.orderBy('updatedAt').reverse().toArray() : []),
    [deferredReady]
  );

  const coreReady =
    ready &&
    rawSettings !== undefined &&
    rawAccounts !== undefined &&
    rawTransactions !== undefined &&
    rawRates !== undefined;

  // Flip deferredReady right away if user leaves Inicio or opens a modal
  useEffect(() => {
    if (!deferredReady && (!isHomeRoute || quickEntryOpen || bankScanOpen)) {
      setDeferredReady(true);
    }
  }, [deferredReady, isHomeRoute, quickEntryOpen, bankScanOpen]);

  // Otherwise hydrate secondary tables right after the 520ms splash fade finishes
  useEffect(() => {
    if (!coreReady || deferredReady) return;
    const t = window.setTimeout(() => setDeferredReady(true), 650);
    return () => window.clearTimeout(t);
  }, [coreReady, deferredReady]);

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
  const inventoryItems = useMemo(() => rawInventoryItems ?? [], [rawInventoryItems]);
  const settings = useMemo(() => rawSettings ?? DEFAULT_SETTINGS, [rawSettings]);
  const rates = useMemo(() => rawRates ?? DEFAULT_FALLBACK_RATES, [rawRates]);
  const ratesHistory = useMemo(() => rawRatesHistory ?? [], [rawRatesHistory]);

  const balances = useMemo(
    () => computeAccountBalances(accounts, transactions),
    [accounts, transactions]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    try {
      window.localStorage.setItem('finance_theme_pref', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0E0E10' : '#F5F5F7');
    }
    try {
      const nativeTheme = (
        window as unknown as { FinanceTheme?: { setTheme?: (t: string) => void } }
      ).FinanceTheme;
      nativeTheme?.setTheme?.(isDark ? 'dark' : 'light');
    } catch {
      // ignore on web
    }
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
    scheduledCountRef.current = scheduledTransactions.length;
  }, [scheduledTransactions.length]);

  useEffect(() => {
    if (!coreReady) return;
    // Wait until after the 520ms splash fade before running background native sync
    const t = window.setTimeout(() => {
      configureNativeRatesSync(settings.notificationsEnabled ?? true);
    }, 1150);
    return () => window.clearTimeout(t);
  }, [coreReady, settings.notificationsEnabled]);

  useEffect(() => {
    if (!coreReady) return;
    // Wave 1 (+750ms): process due scheduled transactions once, then check every 60s
    // ONLY when visible and there are actually scheduled rows.
    const wave1Timer = window.setTimeout(() => {
      runDueScheduled();
    }, 750);

    // Wave 2 (+1150ms): merge native cached rates & fetch live rates only if stale
    const wave2Timer = window.setTimeout(() => {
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
    }, 1150);

    const scheduledTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && scheduledCountRef.current > 0) {
        runDueScheduled();
      }
    }, SCHEDULED_POLL_MS);

    const ratesTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshRates();
      }
    }, CRYPTO_REFRESH_MS);

    return () => {
      window.clearTimeout(wave1Timer);
      window.clearTimeout(wave2Timer);
      window.clearInterval(scheduledTimer);
      window.clearInterval(ratesTimer);
    };
  }, [coreReady, mergeNativeRatesIntoDb, refreshRates, runDueScheduled]);

  useEffect(() => {
    if (!coreReady || typeof document === 'undefined') return;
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
      const now = Date.now();
      if (now - lastResumeCheckRef.current < RESUME_COOLDOWN_MS) return;
      lastResumeCheckRef.current = now;
      runDueScheduled();
      maybeRefreshRates();
    };
    const onOnline = () => {
      maybeRefreshRates();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [coreReady, mergeNativeRatesIntoDb, refreshRates, runDueScheduled]);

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
    // First-time users see the interactive Help Tour on Inicio first, which then opens Bank Scan.
    if (settings.firstLaunchHelpShown && !settings.bankScanPrompted) {
      setBankScanOpen(true);
    }
  }, [ready, rawSettings, settings.firstLaunchHelpShown, settings.bankScanPrompted]);

  // Listen to native notification deep-link actions (e.g., bank_scan)
  useEffect(() => {
    if (!ready || typeof window === 'undefined') return;
    const handleAction = (action: string) => {
      if (action === 'bank_scan') {
        setBankScanOpen(true);
      }
    };
    const w = window as unknown as {
      FinanceLaunch?: { consumePendingAction?: () => string };
      __financeOnNativeAction?: (action: string) => void;
    };
    w.__financeOnNativeAction = handleAction;
    try {
      const pending = w.FinanceLaunch?.consumePendingAction?.();
      if (pending) handleAction(pending);
    } catch {
      // Ignore on web
    }
    return () => {
      delete w.__financeOnNativeAction;
    };
  }, [ready]);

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
      const { checkForAppUpdate } = await import('@/lib/app-updater');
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
    if (!coreReady) return;
    // Wave 4 (+3200ms): silent update check well after initial render & scroll
    const timer = window.setTimeout(() => {
      checkForUpdates(true);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [coreReady, checkForUpdates]);

  useEffect(() => {
    if (!coreReady || typeof document === 'undefined') return;
    const onVis = () => {
      if (document.visibilityState !== 'visible') return;
      const lastMs = updateInfo?.checkedAt ? Date.parse(updateInfo.checkedAt) : 0;
      if (!lastMs || Date.now() - lastMs > 6 * 60 * 60 * 1000) {
        checkForUpdates(true);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [coreReady, updateInfo?.checkedAt, checkForUpdates]);

  const refreshBetaStatus = useCallback(async () => {
    try {
      const cloudMod = await import('@/lib/cloud-service');
      const beta = await cloudMod.fetchMyBetaStatus();
      setIsBetaTester(beta);
      await db.settings.update('main', { isBetaTester: beta });
    } catch {
      // keep cached setting offline
    }
  }, []);

  const refreshCloudSession = useCallback(async () => {
    try {
      const [cloudMod, updaterMod] = await Promise.all([
        import('@/lib/cloud-service'),
        import('@/lib/app-updater'),
      ]);
      const user = await cloudMod.getCurrentCloudUser();
      setCloudUser(user);
      if (user) {
        const installed = await updaterMod.getInstalledAppVersion();
        const display = (rawSettings?.userName || 'Finanshin').trim();
        await Promise.all([
          cloudMod.syncUserProfileHeartbeat(display, installed.versionName || '8.0'),
          cloudMod.checkIsCloudAdmin().then(setIsCloudAdmin),
          cloudMod.fetchMyBetaStatus().then(async (beta) => {
            setIsBetaTester(beta);
            try {
              await db.settings.update('main', { isBetaTester: beta });
            } catch {
              // ignore
            }
          }),
        ]);
      } else {
        setIsCloudAdmin(false);
        setIsBetaTester(false);
      }
    } catch {
      // Keep running offline
    }
  }, [rawSettings?.userName]);

  const refreshRemoteConfig = useCallback(async () => {
    try {
      const cloudMod = await import('@/lib/cloud-service');
      const cfg = await cloudMod.fetchPublicRemoteConfig();
      if (cfg) setRemoteConfig(cfg);
    } catch {
      // Offline fallback kept
    }
  }, []);

  const refreshAnnouncements = useCallback(async () => {
    try {
      const [cloudMod, updaterMod] = await Promise.all([
        import('@/lib/cloud-service'),
        import('@/lib/app-updater'),
      ]);
      const [anns, notifs, userNotifs, installed] = await Promise.all([
        cloudMod.fetchActiveAnnouncements(),
        cloudMod.fetchActiveAdminNotifications(),
        cloudMod.fetchUnreadUserNotifications(),
        updaterMod.getInstalledAppVersion(),
      ]);
      const curVer = (installed.versionName || '7.6').replace(/^v/i, '');
      const matchesVersion = (maxVer?: string) => {
        const cleanMax = (maxVer || '').trim().replace(/^v/i, '');
        if (!cleanMax) return true;
        return updaterMod.compareSemver(curVer, cleanMax) <= 0;
      };
      const filteredAnns = anns.filter((a) => matchesVersion(a.target_max_version));
      const fp = filteredAnns
        .map((a) => `${a.id}:${a.title}:${a.message}:${a.kind}:${a.created_at}`)
        .join('|');
      if (fp !== announcementsFpRef.current) {
        announcementsFpRef.current = fp;
        setActiveAnnouncements(filteredAnns);
      }
      const nowMs = Date.now();
      for (const n of [...notifs].reverse()) {
        if (!matchesVersion(n.target_max_version)) continue;
        const createdMs = n.created_at ? Date.parse(n.created_at) : 0;
        if (createdMs > 0 && nowMs - createdMs > MAX_ADMIN_NOTIF_AGE_MS) continue;
        await notifyAdminMessageNative({
          id: n.id,
          title: n.title,
          body: n.body,
          force: false,
        });
      }
      for (const un of [...userNotifs].reverse()) {
        await notifyAdminMessageNative({
          id: `user-${un.id}`,
          title: un.title,
          body: un.body,
          force: true,
        });
        showToast(`${un.title} ${un.body}`, 'success', 5500);
        await cloudMod.markUserNotificationRead(un.id);
      }
    } catch {
      // Keep running offline
    }
  }, []);

  useEffect(() => {
    if (!coreReady) return;
    setNativeUserTopic(cloudUser?.id ?? null);
  }, [coreReady, cloudUser?.id]);

  useEffect(() => {
    if (!coreReady) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;

    // Wave 3 (+1850ms): lazy-load Supabase SDK & check session/announcements/remote config off boot path
    const timer = window.setTimeout(() => {
      refreshCloudSession();
      refreshAnnouncements();
      refreshRemoteConfig();

      Promise.all([import('@/lib/cloud-service'), import('@/lib/app-updater')])
        .then(([cloudMod, updaterMod]) => {
          if (!active) return;
          unsubscribe = cloudMod.onCloudAuthStateChange((user) => {
            setCloudUser(user);
            if (user) {
              updaterMod.getInstalledAppVersion().then((installed) => {
                cloudMod.syncUserProfileHeartbeat(
                  (rawSettings?.userName || 'Finanshin').trim(),
                  installed.versionName || '8.0'
                );
              });
              cloudMod.checkIsCloudAdmin().then(setIsCloudAdmin);
              cloudMod.fetchMyBetaStatus().then(setIsBetaTester);
            } else {
              setIsCloudAdmin(false);
              setIsBetaTester(false);
            }
          });
        })
        .catch(() => undefined);
    }, 1850);

    return () => {
      active = false;
      window.clearTimeout(timer);
      if (unsubscribe) unsubscribe();
    };
  }, [coreReady, refreshCloudSession, refreshAnnouncements, rawSettings?.userName]);

  useEffect(() => {
    if (!coreReady || typeof window === 'undefined' || typeof document === 'undefined') return;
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
  }, [coreReady, refreshAnnouncements]);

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
      coreReady,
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
      inventoryItems,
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
      isBetaTester: Boolean(isBetaTester || settings.isBetaTester),
      activeAnnouncements,
      remoteConfig,
      refreshAnnouncements,
      refreshRemoteConfig,
      refreshCloudSession,
      refreshBetaStatus,
    }),
    [
      ready,
      coreReady,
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
      inventoryItems,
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
      isBetaTester,
      activeAnnouncements,
      remoteConfig,
      refreshAnnouncements,
      refreshRemoteConfig,
      refreshCloudSession,
      refreshBetaStatus,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
