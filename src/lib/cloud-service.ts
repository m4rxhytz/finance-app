'use client';

import { Capacitor } from '@capacitor/core';
import { isInappropriateFeedback } from '@/lib/content-filter';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  type EncryptedBackupEnvelope,
} from '@/lib/crypto-backup';
import { exportBackupJson, importBackupJson } from '@/lib/db';
import { getSupabaseClient, isCloudConfigured } from '@/lib/supabase';
import type { SupportMethod } from '@/lib/support-config';

export interface CloudUser {
  id: string;
  email: string;
  emailConfirmed: boolean;
}

export interface AdminReleaseRecord {
  id: string;
  version: string;
  title: string;
  notes: string;
  apk_url: string;
  apk_name: string;
  apk_size_bytes: number;
  is_mandatory: boolean;
  is_active: boolean;
  published_at: string;
}

export interface AdminAnnouncementRecord {
  id: string;
  title: string;
  message: string;
  kind: 'info' | 'update' | 'warning';
  active: boolean;
  created_at: string;
  expires_at: string | null;
  target_max_version?: string;
}

export interface AdminNotificationRecord {
  id: string;
  title: string;
  body: string;
  kind: 'general' | 'update' | 'alert';
  active: boolean;
  created_at: string;
  target_max_version?: string;
}

export interface AdminDashboardStats {
  total_users: number;
  beta_testers_count?: number;
  active_last_24h?: number;
  active_last_7d: number;
  active_last_30d?: number;
  total_encrypted_backups: number;
  latest_release_version?: string;
  outdated_users?: number;
  pending_feedback_count?: number;
  flagged_feedback_count?: number;
  daily_signups?: Array<{ day: string; count: number }>;
  last_rates_cron_run?: {
    status: string;
    started_at: string;
    ended_at: string | null;
  } | null;
  version_breakdown: Array<{ version: string; count: number }>;
  recent_users: Array<{
    display_name: string;
    is_beta_tester?: boolean;
    app_version: string;
    platform: string;
    last_seen_at: string;
  }>;
}

export interface RemoteConfigRecord {
  id: string;
  support_goal_title: string;
  support_current_usd: number;
  support_target_usd: number;
  support_methods: SupportMethod[];
  assistant_enabled: boolean;
  assistant_admin_only: boolean;
  min_required_version: string;
  maintenance_mode: boolean;
  maintenance_message: string;
  updated_at?: string;
}

export interface UserFeedbackRecord {
  id: string;
  user_id?: string | null;
  kind: 'bug' | 'suggestion' | 'other';
  title: string;
  message: string;
  contact: string;
  app_version: string;
  platform: string;
  device_info: string;
  status: 'pending' | 'in_progress' | 'resolved';
  admin_note: string;
  is_flagged?: boolean;
  created_at: string;
  resolved_at: string | null;
}

export interface UserNotificationRecord {
  id: string;
  user_id: string;
  feedback_id: string | null;
  title: string;
  body: string;
  kind: string;
  read_at: string | null;
  created_at: string;
}

const REMOTE_CONFIG_CACHE_KEY = 'finance_remote_config_cache';

