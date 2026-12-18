'use client';

import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export const GITHUB_REPO = 'm4rxhytz/finance-app';
const FALLBACK_VERSION = '3.0';

export interface DownloadProgressEvent {
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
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
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (data: DownloadProgressEvent) => void
  ): Promise<PluginListenerHandle>;
}

const AppUpdater = registerPlugin<AppUpdaterNative>('AppUpdater');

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
  assets?: GithubReleaseAsset[];
}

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
      return { versionName: FALLBACK_VERSION, versionCode: 2 };
    }
  }
  return { versionName: FALLBACK_VERSION, versionCode: 2 };
}

export async function checkForAppUpdate(): Promise<UpdateCheckResult> {
  const installed = await getInstalledAppVersion();
  const currentVersion = (installed.versionName || FALLBACK_VERSION).replace(/^v/i, '');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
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
    const data = (await res.json()) as GithubReleaseResponse;
    const rawTag = data.tag_name || currentVersion;
    const latestVersion = rawTag.replace(/^v/i, '');
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const apkAsset =
      assets.find((a) => a.name && /^finance.*\.apk$/i.test(a.name)) ||
      assets.find((a) => a.name && /\.apk$/i.test(a.name));

    const hasUpdate = Boolean(
      apkAsset?.browser_download_url && compareSemver(latestVersion, currentVersion) > 0
    );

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
