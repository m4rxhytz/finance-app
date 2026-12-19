'use client';

import { Capacitor } from '@capacitor/core';
import {
  decryptBackupPayload,
  encryptBackupPayload,
  type EncryptedBackupEnvelope,
} from '@/lib/crypto-backup';
import { exportBackupJson, importBackupJson } from '@/lib/db';
import { getSupabaseClient, isCloudConfigured } from '@/lib/supabase';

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
}

export interface AdminNotificationRecord {
  id: string;
  title: string;
  body: string;
  kind: 'general' | 'update' | 'alert';
  active: boolean;
  created_at: string;
}

export interface AdminDashboardStats {
  total_users: number;
  active_last_7d: number;
  total_encrypted_backups: number;
  version_breakdown: Array<{ version: string; count: number }>;
  recent_users: Array<{
    display_name: string;
    app_version: string;
    platform: string;
    last_seen_at: string;
  }>;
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
      .select('id, title, message, kind, active, created_at, expires_at')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(5);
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

export async function listAllAnnouncementsAdmin(): Promise<AdminAnnouncementRecord[]> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data, error } = await sb
    .from('admin_announcements')
    .select('id, title, message, kind, active, created_at, expires_at')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as AdminAnnouncementRecord[];
}

export async function createAnnouncementAdmin(input: {
  title: string;
  message: string;
  kind: 'info' | 'update' | 'warning';
}): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) throw new Error('Nube no configurada.');
  const { data: userData } = await sb.auth.getUser();
  const { error } = await sb.from('admin_announcements').insert({
    title: input.title.trim(),
    message: input.message.trim(),
    kind: input.kind,
    active: true,
    created_by: userData.user?.id ?? null,
  });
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
      .select('id, title, body, kind, active, created_at')
      .eq('active', true)
      .order('created_at', { ascending: false })
      .limit(5);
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
    .select('id, title, body, kind, active, created_at')
    .order('created_at', { ascending: false })
    .limit(30);
  if (error) throw new Error(error.message);
  return (data || []) as AdminNotificationRecord[];
}

export async function sendAdminNotificationAdmin(input: {
  title: string;
  body: string;
  kind?: 'general' | 'update' | 'alert';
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
  const { error } = await sb.from('encrypted_backups').upsert(
    {
      user_id: userData.user.id,
      schema_version: 5,
      crypto_version: envelope.crypto_version,
      kdf_iterations: envelope.kdf_iterations,
      salt_b64: envelope.salt_b64,
      iv_b64: envelope.iv_b64,
      ciphertext_b64: envelope.ciphertext_b64,
      checksum_sha256: envelope.checksum_sha256,
      app_version: (appVersion || '6.0').replace(/^v/i, ''),
      updated_at: now,
    },
    { onConflict: 'user_id' }
  );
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