export function getCachedRemoteConfig(): RemoteConfigRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(REMOTE_CONFIG_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RemoteConfigRecord;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export async function fetchPublicRemoteConfig(): Promise<RemoteConfigRecord | null> {
  const sb = getSupabaseClient();
  if (!sb) return getCachedRemoteConfig();
  try {
    const { data, error } = await sb
      .from('app_remote_config')
      .select(
        'id, support_goal_title, support_current_usd, support_target_usd, support_methods, assistant_enabled, assistant_admin_only, min_required_version, maintenance_mode, maintenance_message, updated_at'
      )
      .eq('id', 'main')
      .maybeSingle();
    if (error || !data) return getCachedRemoteConfig();
    const record: RemoteConfigRecord = {
      id: data.id,
      support_goal_title: data.support_goal_title || 'Publicación en Google Play',
      support_current_usd: Number(data.support_current_usd) || 0,
      support_target_usd: Number(data.support_target_usd) || 25,
      support_methods: Array.isArray(data.support_methods)
        ? (data.support_methods as SupportMethod[])
        : [],
      assistant_enabled: Boolean(data.assistant_enabled),
      assistant_admin_only: Boolean(data.assistant_admin_only),
      min_required_version: String(data.min_required_version || '').trim(),
      maintenance_mode: Boolean(data.maintenance_mode),
      maintenance_message: String(data.maintenance_message || '').trim(),
      updated_at: data.updated_at,
    };
    try {
      window.localStorage.setItem(REMOTE_CONFIG_CACHE_KEY, JSON.stringify(record));
    } catch {
      // ignore storage errors
    }
    return record;
  } catch {
    return getCachedRemoteConfig();
  }
}

export async function updateRemoteConfigAdmin(
  patch: Partial<RemoteConfigRecord>
): Promise<RemoteConfigRecord> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  const payload: Record<string, unknown> = {
    ...patch,
    id: 'main',
    updated_at: new Date().toISOString(),
    updated_by: userData.user?.id ?? null,
  };
  const { data, error } = await sb
    .from('app_remote_config')
    .upsert(payload, { onConflict: 'id' })
    .select(
      'id, support_goal_title, support_current_usd, support_target_usd, support_methods, assistant_enabled, assistant_admin_only, min_required_version, maintenance_mode, maintenance_message, updated_at'
    )
    .single();
  if (error) throw new Error(error.message);
  const record = data as RemoteConfigRecord;
  try {
    window.localStorage.setItem(REMOTE_CONFIG_CACHE_KEY, JSON.stringify(record));
  } catch {
    // ignore
  }
  return record;
}

export async function submitUserFeedback(input: {
  kind: 'bug' | 'suggestion' | 'other';
  title: string;
  message: string;
  contact?: string;
  appVersion?: string;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Servicio en la nube no disponible.');
  const cleanTitle = input.title.trim();
  const cleanMsg = input.message.trim();
  if (cleanTitle.length < 2) throw new Error('Escribe un título breve (mínimo 2 caracteres).');
  if (cleanMsg.length < 5) throw new Error('Describe un poco más el error o sugerencia.');
  if (isInappropriateFeedback(`${cleanTitle} ${cleanMsg}`)) {
    throw new Error(
      'Tu mensaje contiene lenguaje no permitido. Por favor describe el error o sugerencia de forma respetuosa.'
    );
  }
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    throw new Error('Debes iniciar sesión en Cuenta y Nube para enviar un reporte.');
  }
  const platform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
  const deviceInfo =
    typeof navigator !== 'undefined' ? (navigator.userAgent || '').slice(0, 260) : '';
  const { error } = await sb.from('user_feedback').insert({
    kind: input.kind,
    title: cleanTitle.slice(0, 120),
    message: cleanMsg.slice(0, 2000),
    contact: (input.contact || '').trim().slice(0, 120),
    app_version: (input.appVersion || '').replace(/^v/i, '').slice(0, 40),
    platform,
    device_info: deviceInfo,
    status: 'pending',
    admin_note: '',
    user_id: userData.user.id,
  });
  if (error) throw new Error(error.message);
}

export async function listMyFeedback(): Promise<UserFeedbackRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data: userData } = await sb.auth.getUser();
    if (!userData.user) return [];
    const { data, error } = await sb
      .from('user_feedback')
      .select(
        'id, user_id, kind, title, message, contact, app_version, platform, device_info, status, admin_note, created_at, resolved_at'
      )
      .eq('user_id', userData.user.id)
      .order('created_at', { ascending: false })
      .limit(20);
    if (error || !Array.isArray(data)) return [];
    return data as UserFeedbackRecord[];
  } catch {
    return [];
  }
}

export async function fetchUnreadUserNotifications(): Promise<UserNotificationRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data: userData } = await sb.auth.getUser();
    if (!userData.user) return [];
    const { data, error } = await sb
      .from('user_notifications')
      .select('id, user_id, feedback_id, title, body, kind, read_at, created_at')
      .eq('user_id', userData.user.id)
      .is('read_at', null)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error || !Array.isArray(data)) return [];
    return data as UserNotificationRecord[];
  } catch {
    return [];
  }
}

