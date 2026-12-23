'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Bookmark,
  Calculator,
  Calendar,
  Home,
  LayoutGrid,
  Mic,
  Package,
  PieChart,
  Plus,
  Settings,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';
import { SecurityLockScreen } from '@/components/SecurityLockScreen';
import { I18N } from '@/lib/i18n';

const QuickEntryModal = dynamic(
  () => import('@/components/QuickEntryModal').then((m) => m.QuickEntryModal),
  { ssr: false }
);
const AccountModal = dynamic(
  () => import('@/components/AccountModal').then((m) => m.AccountModal),
  { ssr: false }
);
const BankScanModal = dynamic(
  () => import('@/components/BankScanModal').then((m) => m.BankScanModal),
  { ssr: false }
);

const PRIMARY_TABS = ['/', '/presupuestos', '/inventario', '/menu'];

function normalizePath(p: string): string {
  if (!p || p === '/') return '/';
  return p.endsWith('/') ? p.slice(0, -1) : p;
}

function isVersionLower(a: string, b: string): boolean {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va < vb) return true;
    if (va > vb) return false;
  }
  return false;
}

export function AppShell({ children }: { children: ReactNode }) {
  const rawPathname = usePathname();
  const router = useRouter();
  const pathname = normalizePath(rawPathname || '/');
  const {
    ready,
    coreReady,
    openQuickEntry,
    openAccountModal,
    quickEntryOpen,
    accountModalOpen,
    editingAccount,
    closeAccountModal,
    bankScanOpen,
    updateInfo,
    remoteConfig,
    refreshRemoteConfig,
    isCloudAdmin,
    isBetaTester,
    settings,
  } = useApp();

  const lang = settings.language === 'en' ? 'en' : 'es';
  const tNav = I18N[lang].nav;
  const showInventory =
    (isCloudAdmin || isBetaTester) && settings.showInventoryTab !== false;

  const allowBypassGuard =
    pathname === '/menu' || pathname === '/cuenta-nube' || pathname === '/admin';
  const showMaintenanceGuard =
    !isCloudAdmin && !allowBypassGuard && Boolean(remoteConfig?.maintenance_mode);
  const showMinVersionGuard =
    !isCloudAdmin &&
    !allowBypassGuard &&
    !showMaintenanceGuard &&
    Boolean(
      remoteConfig?.min_required_version &&
        updateInfo?.currentVersion &&
        isVersionLower(updateInfo.currentVersion, remoteConfig.min_required_version)
    );

  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [splashPhase, setSplashPhase] = useState<'visible' | 'fading' | 'gone'>('visible');
  const [splashFallbackReady, setSplashFallbackReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nativeBridge = (
      window as unknown as { FinanceSplash?: { hide?: () => void } }
    ).FinanceSplash;
    if (nativeBridge && typeof nativeBridge.hide === 'function') {
      setSplashPhase('gone');
    }
  }, []);

  useEffect(() => {
    if (!ready || coreReady) return;
    const t = window.setTimeout(() => setSplashFallbackReady(true), 1600);
    return () => window.clearTimeout(t);
  }, [ready, coreReady]);

  const canHideSplash = coreReady || splashFallbackReady;

  useEffect(() => {
    if (!canHideSplash || typeof window === 'undefined') return;
    let raf1 = 0;
    let raf2 = 0;
    let fadeTimer = 0;
    raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        const nativeBridge = (
          window as unknown as { FinanceSplash?: { hide?: () => void } }
        ).FinanceSplash;
        if (nativeBridge && typeof nativeBridge.hide === 'function') {
          try {
            nativeBridge.hide();
          } catch {
            // Ignore on non-native environments
          }
          setSplashPhase('gone');
        } else {
          setSplashPhase('fading');
          fadeTimer = window.setTimeout(() => setSplashPhase('gone'), 540);
        }
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      if (fadeTimer) window.clearTimeout(fadeTimer);
    };
  }, [canHideSplash]);

  const showBottomTabs = PRIMARY_TABS.includes(pathname);
  const showFab = showBottomTabs || pathname === '/cuentas';

  const closeFab = () => setFabMenuOpen(false);

  const handleFabTap = () => {
    if (pathname === '/cuentas') {
      openAccountModal(null);
      return;
    }
    setFabMenuOpen((v) => !v);
  };

  const dockTabs = [
    { href: '/', label: tNav.home, icon: Home },
    { href: '/presupuestos', label: tNav.budgets, icon: PieChart },
    ...(showInventory ? [{ href: '/inventario', label: tNav.inventory, icon: Package }] : []),
    { href: '/menu', label: tNav.menu, icon: LayoutGrid },
  ];

  // Vertical circular FAB actions (ordered bottom-to-top visually)
  const fabActions = [
    {
      id: 'new',
      label: tNav.newMovement,
      icon: Plus,
      onClick: () => {
        closeFab();
        openQuickEntry({ tab: 'manual', type: 'expense' });
      },
    },
    {
      id: 'transfer',
      label: lang === 'en' ? 'Transfer' : 'Transferencia',
      icon: ArrowLeftRight,
      onClick: () => {
        closeFab();
        openQuickEntry({ tab: 'manual', type: 'transfer' });
      },
    },
    {
      id: 'voice',
      label: lang === 'en' ? 'Voice entry' : 'Por voz',
      icon: Mic,
      onClick: () => {
        closeFab();
        openQuickEntry({ tab: 'voice' });
      },
    },
    {
      id: 'recurring',
      label: lang === 'en' ? 'Recurring' : 'Recurrente',
      icon: Bookmark,
      onClick: () => {
        closeFab();
        router.push('/recurrentes');
      },
    },
    {
      id: 'debt',
      label: lang === 'en' ? 'Debts' : 'Cobrar / Pagar',
      icon: Calendar,
      onClick: () => {
        closeFab();
        router.push('/deudas');
      },
    },
    {
      id: 'ai',
      label: lang === 'en' ? 'AI Assistant' : 'Asistente IA',
      icon: Sparkles,
      onClick: () => {
        closeFab();
        router.push('/asistente');
      },
    },
  ];

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10] text-slate-900 dark:text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-white/5 bg-white dark:bg-[#111113] px-4 py-6">
        <div className="flex items-center gap-3 px-2 mb-6">
          <div className="w-9 h-9 rounded-xl overflow-hidden shadow-sm shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="Finanshin"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <span className="font-bold text-sm text-slate-900 dark:text-white block">
              Finanshin
            </span>
            <span className="text-[11px] text-[var(--acc-text)] font-medium">
              {lang === 'en' ? '100% Free · Unlimited' : '100% Gratis · Sin límites'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openQuickEntry({ tab: 'manual', type: 'expense' })}
          className="w-full mb-5 py-3 px-4 rounded-2xl bg-[var(--acc-primary)] hover:opacity-95 text-[var(--acc-on-primary)] font-bold text-sm flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4 h-4" />
          <span>{tNav.newMovement}</span>
        </button>

        <nav className="space-y-1 flex-1">
          {[
            { href: '/', label: tNav.home, icon: Home },
            { href: '/presupuestos', label: tNav.budgets, icon: PieChart },
            ...(showInventory
              ? [{ href: '/inventario', label: tNav.inventory, icon: Package }]
              : []),
            { href: '/cuentas', label: tNav.accounts, icon: Wallet },
            { href: '/movimientos', label: tNav.movements, icon: ArrowLeftRight },
            { href: '/tasas', label: tNav.calculator, icon: Calculator },
            { href: '/menu', label: tNav.menu, icon: LayoutGrid },
            { href: '/ajustes', label: tNav.settings, icon: Settings },
          ].map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] font-semibold'
                    : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Main Mobile-First Container */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <main
          className={`flex-1 w-full max-w-md lg:max-w-2xl mx-auto pt-[max(env(safe-area-inset-top),0px)] ${
            showBottomTabs ? 'pb-32' : 'pb-12'
          }`}
        >
          {ready ? children : null}
        </main>
      </div>

      {/* Web smooth splash fade-out overlay */}
      {splashPhase !== 'gone' && (
        <div
          aria-hidden="true"
          className={`fixed inset-0 z-[90] bg-[#F5F5F7] dark:bg-[#0E0E10] flex items-center justify-center transition-opacity duration-500 ease-out ${
            splashPhase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icon-192.png"
            alt="Finanshin"
            className={`w-24 h-24 rounded-[22px] shadow-sm transition-all duration-500 ease-out ${
              splashPhase === 'fading' ? 'scale-90 opacity-0' : 'scale-100 opacity-100'
            }`}
          />
        </div>
      )}

      {/* Vertical Animated Circular FAB Stack (matches reference sketch with app palette) */}
      {fabMenuOpen && (
        <div
          onClick={closeFab}
          className="fixed inset-0 z-30 bg-black/40 backdrop-blur-[2px] fin-fade-in"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`fixed right-5 lg:right-8 flex flex-col-reverse items-end gap-2.5 ${
              showBottomTabs
                ? 'bottom-[calc(9.6rem+env(safe-area-inset-bottom))]'
                : 'bottom-[calc(5.8rem+env(safe-area-inset-bottom))]'
            }`}
          >
            {fabActions.map((act, idx) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.onClick}
                  style={{ animationDelay: `${idx * 32}ms` }}
                  className="fin-fab-pop flex items-center gap-2.5 group focus:outline-none"
                >
                  <span className="px-3 py-1.5 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/10 shadow-md text-xs font-bold text-slate-800 dark:text-zinc-100 whitespace-nowrap">
                    {act.label}
                  </span>
                  <span className="w-12 h-12 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-lg flex items-center justify-center shrink-0 active:scale-90 transition-transform">
                    <Icon className="w-5 h-5" strokeWidth={2.2} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating '+' / '×' Action Button */}
      {showFab && (
        <button
          type="button"
          data-tour="fab"
          onClick={handleFabTap}
          aria-label={pathname === '/cuentas' ? 'Nueva cuenta' : 'Acciones rápidas'}
          className={`fixed right-5 z-40 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-transform duration-200 active:scale-95 lg:right-8 lg:bottom-8 ${
            fabMenuOpen
              ? 'bg-[var(--acc-strong)] text-[var(--acc-on-strong)] rotate-90'
              : 'bg-[var(--acc-primary)] hover:opacity-95 text-[var(--acc-on-primary)]'
          } ${
            showBottomTabs
              ? 'bottom-[calc(5.6rem+env(safe-area-inset-bottom))]'
              : 'bottom-[calc(1.5rem+env(safe-area-inset-bottom))]'
          }`}
        >
          {fabMenuOpen ? (
            <X className="w-6 h-6 stroke-[2.2]" />
          ) : (
            <Plus className="w-7 h-7 stroke-[2.2]" />
          )}
        </button>
      )}

      {/* Floating Dock Navigation Bar (aligned icon + label pills) */}
      {showBottomTabs && (
        <div
          className="lg:hidden fixed inset-x-0 z-20 flex justify-center px-3 pointer-events-none"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)' }}
        >
          <nav
            data-tour="nav-tabs"
            className={`pointer-events-auto w-full max-w-md rounded-[28px] bg-white/95 dark:bg-[#141416]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 shadow-[0_12px_32px_-12px_rgba(15,23,42,0.22)] p-1.5 grid ${
              dockTabs.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
            } gap-1`}
          >
            {dockTabs.map((tab) => {
              const Icon = tab.icon;
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  onClick={closeFab}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-2 px-2 rounded-[22px] transition ${
                    active
                      ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]'
                      : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100/70 dark:hover:bg-white/5'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.9} />
                    {tab.href === '/menu' && updateInfo?.hasUpdate && (
                      <span
                        className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#141416]"
                        aria-label="Actualización disponible"
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10.5px] leading-tight truncate max-w-full ${
                      active ? 'font-extrabold' : 'font-semibold'
                    }`}
                  >
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {/* Global Modals */}
      {quickEntryOpen && <QuickEntryModal />}
      {accountModalOpen && (
        <AccountModal
          open={accountModalOpen}
          editingAccount={editingAccount}
          onClose={closeAccountModal}
        />
      )}
      {bankScanOpen && <BankScanModal />}

      {/* Biometric / PIN Lock Screen */}
      <SecurityLockScreen />

      {showMaintenanceGuard && (
        <div className="fixed inset-0 z-[95] bg-[#F5F5F7] dark:bg-[#0E0E10] flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-[28px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-6 text-center space-y-4 shadow-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-wordmark.png"
              alt="Finanshin"
              className="h-7 w-auto mx-auto rounded-[8px] dark:ring-1 dark:ring-white/10"
            />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              En mantenimiento
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              {remoteConfig?.maintenance_message ||
                'Finanshin está en mantenimiento temporal. Vuelve en unos minutos.'}
            </p>
            <button
              type="button"
              onClick={() => refreshRemoteConfig()}
              className="w-full py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              Reintentar
            </button>
          </div>
        </div>
      )}

      {showMinVersionGuard && (
        <div className="fixed inset-0 z-[95] bg-[#F5F5F7] dark:bg-[#0E0E10] flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-[28px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-6 text-center space-y-4 shadow-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-wordmark.png"
              alt="Finanshin"
              className="h-7 w-auto mx-auto rounded-[8px] dark:ring-1 dark:ring-white/10"
            />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Actualización requerida
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Tu versión actual ({updateInfo?.currentVersion}) necesita actualizarse a la versión{' '}
              <strong>{remoteConfig?.min_required_version}</strong> o superior para seguir usando
              Finanshin con normalidad.
            </p>
            <Link
              href="/menu"
              className="block w-full py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              Ir a Actualizaciones
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
