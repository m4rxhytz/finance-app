'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Bookmark,
  Calculator,
  Calendar,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Home,
  LayoutGrid,
  Mic,
  PieChart,
  Plus,
  Settings,
  ShoppingCart,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useApp } from '@/components/AppProvider';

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

const PRIMARY_TABS = ['/', '/presupuestos', '/menu'];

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
  } = useApp();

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
  const [debtSubOpen, setDebtSubOpen] = useState(false);
  const [splashPhase, setSplashPhase] = useState<'visible' | 'fading' | 'gone'>('visible');
  const [splashFallbackReady, setSplashFallbackReady] = useState(false);

  // If running inside native Android with the native splash overlay, skip painting
  // a redundant web splash layer underneath it.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nativeBridge = (
      window as unknown as { FinanceSplash?: { hide?: () => void } }
    ).FinanceSplash;
    if (nativeBridge && typeof nativeBridge.hide === 'function') {
      setSplashPhase('gone');
    }
  }, []);

  // Safety cap so splash never hangs indefinitely even if an IDB table is slow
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
          // Let the native overlay perform the single smooth 520ms GPU dissolve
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

  const closeFab = () => {
    setFabMenuOpen(false);
    setDebtSubOpen(false);
  };

  const handleFabTap = () => {
    if (pathname === '/cuentas') {
      openAccountModal(null);
      return;
    }
    setFabMenuOpen((v) => !v);
    setDebtSubOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F5F5F7] dark:bg-[#0E0E10] text-slate-900 dark:text-white flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-white/5 bg-white dark:bg-[#111113] px-4 py-6">
        <div className="flex items-center gap-3 px-2 mb-6">
          <div className="w-9 h-9 rounded-xl overflow-hidden shadow-sm shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icon-192.png"
              alt="Finance"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <span className="font-bold text-sm text-slate-900 dark:text-white block">
              Finance
            </span>
            <span className="text-[11px] text-[var(--acc-text)] font-medium">
              100% Gratis · Sin límites
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openQuickEntry({ tab: 'manual', type: 'expense' })}
          className="w-full mb-5 py-3 px-4 rounded-2xl bg-[var(--acc-primary)] hover:opacity-95 text-[var(--acc-on-primary)] font-bold text-sm flex items-center justify-center gap-2 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo movimiento</span>
        </button>

        <nav className="space-y-1 flex-1">
          {[
            { href: '/', label: 'Inicio', icon: Home },
            { href: '/presupuestos', label: 'Presupuestos', icon: PieChart },
            { href: '/cuentas', label: 'Cuentas', icon: Wallet },
            { href: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
            { href: '/tasas', label: 'Calculadora', icon: Calculator },
            { href: '/menu', label: 'Menú', icon: LayoutGrid },
            { href: '/ajustes', label: 'Configuración', icon: Settings },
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
            showBottomTabs ? 'pb-28' : 'pb-12'
          }`}
        >
          {ready ? children : null}
        </main>
      </div>

      {/* Web smooth splash fade-out overlay (native Android uses MainActivity overlay) */}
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
            alt="Finance"
            className={`w-24 h-24 rounded-[22px] shadow-sm transition-all duration-500 ease-out ${
              splashPhase === 'fading' ? 'scale-90 opacity-0' : 'scale-100 opacity-100'
            }`}
          />
        </div>
      )}

      {/* FAB Floating Popover Menu (matches 02_fab_menu.png & 07_nuevo_cobrar_pagar.png) */}
      {fabMenuOpen && (
        <div
          onClick={closeFab}
          className="fixed inset-0 z-30 bg-black/45 backdrop-blur-[1px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed right-5 bottom-[calc(8.6rem+env(safe-area-inset-bottom))] lg:right-8 lg:bottom-24 w-[285px] rounded-[26px] bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/10 shadow-2xl p-2 space-y-1"
          >
            {/* Nuevo Cobrar/Pagar (expandable inline just like 07_nuevo_cobrar_pagar.png) */}
            <button
              type="button"
              onClick={() => setDebtSubOpen((v) => !v)}
              className="w-full px-3.5 py-2.5 rounded-2xl flex items-center justify-between text-left hover:bg-slate-100 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Nuevo Cobrar/Pagar
                </span>
              </div>
              {debtSubOpen ? (
                <ChevronDown className="w-4 h-4 text-slate-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400" />
              )}
            </button>

            {debtSubOpen ? (
              <div className="space-y-0.5 pl-1">
                {[
                  {
                    kind: 'receivable',
                    sub: 'Presté dinero',
                    desc: 'Le presté dinero a alguien',
                    icon: UserPlus,
                  },
                  {
                    kind: 'receivable',
                    sub: 'Fiado',
                    desc: 'Vendí algo y aún no me pagan',
                    icon: CreditCard,
                  },
                  {
                    kind: 'payable',
                    sub: 'Me prestaron',
                    desc: 'Alguien me prestó dinero',
                    icon: Users,
                  },
                  {
                    kind: 'payable',
                    sub: 'Financiamiento',
                    desc: 'Compré algo a crédito o cuotas',
                    icon: ShoppingCart,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.sub}
                      type="button"
                      onClick={() => {
                        closeFab();
                        router.push(`/deudas?new=${opt.kind}&note=${encodeURIComponent(opt.sub)}`);
                      }}
                      className="w-full px-3 py-2 rounded-2xl flex items-start gap-3 text-left hover:bg-slate-100 dark:hover:bg-white/5"
                    >
                      <Icon className="w-4 h-4 mt-0.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {opt.sub}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight">
                          {opt.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    closeFab();
                    router.push('/recurrentes');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-2xl flex items-start gap-3 text-left hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Bookmark className="w-4 h-4 mt-0.5 text-slate-600 dark:text-zinc-300 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Usar recurrente
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight">
                      Registrar desde una plantilla guardada
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeFab();
                    openQuickEntry({ tab: 'voice' });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-2xl flex items-start gap-3 text-left hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Mic className="w-4 h-4 mt-0.5 text-slate-600 dark:text-zinc-300 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Registro por voz
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight">
                      Dicta tu movimiento
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeFab();
                    openQuickEntry({ tab: 'manual', type: 'transfer' });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-2xl flex items-start gap-3 text-left hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <ArrowLeftRight className="w-4 h-4 mt-0.5 text-slate-600 dark:text-zinc-300 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Nueva transferencia
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight">
                      Mover entre cuentas
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    closeFab();
                    openQuickEntry({ tab: 'manual', type: 'expense' });
                  }}
                  className="w-full px-3.5 py-2.5 rounded-2xl flex items-start gap-3 text-left hover:bg-slate-100 dark:hover:bg-white/5"
                >
                  <Plus className="w-4 h-4 mt-0.5 text-slate-600 dark:text-zinc-300 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      Nuevo movimiento
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-tight">
                      Registrar ingreso o egreso
                    </div>
                  </div>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Floating Green '+' / '×' Action Button */}
      {showFab && (
        <button
          type="button"
          data-tour="fab"
          onClick={handleFabTap}
          aria-label={pathname === '/cuentas' ? 'Nueva cuenta' : 'Acciones rápidas'}
          className={`fixed right-5 z-40 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition active:scale-95 lg:right-8 lg:bottom-8 ${
            fabMenuOpen
              ? 'bg-[var(--acc-strong)] text-[var(--acc-on-strong)]'
              : 'bg-[var(--acc-primary)] hover:opacity-95 text-[var(--acc-on-primary)]'
          } ${
            showBottomTabs
              ? 'bottom-[calc(4.9rem+env(safe-area-inset-bottom))]'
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

      {/* 3-Tab Opaque Bottom Navigation Bar */}
      {showBottomTabs && (
        <nav data-tour="nav-tabs" className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white dark:bg-[#0E0E10] border-t border-slate-200/80 dark:border-white/5 pb-[env(safe-area-inset-bottom)]">
          <div className="grid grid-cols-3 h-[70px] max-w-md mx-auto px-2">
            {[
              { href: '/', label: 'Inicio', icon: Home },
              { href: '/presupuestos', label: 'Presupuestos', icon: PieChart },
              { href: '/menu', label: 'Menú', icon: LayoutGrid },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  onClick={closeFab}
                  className="flex flex-col items-center justify-center gap-1"
                >
                  <div
                    className={`relative px-4 py-1 rounded-full transition ${
                      active
                        ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                    {tab.href === '/menu' && updateInfo?.hasUpdate && (
                      <span
                        className="absolute top-0.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-[#0E0E10]"
                        aria-label="Actualización disponible"
                      />
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      active
                        ? 'text-[var(--acc-text)] font-semibold'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {tab.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Global Modals (lazy-loaded & mounted only when opened) */}
      {quickEntryOpen && <QuickEntryModal />}
      {accountModalOpen && (
        <AccountModal
          open={accountModalOpen}
          editingAccount={editingAccount}
          onClose={closeAccountModal}
        />
      )}
      {bankScanOpen && <BankScanModal />}

      {showMaintenanceGuard && (
        <div className="fixed inset-0 z-[95] bg-[#F5F5F7] dark:bg-[#0E0E10] flex items-center justify-center p-6">
          <div className="w-full max-w-xs rounded-[28px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-6 text-center space-y-4 shadow-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo-wordmark.png"
              alt="Finance"
              className="h-7 w-auto mx-auto rounded-[8px] dark:ring-1 dark:ring-white/10"
            />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              En mantenimiento
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              {remoteConfig?.maintenance_message ||
                'Finance está en mantenimiento temporal. Vuelve en unos minutos.'}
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
              alt="Finance"
              className="h-7 w-auto mx-auto rounded-[8px] dark:ring-1 dark:ring-white/10"
            />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Actualización requerida
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
              Tu versión actual ({updateInfo?.currentVersion}) necesita actualizarse a la versión{' '}
              <strong>{remoteConfig?.min_required_version}</strong> o superior para seguir usando
              Finance con normalidad.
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