export async function markUserNotificationRead(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    await sb
      .from('user_notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', id);
  } catch {
    // ignore
  }
}

export async function listUserFeedbackAdmin(): Promise<UserFeedbackRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data, error } = await sb
    .from('user_feedback')
    .select(
      'id, user_id, kind, title, message, contact, app_version, platform, device_info, status, admin_note, is_flagged, created_at, resolved_at'
    )
    .order('created_at', { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  return (data ?? []) as UserFeedbackRecord[];
}

export async function updateUserFeedbackAdmin(
  id: string,
  patch: {
    status?: 'pending' | 'in_progress' | 'resolved';
    admin_note?: string;
    is_flagged?: boolean;
  },
  meta?: { userId?: string | null; title?: string; prevStatus?: string }
): Promise<{ notified: boolean }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const body: Record<string, unknown> = { ...patch };
  if (patch.status === 'resolved') {
    body.resolved_at = new Date().toISOString();
  } else if (patch.status) {
    body.resolved_at = null;
  }
  const { error } = await sb.from('user_feedback').update(body).eq('id', id);
  if (error) throw new Error(error.message);

  let notified = false;
  if (
    patch.status === 'resolved' &&
    meta?.prevStatus !== 'resolved' &&
    meta?.userId
  ) {
    const title = '¡Tu reporte está listo!';
    const message = meta.title
      ? `Ya resolvimos tu reporte "${meta.title}". Gracias por ayudarnos a mejorar Finance.`
      : 'Ya resolvimos el reporte que enviaste. Gracias por ayudarnos a mejorar Finance.';
    const { data: inserted } = await sb
      .from('user_notifications')
      .insert({
        user_id: meta.userId,
        feedback_id: id,
        title,
        body: message,
        kind: 'feedback_resolved',
      })
      .select('id')
      .single();
    if (inserted?.id) {
      notified = true;
      try {
        await sb.functions.invoke('send-fcm-push', {
          body: {
            type: 'user',
            userId: meta.userId,
            id: inserted.id,
            title,
            body: message,
          },
        });
      } catch {
        // Non-fatal: in-app/resume notification already queued in user_notifications
      }
    }
  }
  return { notified };
}

export async function deleteUserFeedbackAdmin(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb.from('user_feedback').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function triggerRatesPushAdmin(): Promise<{ ok: boolean; triggered_at: string }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data, error } = await sb.rpc('admin_trigger_rates_push');
  if (error) throw new Error(error.message);
  return data as { ok: boolean; triggered_at: string };
}

export async function checkSupabaseHealthAdmin(): Promise<{ ok: boolean; latencyMs: number }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, latencyMs: 0 };
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  try {
    const { error } = await sb.from('app_remote_config').select('id').eq('id', 'main').maybeSingle();
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return { ok: !error, latencyMs: Math.max(1, Math.round(t1 - t0)) };
  } catch {
    return { ok: false, latencyMs: 0 };
  }
}

export interface CloudBackupMeta {
  exists: boolean;
  updated_at?: string;
  app_version?: string;
  schema_version?: number;
  size_bytes?: number;
}

function mapUser(u: {
  id: string;
  email?: string | null;
  email_confirmed_at?: string | null;
} | null): CloudUser | null {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email || '',
    emailConfirmed: Boolean(u.email_confirmed_at),
  };
}

export { isCloudConfigured };

export async function getCurrentCloudUser(): Promise<CloudUser | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb.auth.getUser();
    if (error) return null;
    return mapUser(data.user);
  } catch {
    return null;
  }
}

export function onCloudAuthStateChange(
  cb: (user: CloudUser | null) => void
): () => void {
  const sb = getSupabaseClient();
  if (!sb) return () => undefined;
  const { data } = sb.auth.onAuthStateChange((_event, session) => {
    cb(mapUser(session?.user ?? null));
  });
  return () => data.subscription.unsubscribe();
}

