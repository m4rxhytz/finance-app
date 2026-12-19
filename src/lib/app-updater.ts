'use client';

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const GITHUB_REPO = 'm4rxhytz/finance-app';
const FALLBACK_VERSION = '5.0';

export interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
}

export interface InstallStatusEvent {
  status: 'success' | 'cancelled' | 'failed';
  code: number;
  message: string;
}

interface AppUpdaterNative {
  getInstalledVersion(): Promise<{ versionName: string; versionCode: number }>;
  canRequestPackageInstalls(): Promise<{ allowed: boolean }>;
  openInstallPermissionSettings(): Promise<{ opened: boolean }>;
  downloadAndInstallApk(opts: {
    url: string;
    filename: string;
  }): Promise<{ status: 'installing' | 'needs_permission'; filename: string; sizeBytes: number }>;
  installCachedApk(opts: {
    filename: string;
  }): Promise<{ status: 'installing' | 'needs_permission'; filename: string }>;
  saveCachedApkToDownloads(opts: {
    filename: string;
  }): Promise<{ saved: boolean; path: string }>;
  notifyUpdateAvailable(opts: {
    latestVersion: string;
    releaseTitle?: string;
  }): Promise<{ notified: boolean }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'installStatus',
    listenerFunc: (data: InstallStatusEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterNative>('AppUpdater');

export interface ReleaseBullet {
  title?: string;
  text: string;
}

export interface ReleaseChangelogEntry {
  version: string;
  title: string;
  publishedAt: string;
  summary: string;
  items: ReleaseBullet[];
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseTitle: string;
  releaseNotes: string;
  publishedAt: string;
  apkUrl: string;
  apkName: string;
  apkSizeBytes: number;
  releaseUrl: string;
  checkedAt: string;
  changelog: ReleaseChangelogEntry[];
}

interface GithubReleaseAsset {
  name?: string;
  browser_download_url?: string;
  size?: number;
}

interface GithubReleaseResponse {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GithubReleaseAsset[];
}

function stripInlineMarkdown(s: string): string {
  return s
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

export function parseReleaseNotes(raw: string): { summary: string; items: ReleaseBullet[] } {
  const lines = (raw || '').replace(/\r\n/g, '\n').split('\n');
  const summaryLines: string[] = [];
  const items: ReleaseBullet[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^#{1,6}\s+/.test(line)) {
      if (items.length === 0) {
        summaryLines.push(stripInlineMarkdown(line.replace(/^#{1,6}\s+/, '')));
      }
      continue;
    }
    const bulletMatch = line.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      const cleaned = stripInlineMarkdown(bulletMatch[1]);
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 0 && colonIdx <= 48 && colonIdx < cleaned.length - 1) {
        items.push({
          title: cleaned.slice(0, colonIdx).trim(),
          text: cleaned.slice(colonIdx + 1).trim(),
        });
      } else {
        items.push({ text: cleaned });
      }
    } else if (items.length === 0) {
      summaryLines.push(stripInlineMarkdown(line));
    }
  }

  return {
    summary: summaryLines.join(' ').trim(),
    items,
  };
}

export const LOCAL_CHANGELOG_FALLBACK: ReleaseChangelogEntry[] = [
  {
    version: '5.0.0',
    title: 'Finance v5.0',
    publishedAt: '',
    summary: 'Balances extra de criptomonedas, actualización cada 10 min, arreglo para Honor MagicOS y notificaciones reales en segundo plano.',
    items: [
      {
        title: 'Agregar más balances',
        text: 'En Mis balances puedes agregar EUR y criptomonedas (BTC, ETH, SOL, BNB, USDC, XRP, TRX, TON, LTC, DOGE), registrar saldo indicando la cuenta o billetera y alternar el equivalente entre USD y Bs.',
      },
      {
        title: 'Criptos cada 10 minutos (sin notificaciones)',
        text: 'Las tasas de criptomonedas se actualizan en silencio cada 10 minutos mientras usas la app; las notificaciones de tasas siguen mostrando únicamente USD, EUR y USDT.',
      },
      {
        title: 'Instalación corregida en Honor / MagicOS',
        text: 'El actualizador ahora usa PackageInstaller.Session nativo y añade opción para guardar el APK en Descargas/Finance si algún dispositivo bloquea la instalación interna.',
      },
      {
        title: 'Notificaciones sin abrir la app',
        text: 'Se agregó AlarmManager con setAndAllowWhileIdle y reinicio automático al encender el teléfono para recibir tanto tasas cada 6 h como avisos de nuevas versiones sin entrar a la app.',
      },
    ],
  },
  {
    version: '4.5.0',
    title: 'Finance v4.5',
    publishedAt: '',
    summary: 'Monedas editables en Mi balance, logos oficiales de criptomonedas y variación en vivo.',
    items: [
      {
        title: 'Editor de monedas del balance',
        text: 'Desde Ajustes > Monedas del balance o Inicio > Ajustes > Monedas puedes quitar Bs, USD, EUR o USDT, reordenarlos y agregar criptomonedas populares.',
      },
      {
        title: 'Logos oficiales de criptomonedas',
        text: 'Incluye los logos oficiales locales de USDT, BTC, ETH, SOL, BNB, USDC, XRP, TRX, TON, LTC y DOGE.',
      },
      {
        title: 'Precios en vivo y variación Subió / Bajó',
        text: 'Muestra el precio actualizado y si subió o bajó tanto en divisas (USD, EUR, USDT) como en criptomonedas desde Binance y CoinGecko.',
      },
      {
        title: 'Notificaciones limpias',
        text: 'Las notificaciones automáticas de tasas cada 6 horas siguen mostrando únicamente USD, EUR y USDT, sin criptomonedas adicionales.',
      },
    ],
  },
  {
    version: '4.1.0',
    title: 'Finance v4.1',
    publishedAt: '',
    summary: 'Notificaciones automáticas cuando hay nuevas versiones disponibles.',
    items: [
      {
        title: 'Notificaciones de nuevas actualizaciones',
        text: 'Ahora recibirás una notificación automática cuando salga una nueva versión de Finance (sin avisos repetidos para la misma versión).',
      },
    ],
  },
  {
    version: '4.0.0',
    title: 'Finance v4.0',
    publishedAt: '',
    summary: 'Instalación más rápida en teléfonos, historial de novedades y mejoras en Ingresos, Egresos y Cuentas.',
    items: [
      {
        title: 'Instalación mucho más rápida',
        text: 'Se eliminó la librería pesada WorkManager y permisos innecesarios de segundo plano, reemplazándola por el programador nativo de Android para evitar bloqueos al instalar.',
      },
      {
        title: 'Detalle de novedades en Actualizaciones',
        text: 'Ahora puedes ver exactamente qué se agregó y corrigió en la versión nueva y consultar el historial de versiones anteriores.',
      },
      {
        title: 'Botón rápido en Ingresos y Egresos',
        text: 'Se agregó el botón "Agregar ingreso" y "Agregar egreso" directamente dentro de cada pestaña.',
      },
      {
        title: 'Cuentas iniciales limpias',
        text: 'Se quitó Banesco como cuenta predeterminada; ahora inicias solo con Efectivo (USD) y Efectivo (Bs).',
      },
    ],
  },
  {
    version: '3.0.0',
    title: 'Finance v3.0',
    publishedAt: '',
    summary: 'Sincronización de tasas en segundo plano y detalle de novedades.',
    items: [
      {
        title: 'Tasas cada 6 horas',
        text: 'Actualiza Dólar BCV, Euro BCV, USDT Binance y Paralelo en segundo plano conservando siempre el último dato válido.',
      },
      {
        title: 'Notificación nativa',
        text: 'Aviso cada 6 horas "Finance: tasa actualizada" con Euro, Dólar y USDT (activable en Ajustes > Notificaciones).',
      },
      {
        title: 'Qué se actualizó',
        text: 'El panel de Actualizaciones ahora muestra de forma limpia los cambios, mejoras y correcciones de cada versión.',
      },
    ],
  },
  {
    version: '2.0.0',
    title: 'Finance v2.0',
    publishedAt: '',
    summary: 'Actualizador integrado y correcciones clave de interfaz.',
    items: [
      {
        title: 'Actualizador en Menú',
        text: 'Comprueba, descarga e instala nuevas versiones sin entrar a GitHub.',
      },
      {
        title: 'Semicírculo en Cuentas',
        text: 'Separación fija de 6 px entre segmentos para evitar solapamientos.',
      },
      {
        title: 'Botón Atrás en Android',
        text: 'Vuelve a la pantalla anterior o cierra modales antes de salir de la app.',
      },
      {
        title: 'Modo claro bloqueado',
        text: 'Se mantiene siempre en tema claro sin importar el ajuste del teléfono.',
      },
      {
        title: 'Bs y USDT en Inicio',
        text: 'Selector Bs antes de USD en Mi balance y tarjeta de USDT en Mis balances.',
      },
      {
        title: 'Asistente',
        text: 'Pantalla limpia de Próximamente hasta su próxima actualización.',
      },
    ],
  },
  {
    version: '1.0.0',
    title: 'Finance v1.0',
    publishedAt: '',
    summary: 'Primera versión oficial optimizada para Android.',
    items: [
      {
        title: 'APK optimizada',
        text: 'Compilación con R8 (2.80 MB), sin QUERY_ALL_PACKAGES y paquete limpio com.financeve.app.',
      },
      {
        title: 'Perfil y niveles',
        text: 'Foto circular, nombre editable desde el menú de tres puntos y rasgos progresivos por movimientos.',
      },
      {
        title: 'Alertas estilizadas',
        text: 'Todas las ventanas emergentes, confirmaciones y hojas inferiores unificadas.',
      },
    ],
  },
];

function parseSemverParts(raw: string): [number, number, number] {
  const cleaned = (raw || '').trim().replace(/^v/i, '').split(/[-+]/)[0];
  const nums = cleaned
    .split('.')
    .map((p) => Number.parseInt(p, 10))
    .map((n) => (Number.isFinite(n) && n >= 0 ? n : 0));
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0];
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

export function formatBytesMb(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function getInstalledAppVersion(): Promise<{
  versionName: string;
  versionCode: number;
}> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    try {
      return await AppUpdater.getInstalledVersion();
    } catch {
      return { versionName: FALLBACK_VERSION, versionCode: 7 };
    }
  }
  return { versionName: FALLBACK_VERSION, versionCode: 7 };
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const installed = await getInstalledAppVersion();
  const currentVersion = (installed.versionName || FALLBACK_VERSION).replace(/^v/i, '');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=10`,
      {
        cache: 'no-store',
        signal: controller.signal,
        headers: {
          Accept: 'application/vnd.github+json',
        },
      }
    );
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const list = (await res.json()) as GithubReleaseResponse[];
    const stable = (Array.isArray(list) ? list : []).filter(
      (r) => !r.draft && !r.prerelease
    );
    const data = stable[0] || list[0];
    if (!data) {
      throw new Error('No hay releases publicadas.');
    }

    const rawTag = data.tag_name || currentVersion;
    const latestVersion = rawTag.replace(/^v/i, '');
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset =
      assets.find((a) => a.name && /^finance.*\.apk$/i.test(a.name)) ||
      assets.find((a) => a.name && /\.apk$/i.test(a.name));

    const hasUpdate = Boolean(
      apkAsset?.browser_download_url && compareSemver(latestVersion, currentVersion) > 0
    );

    if (hasUpdate && Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
      AppUpdater.notifyUpdateAvailable({
        latestVersion,
        releaseTitle: data.name || `Finance v${latestVersion}`,
      }).catch(() => undefined);
    }

    const parsedChangelog: ReleaseChangelogEntry[] = stable.map((rel) => {
      const ver = (rel.tag_name || '').replace(/^v/i, '');
      const parsed = parseReleaseNotes(rel.body || '');
      return {
        version: ver,
        title: rel.name || `Finance v${ver}`,
        publishedAt: rel.published_at || '',
        summary: parsed.summary,
        items: parsed.items,
      };
    });

    return {
      currentVersion,
      latestVersion,
      hasUpdate,
      releaseTitle: data.name || `Finance v${latestVersion}`,
      releaseNotes: (data.body || '').trim(),
      publishedAt: data.published_at || '',
      apkUrl: apkAsset?.browser_download_url || '',
      apkName: apkAsset?.name || `Finance-v${latestVersion}.apk`,
      apkSizeBytes: apkAsset?.size || 0,
      releaseUrl: data.html_url || `https://github.com/${GITHUB_REPO}/releases/latest`,
      checkedAt: new Date().toISOString(),
      changelog: parsedChangelog.length > 0 ? parsedChangelog : LOCAL_CHANGELOG_FALLBACK,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function downloadAndInstallUpdate(
  apkUrl: string,
  apkName: string,
  onProgress?: (ev: DownloadProgressEvent) => void
): Promise<{ status: 'installing' | 'needs_permission' | 'browser'; filename: string }> {
  if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')) {
    if (typeof window !== 'undefined' && apkUrl) {
      window.open(apkUrl, '_blank', 'noopener,noreferrer');
    }
    return { status: 'browser', filename: apkName };
  }

  let handle: PluginListenerHandle | null = null;
  try {
    if (onProgress) {
      handle = await AppUpdater.addListener('downloadProgress', onProgress);
    }
    const res = await AppUpdater.downloadAndInstallApk({
      url: apkUrl,
      filename: apkName,
    });
    return { status: res.status, filename: res.filename };
  } finally {
    if (handle) {
      await handle.remove().catch(() => undefined);
    }
  }
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    await AppUpdater.openInstallPermissionSettings();
  }
}

export async function installCachedUpdate(
  apkName: string
): Promise<{ status: 'installing' | 'needs_permission' }> {
  const res = await AppUpdater.installCachedApk({ filename: apkName });
  return { status: res.status };
}

export async function saveCachedUpdateToDownloads(
  apkName: string
): Promise<{ saved: boolean; path: string }> {
  return await AppUpdater.saveCachedApkToDownloads({ filename: apkName });
}

export async function listenInstallStatus(
  handler: (ev: InstallStatusEvent) => void
): Promise<PluginListenerHandle | null> {
  if (!(Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android')) {
    return null;
  }
  try {
    return await AppUpdater.addListener('installStatus', handler);
  } catch {
    return null;
  }
}
