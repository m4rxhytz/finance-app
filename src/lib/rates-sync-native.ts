'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeRateSnapshot {
  hasData: boolean;
  bcvUsd: number;
  bcvEur: number;
  usdtBinance: number;
  usdtBybit: number;
  paralelo: number;
  brechaPct: number;
  updatedAt: string;
}

export interface NativeSyncNowResult {
  notified: boolean;
  fetchedLive: boolean;
  bcvUsd: number;
  bcvEur: number;
  usdtBinance: number;
  usdtBybit: number;
  paralelo: number;
  brechaPct: number;
  updatedAt: string;
}

interface RatesNotifyNative {
  configureSync(opts: { enabled: boolean }): Promise<{ configured: boolean; enabled: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean; requested: boolean }>;
  getLastSyncedRates(): Promise<NativeRateSnapshot>;
  syncNowAndNotify(): Promise<NativeSyncNowResult>;
  openBatteryOptimizationSettings(): Promise<{ opened: boolean }>;
}

const RatesNotify = registerPlugin<RatesNotifyNative>('RatesNotify');

function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function configureNativeRatesSync(enabled: boolean): Promise<void> {
  if (!isAndroidNative()) return;
  try {
    await RatesNotify.configureSync({ enabled });
  } catch {
    // Ignore on unsupported environments
  }
}

export async function requestNativeNotificationPermission(): Promise<{
  granted: boolean;
  requested: boolean;
}> {
  if (!isAndroidNative()) return { granted: true, requested: false };
  try {
    return await RatesNotify.requestNotificationPermission();
  } catch {
    return { granted: false, requested: false };
  }
}

export async function getNativeCachedRates(): Promise<NativeRateSnapshot | null> {
  if (!isAndroidNative()) return null;
  try {
    const snap = await RatesNotify.getLastSyncedRates();
    return snap?.hasData ? snap : null;
  } catch {
    return null;
  }
}

export async function syncNowAndNotifyNative(): Promise<NativeSyncNowResult | null> {
  if (!isAndroidNative()) return null;
  return await RatesNotify.syncNowAndNotify();
}

export async function openBatteryOptimizationSettingsNative(): Promise<boolean> {
  if (!isAndroidNative()) return false;
  try {
    const res = await RatesNotify.openBatteryOptimizationSettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}