export async function signUpCloud(
  email: string,
  password: string,
  displayName: string
): Promise<{ user: CloudUser | null; needsEmailConfirmation: boolean }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Servicio en la nube no configurado.');
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Ingresa un correo electrónico válido.');
  }
  if (password.length < 8) {
    throw new Error('La contraseña debe tener al menos 8 caracteres.');
  }

  const { data, error } = await sb.auth.signUp({
    email: cleanEmail,
    password,
    options: {
      emailRedirectTo: 'https://m4rxhytz.github.io/finance-app/',
      data: { display_name: displayName.trim() || 'Finance' },
    },
  });
  if (error) throw new Error(error.message);
  return {
    user: mapUser(data.user),
    needsEmailConfirmation: !data.session,
  };
}

export async function signInCloud(
  email: string,
  password: string
): Promise<CloudUser> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Servicio en la nube no configurado.');
  const { data, error } = await sb.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw new Error(error.message);
  const mapped = mapUser(data.user);
  if (!mapped) throw new Error('No se pudo iniciar sesión.');
  return mapped;
}

export async function signOutCloud(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  await sb.auth.signOut();
}

export async function syncUserProfileHeartbeat(
  displayName: string,
  appVersion: string
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  try {
    const { data } = await sb.auth.getUser();
    if (!data.user) return;
    const now = new Date().toISOString();
    const platform = Capacitor.isNativePlatform() ? Capacitor.getPlatform() : 'web';
    await sb.from('user_profiles').upsert(
      {
        user_id: data.user.id,
        display_name: (displayName || 'Finance').trim().slice(0, 60),
        app_version: (appVersion || '6.0').replace(/^v/i, '').slice(0, 20),
        platform,
        last_seen_at: now,
        updated_at: now,
      },
      { onConflict: 'user_id' }
    );
  } catch {
    // Non-critical offline sync
  }
}

export async function fetchMyBetaStatus(): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const { data: userData } = await sb.auth.getUser();
    if (!userData.user) return false;
    const { data, error } = await sb.rpc('get_my_beta_status');
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function redeemBetaTesterCode(
  code: string
): Promise<{ ok: boolean; error?: string }> {
  const sb = getSupabaseClient();
  if (!sb) return { ok: false, error: 'Servicio en la nube no configurado.' };
  const clean = code.trim();
  if (!clean) return { ok: false, error: 'Ingresa tu código de invitación.' };
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) {
    return {
      ok: false,
      error: 'Inicia sesión en Cuenta y Nube para activar el programa Betatester.',
    };
  }
  const { data, error } = await sb.rpc('redeem_beta_tester_code', {
    p_code: clean,
  });
  if (error) return { ok: false, error: error.message };
  const res = (data ?? {}) as { ok?: boolean; error?: string };
  if (!res.ok) {
    return { ok: false, error: res.error || 'Código de invitación inválido.' };
  }
  return { ok: true };
}

export async function checkIsCloudAdmin(): Promise<boolean> {
  const sb = getSupabaseClient();
  if (!sb) return false;
  try {
    const { data, error } = await sb.rpc('check_is_admin');
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function fetchLatestCloudRelease(): Promise<AdminReleaseRecord | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  try {
    const { data, error } = await sb
      .from('app_releases')
      .select(
        'id, version, title, notes, apk_url, apk_name, apk_size_bytes, is_mandatory, is_active, published_at'
      )
      .eq('is_active', true)
      .order('published_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return data as AdminReleaseRecord;
  } catch {
    return null;
  }
}

export async function fetchActiveAnnouncements(): Promise<AdminAnnouncementRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('admin_announcements')
      .select('id, title, message, kind, active, created_at, expires_at, target_max_version')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error || !Array.isArray(data)) return [];
    const nowMs = Date.now();
    return (data as AdminAnnouncementRecord[]).filter(
      (a) => !a.expires_at || Date.parse(a.expires_at) > nowMs
    );
  } catch {
    return [];
  }
}

export async function fetchAdminDashboardStats(): Promise<AdminDashboardStats> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data, error } = await sb.rpc('admin_get_dashboard_stats');
  if (error) throw new Error(error.message);
  return data as AdminDashboardStats;
}

export async function listAllCloudReleasesAdmin(): Promise<AdminReleaseRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data, error } = await sb
    .from('app_releases')
    .select(
      'id, version, title, notes, apk_url, apk_name, apk_size_bytes, is_mandatory, is_active, published_at'
    )
    .order('published_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminReleaseRecord[];
}

