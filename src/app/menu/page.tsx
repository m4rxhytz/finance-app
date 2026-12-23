'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cloud,
  CreditCard,
  Database,
  Download,
  HandCoins,
  Heart,
  RefreshCw,
  Repeat,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingCart,
  Sparkles,
  Tag,
  Target,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { showToast } from '@/components/DialogHost';
import {
  downloadAndInstallUpdate,
  formatBytesMb,
  getInstalledAppVersion,
  installCachedUpdate,
  listenInstallStatus,
  LOCAL_CHANGELOG_FALLBACK,
  openInstallPermissionSettings,
  parseReleaseNotes,
  PLAY_STORE_URL,
  type ReleaseBullet,
  type ReleaseChangelogEntry,
} from '@/lib/app-updater';
import { exportTransactionsCsv } from '@/lib/db';

export default function MenuPage() {
  const {
    settings,
    transactions,
    accounts,
    categories,
    updateInfo,
    updateChecking,
    checkForUpdates,
    cloudUser,
    isCloudAdmin,
  } = useApp();

  const [installedVersion, setInstalledVersion] = useState('8.0.1');
  const [isPlayStore, setIsPlayStore] = useState(false);
  const [updateSheetOpen, setUpdateSheetOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadPct, setDownloadPct] = useState(0);
  const [downloadBytes, setDownloadBytes] = useState(0);
  const [needsInstallPerm, setNeedsInstallPerm] = useState(false);
  const [cachedApkName, setCachedApkName] = useState('');
  const [updateError, setUpdateError] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    getInstalledAppVersion().then((v) => {
      setInstalledVersion((v.versionName || '8.0.1').replace(/^v/i, ''));
      setIsPlayStore(Boolean(v.isPlayStore));
    });
  }, []);

  useEffect(() => {
    let active = true;
    let handle: { remove: () => Promise<void> } | null = null;
    listenInstallStatus((ev) => {
      if (!active) return;
      if (ev.status === 'cancelled') {
        showToast(ev.message || 'Instalación cancelada', 'info');
      } else if (ev.status === 'failed') {
        setUpdateError(
          ev.message ||
            'No se pudo completar la instalación automática. Intenta de nuevo.'
        );
        showToast('Error al instalar la actualización', 'error');
      }
    }).then((h) => {
      handle = h;
    });
    return () => {
      active = false;
      handle?.remove().catch(() => undefined);
    };
  }, []);

  const currentVersion = updateInfo?.currentVersion || installedVersion;

  const openUpdateSheet = () => {
    setUpdateError('');
    setUpdateSheetOpen(true);
    if (isPlayStore) return;
    const lastMs = updateInfo?.checkedAt ? Date.parse(updateInfo.checkedAt) : 0;
    if (!updateInfo || !lastMs || Date.now() - lastMs > 5 * 60 * 1000) {
      checkForUpdates(true);
    }
  };

  const handleDownloadAndInstall = async () => {
    if (!updateInfo?.apkUrl || downloading) return;
    setUpdateError('');
    setNeedsInstallPerm(false);
    setDownloading(true);
    setDownloadPct(0);
    setDownloadBytes(0);
    try {
      const res = await downloadAndInstallUpdate(
        updateInfo.apkUrl,
        updateInfo.apkName,
        (ev) => {
          setDownloadPct(ev.percent);
          setDownloadBytes(ev.downloadedBytes || 0);
        }
      );
      if (res.status === 'needs_permission') {
        setCachedApkName(res.filename);
        setNeedsInstallPerm(true);
        showToast('Activa el permiso para instalar actualizaciones', 'warning', 3500);
      } else if (res.status === 'installing') {
        setCachedApkName(res.filename);
        showToast('Abriendo instalador de Android...', 'success');
      } else {
        showToast('Descarga abierta en el navegador', 'info');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al descargar la actualización.';
      setUpdateError(msg);
      showToast('No se pudo descargar la actualización', 'error');
    } finally {
      setDownloading(false);
    }
  };

  const handleGrantPermission = async () => {
    try {
      await openInstallPermissionSettings();
    } catch {
      showToast('Abre Ajustes > Aplicaciones > Finanshin > Instalar apps', 'info', 4000);
    }
  };

  const handleRetryCachedInstall = async () => {
    if (!cachedApkName) return;
    setUpdateError('');
    try {
      const res = await installCachedUpdate(cachedApkName);
      if (res.status === 'needs_permission') {
        showToast('Aún falta activar el permiso de instalación', 'warning');
      } else {
        setNeedsInstallPerm(false);
        showToast('Abriendo instalador de Android...', 'success');
      }
    } catch (err) {
      setUpdateError(err instanceof Error ? err.message : 'Error al abrir el instalador.');
    }
  };

  const formattedCheckedAt = (() => {
    if (!updateInfo?.checkedAt) return '';
    const ts = Date.parse(updateInfo.checkedAt);
    if (!Number.isFinite(ts)) return '';
    return new Date(ts).toLocaleTimeString('es-VE', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  })();

  const allChangelog: ReleaseChangelogEntry[] =
    updateInfo?.changelog && updateInfo.changelog.length > 0
      ? updateInfo.changelog
      : LOCAL_CHANGELOG_FALLBACK;

  const latestChangelog = allChangelog[0];
  const previousChangelogs = allChangelog.slice(1);
  const parsedPendingNotes = updateInfo?.hasUpdate
    ? parseReleaseNotes(updateInfo.releaseNotes || '')
    : null;

  const handleExportCsv = () => {
    const csv = exportTransactionsCsv(transactions, accounts, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finanzas-movimientos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fullName = [settings.userName || 'Finanzas', settings.userLastName || '']
    .filter(Boolean)
    .join(' ');

  const financeTools = [
    { href: '/cuentas', label: 'Cuentas', icon: Wallet },
    { href: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
    { href: '/categorias', label: 'Categorías', icon: Tag },
    { href: '/metas', label: 'Metas y Ahorro', icon: Target },
    { href: '/deudas', label: 'Pagar/Cobrar', icon: HandCoins },
    { href: '/tarjetas', label: 'Tarjetas de crédito', icon: CreditCard },
    { href: '/analiticas', label: 'Analíticas', icon: BarChart3 },
  ];

  const utilities = [
    { href: '/tasas', label: 'Calculadora', icon: Calculator },
    { href: '/recurrentes', label: 'Recurrentes', icon: Repeat },
    { href: '/listas', label: 'Lista de compras', icon: ShoppingCart },
  ];

  return (
    <div className="px-4 pt-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Menú
        </h1>
        <Link
          href="/ajustes"
          className="p-2 rounded-full text-slate-600 dark:text-zinc-200 hover:bg-white/10"
          title="Configuración"
        >
          <Settings className="w-6 h-6" />
        </Link>
      </div>

      {/* Centered Gradient Initials Avatar */}
      <div className="flex flex-col items-center text-center pt-1">
        <Link
          href="/perfil-financiero"
          className="w-20 h-20 rounded-full p-[2px] bg-gradient-to-br from-zinc-400 via-zinc-500 to-zinc-800 dark:from-zinc-600 dark:via-zinc-400 dark:to-white block"
          title="Perfil"
        >
          <div className="w-full h-full rounded-full bg-gradient-to-b from-[#18181B] via-[#27272A] to-[#52525B] flex items-center justify-center text-white text-2xl font-extrabold overflow-hidden">
            {settings.userPhotoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={settings.userPhotoDataUrl}
                alt="Foto de perfil"
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              settings.userInitials || 'F'
            )}
          </div>
        </Link>
        <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
          {fullName}
        </h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          {settings.userEmail || 'Respaldo local activo'}
        </p>
      </div>

      {/* 2-Column Top Cards: Respaldos & Mi perfil (Personal Data) */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/ajustes?section=respaldos"
          className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-2 hover:border-[var(--acc-border)] transition"
        >
          <Database className="w-5 h-5 text-[var(--acc-text)]" />
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Respaldos
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              JSON y CSV gratis
            </div>
          </div>
        </Link>

        <Link
          href="/cuenta-nube"
          className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-2 hover:border-[var(--acc-border)] transition"
        >
          <Cloud className="w-5 h-5 text-[var(--acc-text)]" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Cuenta y Nube
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
              {cloudUser ? cloudUser.email : 'Nombre, sesión y respaldo'}
            </div>
          </div>
        </Link>
      </div>

      {/* Actualizaciones automáticas (in-app) */}
      <div className="space-y-2.5">
        {isCloudAdmin && (
          <Link
            href="/admin"
            className="w-full rounded-[22px] bg-[var(--acc-primary)] text-[var(--acc-on-primary)] p-3.5 flex items-center justify-between gap-3 shadow-sm"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-bold">Panel de Administrador</div>
                <div className="text-xs opacity-80">
                  Métricas, versiones y avisos
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </Link>
        )}
      </div>

      <button
        type="button"
        onClick={openUpdateSheet}
        className={`w-full text-left rounded-[20px] border p-4 flex items-center justify-between gap-3 transition shadow-sm ${
          updateInfo?.hasUpdate
            ? 'bg-[var(--acc-soft-bg)] border-[var(--acc-border)]'
            : 'bg-white border-slate-200 hover:border-[var(--acc-border)]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
              updateInfo?.hasUpdate
                ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                : 'bg-slate-100 text-slate-700'
            }`}
          >
            <RefreshCw className={`w-5 h-5 ${updateChecking ? 'animate-spin' : ''}`} />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-slate-900 truncate">
                {updateInfo?.hasUpdate ? 'Actualización disponible' : 'Actualizaciones'}
              </span>
              {updateInfo?.hasUpdate && (
                <span className="shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-500 text-white tabular-nums">
                  v{updateInfo.latestVersion}
                </span>
              )}
            </div>
            <div className="text-xs text-slate-500 truncate mt-0.5">
              {updateChecking
                ? 'Buscando actualizaciones...'
                : updateInfo?.hasUpdate
                ? `Tu versión: v${currentVersion} · Toca para actualizar`
                : `Finanshin v${currentVersion} · ${updateInfo ? 'Al día' : 'Toca para buscar'}`}
            </div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      <Link
        href="/apoyar"
        className="w-full text-left rounded-[20px] border border-slate-200 hover:border-[var(--acc-border)] bg-white p-4 flex items-center justify-between gap-3 transition shadow-sm"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-900 truncate">
              Apoya al creador
            </div>
            <div className="text-xs text-slate-500 truncate mt-0.5">
              Finanshin es 100% gratis · Meta Google Play ($25)
            </div>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
      </Link>

      {/* Gestión financiera */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Gestión financiera
        </h3>
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {financeTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="flex flex-col items-center gap-2 group"
              >
                <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
                  <Icon className="w-6 h-6 stroke-[1.7]" />
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 text-center leading-tight">
                  {tool.label}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Herramientas */}
      <section className="space-y-4 pb-12">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Herramientas
        </h3>
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {utilities.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="flex flex-col items-center gap-2 group"
              >
                <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
                  <Icon className="w-6 h-6 stroke-[1.7]" />
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 text-center leading-tight">
                  {tool.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex flex-col items-center gap-2 group"
          >
            <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
              <Download className="w-6 h-6 stroke-[1.7]" />
            </div>
            <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 text-center leading-tight">
              Exportar
            </span>
          </button>
        </div>
      </section>

      {/* Bottom Sheet: Actualizaciones de Finanshin */}
      {updateSheetOpen && (
        <div
          onClick={() => {
            if (!downloading) setUpdateSheetOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 22px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-2xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center">
                  <RefreshCw className={`w-4 h-4 ${updateChecking ? 'animate-spin' : ''}`} />
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Actualizaciones de Finanshin
                </h3>
              </div>
              <button
                type="button"
                disabled={downloading}
                onClick={() => setUpdateSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition disabled:opacity-50"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Version Comparison */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                <div className="text-[11px] font-semibold text-slate-400">
                  Versión instalada
                </div>
                <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                  v{currentVersion}
                </div>
              </div>
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5">
                <div className="text-[11px] font-semibold text-slate-400">
                  Última versión
                </div>
                <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                  {updateChecking && !updateInfo
                    ? '...'
                    : updateInfo
                    ? `v${updateInfo.latestVersion}`
                    : '—'}
                </div>
              </div>
            </div>

            {/* Status Block */}
            {isPlayStore ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 p-4 space-y-2">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-300 shrink-0" />
                    <div className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      Actualizaciones gestionadas por Google Play
                    </div>
                  </div>
                  <p className="text-xs text-emerald-800 dark:text-emerald-200/90 leading-relaxed">
                    Tu instalación se actualiza de forma automática y segura desde Google Play Store.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const ext = (window as unknown as {
                      FinanceExternal?: { openExternalUrl?: (url: string) => boolean };
                    }).FinanceExternal;
                    if (ext?.openExternalUrl?.(PLAY_STORE_URL)) return;
                    window.open(PLAY_STORE_URL, '_blank', 'noopener,noreferrer');
                  }}
                  className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
                >
                  <Download className="w-4 h-4" />
                  <span>Abrir en Google Play</span>
                </button>
              </div>
            ) : updateChecking && !updateInfo ? (
              <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-center text-xs text-slate-500 font-medium">
                Consultando la última versión disponible...
              </div>
            ) : updateInfo?.hasUpdate ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[var(--acc-soft-bg)]/50 border border-[var(--acc-border)] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                      <Sparkles className="w-4 h-4 text-[var(--acc-text)]" />
                      Qué incluye v{updateInfo.latestVersion}
                    </span>
                    {updateInfo.apkSizeBytes > 0 && (
                      <span className="text-[11px] font-bold text-slate-600 tabular-nums shrink-0">
                        {formatBytesMb(updateInfo.apkSizeBytes)}
                      </span>
                    )}
                  </div>
                  {parsedPendingNotes && (
                    <ChangelogList
                      summary={parsedPendingNotes.summary}
                      items={parsedPendingNotes.items}
                    />
                  )}
                </div>

                {downloading && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>Descargando actualización...</span>
                      <span className="tabular-nums">
                        {downloadPct >= 0
                          ? `${downloadPct}%`
                          : formatBytesMb(downloadBytes) || '...'}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--acc-primary)] transition-all duration-150"
                        style={{
                          width: `${downloadPct >= 0 ? downloadPct : 45}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {needsInstallPerm && (
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-3.5 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                        <span className="font-bold">Un último paso:</span> activa{' '}
                        <em>Permitir instalar apps desconocidas</em> para que Finanshin pueda
                        aplicar la actualización automáticamente.
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      <button
                        type="button"
                        onClick={handleGrantPermission}
                        className="w-full py-2.5 rounded-xl bg-amber-600 text-white text-xs font-bold active:scale-[0.99] transition"
                      >
                        1. Activar permiso de instalación
                      </button>
                      <button
                        type="button"
                        onClick={handleRetryCachedInstall}
                        className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold active:scale-[0.99] transition"
                      >
                        2. Instalar actualización descargada
                      </button>
                    </div>
                  </div>
                )}

                {updateError && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                    {updateError}
                  </div>
                )}

                {!needsInstallPerm && (
                  <button
                    type="button"
                    disabled={downloading}
                    onClick={handleDownloadAndInstall}
                    className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-60"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {downloading
                        ? downloadPct >= 0
                          ? `Descargando ${downloadPct}%...`
                          : `Descargando ${formatBytesMb(downloadBytes)}...`
                        : 'Descargar e instalar ahora'}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 p-4 flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                      Tu app está actualizada
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-300/90">
                      {formattedCheckedAt
                        ? `Última comprobación: ${formattedCheckedAt}`
                        : 'No hay actualizaciones pendientes.'}
                    </div>
                  </div>
                </div>

                {/* Qué se actualizó en la versión actual */}
                {latestChangelog && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <Sparkles className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                        Qué se actualizó en v{currentVersion}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500">
                        Actual
                      </span>
                    </div>
                    <ChangelogList
                      summary={latestChangelog.summary}
                      items={latestChangelog.items}
                    />
                  </div>
                )}

                <button
                  type="button"
                  disabled={updateChecking}
                  onClick={() => checkForUpdates(false)}
                  className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition disabled:opacity-60"
                >
                  <RefreshCw className={`w-4 h-4 ${updateChecking ? 'animate-spin' : ''}`} />
                  <span>
                    {updateChecking ? 'Buscando...' : 'Buscar actualizaciones'}
                  </span>
                </button>
              </div>
            )}

            {/* Collapsible Previous Versions History */}
            {previousChangelogs.length > 0 && (
              <div className="pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className="w-full py-2 flex items-center justify-between text-xs font-bold text-slate-600"
                >
                  <span>Ver historial de versiones anteriores</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 transition-transform ${
                      showHistory ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {showHistory && (
                  <div className="space-y-2.5 pt-1.5">
                    {previousChangelogs.map((entry) => (
                      <div
                        key={entry.version}
                        className="rounded-2xl bg-slate-50 border border-slate-200/70 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-slate-900">
                            {entry.title}
                          </span>
                          <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                            v{entry.version}
                          </span>
                        </div>
                        <ChangelogList summary={entry.summary} items={entry.items} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function ChangelogList({
  summary,
  items,
}: {
  summary?: string;
  items: ReleaseBullet[];
}) {
  return (
    <div className="space-y-2">
      {summary && (
        <p className="text-xs text-slate-500 leading-relaxed">{summary}</p>
      )}
      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((item, idx) => (
            <li
              key={`${item.title || 'item'}-${idx}`}
              className="flex items-start gap-2 text-xs leading-snug"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--acc-primary)] mt-1.5 shrink-0" />
              <span className="text-slate-600">
                {item.title && (
                  <span className="font-bold text-slate-900">{item.title}: </span>
                )}
                {item.text}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