export async function publishCloudReleaseAdmin(input: {
  version: string;
  title: string;
  notes: string;
  apk_url: string;
  apk_name: string;
  apk_size_bytes?: number;
  is_mandatory?: boolean;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  if (!input.apk_url.trim().startsWith('https://')) {
    throw new Error('La URL del APK debe comenzar por https://');
  }
  const { data: userData } = await sb.auth.getUser();
  const { error } = await sb.from('app_releases').insert({
    version: input.version.trim().replace(/^v/i, ''),
    title: input.title.trim(),
    notes: input.notes.trim(),
    apk_url: input.apk_url.trim(),
    apk_name: input.apk_name.trim() || `Finance-v${input.version.trim()}.apk`,
    apk_size_bytes: Math.max(0, Math.round(input.apk_size_bytes || 0)),
    is_mandatory: Boolean(input.is_mandatory),
    is_active: true,
    created_by: userData.user?.id ?? null,
  });
  if (error) throw new Error(error.message);
  try {
    await sb.functions.invoke('send-fcm-push', {
      body: {
        type: 'update',
        version: input.version.trim().replace(/^v/i, ''),
        title: input.title.trim(),
      },
    });
  } catch {
    // Non-critical if FCM secret is not yet configured
  }
}

export async function toggleCloudReleaseActiveAdmin(
  id: string,
  isActive: boolean
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb
    .from('app_releases')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function updateCloudReleaseAdmin(
  id: string,
  patch: {
    version?: string;
    title?: string;
    notes?: string;
    apk_url?: string;
    apk_name?: string;
    is_mandatory?: boolean;
    is_active?: boolean;
  }
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  if (patch.apk_url && !patch.apk_url.trim().startsWith('https://')) {
    throw new Error('La URL del APK debe comenzar por https://');
  }
  const { error } = await sb.from('app_releases').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function listAllAnnouncementsAdmin(): Promise<AdminAnnouncementRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data, error } = await sb
    .from('admin_announcements')
    .select('id, title, message, kind, active, created_at, expires_at, target_max_version')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminAnnouncementRecord[];
}

export async function createAnnouncementAdmin(input: {
  title: string;
  message: string;
  kind: 'info' | 'update' | 'warning';
  expires_at?: string | null;
  target_max_version?: string;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  const { error } = await sb.from('admin_announcements').insert({
    title: input.title.trim(),
    message: input.message.trim(),
    kind: input.kind,
    active: true,
    expires_at: input.expires_at ?? null,
    target_max_version: (input.target_max_version || '').trim().replace(/^v/i, ''),
    created_by: userData.user?.id ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function updateAnnouncementAdmin(
  id: string,
  patch: {
    title?: string;
    message?: string;
    kind?: 'info' | 'update' | 'warning';
    expires_at?: string | null;
    target_max_version?: string;
  }
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb.from('admin_announcements').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function toggleAnnouncementActiveAdmin(
  id: string,
  active: boolean
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb
    .from('admin_announcements')
    .update({ active })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteAnnouncementAdmin(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb.from('admin_announcements').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Admin Push Notifications (delivered in-app + 15-min background check)
export async function fetchActiveAdminNotifications(): Promise<AdminNotificationRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  try {
    const { data, error } = await sb
      .from('admin_notifications')
      .select('id, title, body, kind, active, created_at, target_max_version')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(10);
    if (error || !Array.isArray(data)) return [];
    return data as AdminNotificationRecord[];
  } catch {
    return [];
  }
}

export async function listAllAdminNotificationsAdmin(): Promise<AdminNotificationRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];
  const { data, error } = await sb
    .from('admin_notifications')
    .select('id, title, body, kind, active, created_at, target_max_version')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return (data || []) as AdminNotificationRecord[];
}

export async function sendAdminNotificationAdmin(input: {
  title: string;
  body: string;
  kind?: 'general' | 'update' | 'alert';
  target_max_version?: string;
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  const { data: inserted, error } = await sb
    .from('admin_notifications')
    .insert({
      title: input.title.trim(),
      body: input.body.trim(),
      kind: input.kind || 'general',
      target_max_version: (input.target_max_version || '').trim().replace(/^v/i, ''),
      active: true,
      created_by: userData.user?.id ?? null,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  try {
    await sb.functions.invoke('send-fcm-push', {
      body: {
        type: 'admin',
        id: inserted?.id || `admin-${Date.now()}`,
        title: input.title.trim(),
        body: input.body.trim(),
      },
    });
  } catch {
    // Non-critical if FCM secret is not yet configured
  }
}

export async function toggleAdminNotificationActiveAdmin(
  id: string,
  active: boolean
): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb
    .from('admin_notifications')
    .update({ active })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteAdminNotificationAdmin(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { error } = await sb.from('admin_notifications').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// Phase 2: Zero-Knowledge AES-256-GCM Encrypted Cloud Backups
export async function getCloudBackupMeta(): Promise<CloudBackupMeta> {
  const sb = getSupabaseClient();
  if (!sb) return { exists: false };
  try {
    const { data: userData } = await sb.auth.getUser();
    if (!userData.user) return { exists: false };
    const { data, error } = await sb
      .from('encrypted_backups')
      .select('updated_at, app_version, schema_version, ciphertext_b64')
      .eq('user_id', userData.user.id)
      .maybeSingle();
    if (error || !data) return { exists: false };
    return {
      exists: true,
      updated_at: data.updated_at,
      app_version: data.app_version,
      schema_version: data.schema_version,
      size_bytes: Math.round(((data.ciphertext_b64?.length || 0) * 3) / 4),
    };
  } catch {
    return { exists: false };
  }
}

export async function uploadEncryptedCloudBackup(
  passphrase: string,
  appVersion: string
): Promise<{ updatedAt: string; sizeBytes: number }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) throw new Error('Debes iniciar sesión primero.');

  const plaintextJson = await exportBackupJson();
  const envelope = await encryptBackupPayload(plaintextJson, passphrase);
  if (envelope.ciphertext_b64.length > 8_000_000) {
    throw new Error('Tu respaldo supera el límite máximo permitido (6 MB).');
  }

  const now = new Date().toISOString();
  // Always remove any previous cloud backup before saving the new one
  await sb.from('encrypted_backups').delete().eq('user_id', userData.user.id);
  const { error } = await sb.from('encrypted_backups').insert({
    user_id: userData.user.id,
    schema_version: 6,
    crypto_version: envelope.crypto_version,
    kdf_iterations: envelope.kdf_iterations,
    salt_b64: envelope.salt_b64,
    iv_b64: envelope.iv_b64,
    ciphertext_b64: envelope.ciphertext_b64,
    checksum_sha256: envelope.checksum_sha256,
    app_version: (appVersion || '8.0').replace(/^v/i, ''),
    updated_at: now,
  });
  if (error) throw new Error(error.message);

  return {
    updatedAt: now,
    sizeBytes: Math.round((envelope.ciphertext_b64.length * 3) / 4),
  };
}

export async function restoreEncryptedCloudBackup(
  passphrase: string
): Promise<{ accounts: number; categories: number; transactions: number }> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) throw new Error('Debes iniciar sesión primero.');

  const { data, error } = await sb
    .from('encrypted_backups')
    .select(
      'crypto_version, kdf_iterations, salt_b64, iv_b64, ciphertext_b64, checksum_sha256'
    )
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error('No hay ningún respaldo cifrado guardado en tu cuenta.');

  const plaintextJson = await decryptBackupPayload(
    data as EncryptedBackupEnvelope,
    passphrase
  );
  return await importBackupJson(plaintextJson);
}

export async function deleteEncryptedCloudBackup(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) throw new Error('Debes iniciar sesión primero.');
  const { error } = await sb
    .from('encrypted_backups')
    .delete()
    .eq('user_id', userData.user.id);
  if (error) throw new Error(error.message);
}

export async function deleteMyCloudAccount(): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) throw new Error('Debes iniciar sesión primero.');
  const { error } = await sb.rpc('delete_my_account');
  if (error) throw new Error(error.message);
  await sb.auth.signOut({ scope: 'local' });
}
