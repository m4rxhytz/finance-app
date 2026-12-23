'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Bell,
  BellRing,
  ChevronLeft,
  Download,
  Heart,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Send,
  Shield,
  Sliders,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect } from '@/components/StyledSelect';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import {
  checkSupabaseHealthAdmin,
  createAnnouncementAdmin,
  deleteAdminNotificationAdmin,
  deleteAnnouncementAdmin,
  deleteUserFeedbackAdmin,
  fetchAdminDashboardStats,
  fetchPublicRemoteConfig,
  listAllAdminNotificationsAdmin,
  listAllAnnouncementsAdmin,
  listAllCloudReleasesAdmin,
  listUserFeedbackAdmin,
  publishCloudReleaseAdmin,
  sendAdminNotificationAdmin,
  toggleAdminNotificationActiveAdmin,
  toggleAnnouncementActiveAdmin,
  toggleCloudReleaseActiveAdmin,
  triggerRatesPushAdmin,
  updateAnnouncementAdmin,
  updateCloudReleaseAdmin,
  updateRemoteConfigAdmin,
  updateUserFeedbackAdmin,
  type AdminAnnouncementRecord,
  type AdminDashboardStats,
  type AdminNotificationRecord,
  type AdminReleaseRecord,
  type RemoteConfigRecord,
  type UserFeedbackRecord,
} from '@/lib/cloud-service';
import { isInappropriateFeedback } from '@/lib/content-filter';
import { fetchLiveRatesClient } from '@/lib/rates';
import { notifyAdminMessageNative } from '@/lib/rates-sync-native';
import { SUPPORT_CONFIG, type SupportMethod } from '@/lib/support-config';

type AdminTab =
  | 'resumen'
  | 'reportes'
  | 'apoyo'
  | 'sistema'
  | 'versiones'
  | 'avisos'
  | 'notificaciones';

function computeExpiresIso(choice: string): string | null {
  const now = Date.now();
  if (choice === '24h') return new Date(now + 24 * 60 * 60 * 1000).toISOString();
  if (choice === '3d') return new Date(now + 3 * 24 * 60 * 60 * 1000).toISOString();
  if (choice === '7d') return new Date(now + 7 * 24 * 60 * 60 * 1000).toISOString();
  if (choice === '30d') return new Date(now + 30 * 24 * 60 * 60 * 1000).toISOString();
  return null;
}

export default function AdminPage() {
  const router = useRouter();
  const { cloudUser, isCloudAdmin, refreshAnnouncements, refreshRemoteConfig } = useApp();

  const [tab, setTab] = useState<AdminTab>('resumen');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [releases, setReleases] = useState<AdminReleaseRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncementRecord[]>([]);
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>([]);
  const [feedback, setFeedback] = useState<UserFeedbackRecord[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState<'all' | 'pending' | 'in_progress' | 'resolved'>('all');
  const [hideFlagged, setHideFlagged] = useState(true);
  const [feedbackNotes, setFeedbackNotes] = useState<Record<string, string>>({});

  // Remote config state (Apoyo + Sistema)
  const [remoteCfg, setRemoteCfg] = useState<RemoteConfigRecord | null>(null);
  const [goalTitle, setGoalTitle] = useState(SUPPORT_CONFIG.goal.title);
  const [goalCurrent, setGoalCurrent] = useState(String(SUPPORT_CONFIG.goal.currentUsd));
  const [goalTarget, setGoalTarget] = useState(String(SUPPORT_CONFIG.goal.targetUsd));
  const [supportMethods, setSupportMethods] = useState<SupportMethod[]>(SUPPORT_CONFIG.methods);
  const [savingSupport, setSavingSupport] = useState(false);

  const [assistantEnabled, setAssistantEnabled] = useState(false);
  const [assistantAdminOnly, setAssistantAdminOnly] = useState(true);
  const [minVersion, setMinVersion] = useState('');
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceMsg, setMaintenanceMsg] = useState('');
  const [savingSystem, setSavingSystem] = useState(false);

  // Health check state
  const [healthBusy, setHealthBusy] = useState(false);
  const [sbHealth, setSbHealth] = useState<{ ok: boolean; latencyMs: number } | null>(null);
  const [ratesHealth, setRatesHealth] = useState<{
    ok: boolean;
    usd: number;
    eur: number;
    usdt: number;
    btc?: number;
  } | null>(null);
  const [pushingRates, setPushingRates] = useState(false);

  // Release form (+ edit mode)
  const [editingReleaseId, setEditingReleaseId] = useState<string | null>(null);
  const [relVersion, setRelVersion] = useState('');
  const [relTitle, setRelTitle] = useState('');
  const [relUrl, setRelUrl] = useState('');
  const [relName, setRelName] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relMandatory, setRelMandatory] = useState(false);

  // Announcement form (+ edit mode + expiration + targeting)
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annKind, setAnnKind] = useState<'info' | 'update' | 'warning'>('info');
  const [annExpiry, setAnnExpiry] = useState('none');
  const [annTargetVer, setAnnTargetVer] = useState('');

  // Push Notification form (+ targeting)
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifKind, setNotifKind] = useState<'general' | 'update' | 'alert'>('general');
  const [notifTargetVer, setNotifTargetVer] = useState('');
  const [notifBusy, setNotifBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isCloudAdmin) return;
    setLoading(true);
    try {
      const [s, r, a, n, fb, cfg] = await Promise.all([
        fetchAdminDashboardStats(),
        listAllCloudReleasesAdmin(),
        listAllAnnouncementsAdmin(),
        listAllAdminNotificationsAdmin(),
        listUserFeedbackAdmin(),
        fetchPublicRemoteConfig(),
      ]);
      setStats(s);
      setReleases(r);
      setAnnouncements(a);
      setNotifications(n);
      setFeedback(fb);
      const noteMap: Record<string, string> = {};
      for (const item of fb) noteMap[item.id] = item.admin_note || '';
      setFeedbackNotes(noteMap);
      if (cfg) {
        setRemoteCfg(cfg);
        setGoalTitle(cfg.support_goal_title || SUPPORT_CONFIG.goal.title);
        setGoalCurrent(String(cfg.support_current_usd ?? 0));
        setGoalTarget(String(cfg.support_target_usd ?? 25));
        setSupportMethods(
          Array.isArray(cfg.support_methods) && cfg.support_methods.length > 0
            ? cfg.support_methods
            : SUPPORT_CONFIG.methods
        );
        setAssistantEnabled(Boolean(cfg.assistant_enabled));
        setAssistantAdminOnly(Boolean(cfg.assistant_admin_only));
        setMinVersion(cfg.min_required_version || '');
        setMaintenanceMode(Boolean(cfg.maintenance_mode));
        setMaintenanceMsg(cfg.maintenance_message || '');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Error cargando datos de administrador.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  }, [isCloudAdmin]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const flaggedCount = useMemo(
    () =>
      feedback.filter(
        (f) => f.is_flagged || isInappropriateFeedback(`${f.title} ${f.message}`)
      ).length,
    [feedback]
  );

  const pendingFeedbackCount = useMemo(
    () =>
      feedback.filter(
        (f) =>
          f.status === 'pending' &&
          !f.is_flagged &&
          !isInappropriateFeedback(`${f.title} ${f.message}`)
      ).length,
    [feedback]
  );

  const filteredFeedback = useMemo(() => {
    return feedback.filter((f) => {
      const flagged = Boolean(
        f.is_flagged || isInappropriateFeedback(`${f.title} ${f.message}`)
      );
      if (hideFlagged && flagged) return false;
      if (feedbackFilter === 'all') return true;
      return f.status === feedbackFilter;
    });
  }, [feedback, feedbackFilter, hideFlagged]);

  const dailySignups = stats?.daily_signups ?? [];
  const maxSignup = useMemo(
    () => Math.max(1, ...dailySignups.map((d) => d.count)),
    [dailySignups]
  );

  if (!cloudUser || !isCloudAdmin) {
    return (
      <div className="px-4 pt-6 pb-24 space-y-5">
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-zinc-200"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">Administrador</h1>
          <div className="w-10" />
        </header>

        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-8 text-center space-y-3">
          <span className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-300 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </span>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Acceso restringido</h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            Este panel solo está disponible para el administrador autorizado en la nube.
          </p>
          <Link
            href="/cuenta-nube"
            className="inline-block px-5 py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
          >
            Ir a Cuenta y Nube
          </Link>
        </div>
      </div>
    );
  }

  const handleSaveSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSupport(true);
    try {
      const updated = await updateRemoteConfigAdmin({
        support_goal_title: goalTitle.trim() || 'Publicación en Google Play',
        support_current_usd: Math.max(0, Number.parseFloat(goalCurrent) || 0),
        support_target_usd: Math.max(1, Number.parseFloat(goalTarget) || 25),
        support_methods: supportMethods.map((m, idx) => ({
          ...m,
          id: m.id.trim() || `method-${idx + 1}`,
          title: m.title.trim() || 'Método',
          subtitle: m.subtitle.trim(),
          badge: m.badge.trim() || (m.kind === 'link' ? 'Web' : 'Cripto'),
          value: m.value.trim(),
        })),
      });
      setRemoteCfg(updated);
      await refreshRemoteConfig();
      showToast('Apoya al creador actualizado en vivo', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando apoyo.', 'error');
    } finally {
      setSavingSupport(false);
    }
  };

  const handleSaveSystem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSystem(true);
    try {
      const updated = await updateRemoteConfigAdmin({
        assistant_enabled: assistantEnabled,
        assistant_admin_only: assistantAdminOnly,
        min_required_version: minVersion.trim().replace(/^v/i, ''),
        maintenance_mode: maintenanceMode,
        maintenance_message: maintenanceMsg.trim(),
      });
      setRemoteCfg(updated);
      await refreshRemoteConfig();
      showToast('Configuración remota guardada', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando configuración.', 'error');
    } finally {
      setSavingSystem(false);
    }
  };

  const handleCheckHealth = async () => {
    setHealthBusy(true);
    try {
      const [sb, rates] = await Promise.all([
        checkSupabaseHealthAdmin(),
        fetchLiveRatesClient().catch(() => null),
      ]);
      setSbHealth(sb);
      if (rates && !rates.isFallback) {
        setRatesHealth({
          ok: true,
          usd: rates.bcvUsd,
          eur: rates.bcvEur,
          usdt: rates.usdtBinance,
          btc: rates.cryptoPrices?.BTC?.priceUsd,
        });
      } else {
        setRatesHealth({
          ok: false,
          usd: rates?.bcvUsd || 0,
          eur: rates?.bcvEur || 0,
          usdt: rates?.usdtBinance || 0,
        });
      }
      showToast('Comprobación de salud completada', 'success');
    } finally {
      setHealthBusy(false);
    }
  };

  const handleTriggerRatesPush = async () => {
    const ok = await confirmDialog({
      title: '¿Disparar push de tasas ahora?',
      message: 'Se enviará la notificación de tasas (USD, EUR y USDT) a todos los dispositivos suscritos.',
      confirmText: 'Enviar ahora',
      cancelText: 'Cancelar',
      tone: 'warning',
    });
    if (!ok) return;
    setPushingRates(true);
    try {
      await triggerRatesPushAdmin();
      showToast('Push de tasas disparado correctamente', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error disparando push.', 'error');
    } finally {
      setPushingRates(false);
    }
  };

  const resetReleaseForm = () => {
    setEditingReleaseId(null);
    setRelVersion('');
    setRelTitle('');
    setRelUrl('');
    setRelName('');
    setRelNotes('');
    setRelMandatory(false);
  };

  const handlePublishOrUpdateRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingReleaseId) {
        await updateCloudReleaseAdmin(editingReleaseId, {
          version: relVersion.trim().replace(/^v/i, ''),
          title: relTitle.trim() || `Finanshin v${relVersion.trim()}`,
          apk_url: relUrl.trim(),
          apk_name: relName.trim() || `Finanshin-v${relVersion.trim()}.apk`,
          notes: relNotes.trim(),
          is_mandatory: relMandatory,
        });
        showToast('Versión actualizada', 'success');
      } else {
        await publishCloudReleaseAdmin({
          version: relVersion,
          title: relTitle || `Finanshin v${relVersion}`,
          apk_url: relUrl,
          apk_name: relName || `Finanshin-v${relVersion}.apk`,
          notes: relNotes,
          is_mandatory: relMandatory,
        });
        showToast('Versión publicada en la nube', 'success');
      }
      resetReleaseForm();
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando versión.', 'error');
    }
  };

  const resetAnnForm = () => {
    setEditingAnnId(null);
    setAnnTitle('');
    setAnnMsg('');
    setAnnKind('info');
    setAnnExpiry('none');
    setAnnTargetVer('');
  };

  const handleCreateOrUpdateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const expires_at = computeExpiresIso(annExpiry);
      const target_max_version = annTargetVer.trim().replace(/^v/i, '');
      if (editingAnnId) {
        await updateAnnouncementAdmin(editingAnnId, {
          title: annTitle.trim(),
          message: annMsg.trim(),
          kind: annKind,
          expires_at: annExpiry === 'keep' ? undefined : expires_at,
          target_max_version,
        });
        showToast('Aviso actualizado', 'success');
      } else {
        await createAnnouncementAdmin({
          title: annTitle,
          message: annMsg,
          kind: annKind,
          expires_at,
          target_max_version,
        });
        showToast('Aviso publicado para todos', 'success');
      }
      resetAnnForm();
      await Promise.all([loadAll(), refreshAnnouncements()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error guardando aviso.', 'error');
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifBody.trim()) return;
    setNotifBusy(true);
    try {
      await sendAdminNotificationAdmin({
        title: notifTitle,
        body: notifBody,
        kind: notifKind,
        target_max_version: notifTargetVer.trim().replace(/^v/i, ''),
      });
      await notifyAdminMessageNative({
        id: `preview-${Date.now()}`,
        title: notifTitle.trim(),
        body: notifBody.trim(),
        force: true,
      });
      setNotifTitle('');
      setNotifBody('');
      setNotifTargetVer('');
      showToast('Notificación enviada a los usuarios', 'success');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error enviando notificación.', 'error');
    } finally {
      setNotifBusy(false);
    }
  };

  const handlePreviewNotification = async () => {
    const title = notifTitle.trim() || 'Prueba de Finanshin';
    const body = notifBody.trim() || 'Así se verá tu notificación en el teléfono de los usuarios.';
    const ok = await notifyAdminMessageNative({
      id: `preview-${Date.now()}`,
      title,
      body,
      force: true,
    });
    if (ok) {
      showToast('Notificación de prueba enviada a este teléfono', 'success');
    } else {
      showToast('Activa el permiso de notificaciones en tu teléfono', 'warning');
    }
  };

  const supportPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        ((Number.parseFloat(goalCurrent) || 0) /
          Math.max(1, Number.parseFloat(goalTarget) || 25)) *
          100
      )
    )
  );

  const tabs: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: 'resumen', label: 'Resumen' },
    { id: 'reportes', label: 'Reportes', badge: pendingFeedbackCount },
    { id: 'apoyo', label: 'Apoyo' },
    { id: 'sistema', label: 'Sistema' },
    { id: 'versiones', label: 'Versiones' },
    { id: 'avisos', label: 'Avisos' },
    { id: 'notificaciones', label: 'Notif.' },
  ];

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-zinc-200"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-[var(--acc-text)]" />
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">Admin Panel</h1>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-700 dark:text-zinc-200 disabled:opacity-50"
          aria-label="Actualizar"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {/* Scrollable Pill Tabs */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-full text-xs font-bold shrink-0 inline-flex items-center gap-1.5 transition ${
              tab === t.id
                ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-sm'
                : 'bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
            }`}
          >
            <span>{t.label}</span>
            {t.badge !== undefined && t.badge > 0 && (
              <span
                className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold flex items-center justify-center ${
                  tab === t.id
                    ? 'bg-[var(--acc-on-primary)] text-[var(--acc-primary)]'
                    : 'bg-rose-500 text-white'
                }`}
              >
                {t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ===== TAB 1: RESUMEN ===== */}
      {tab === 'resumen' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Total</div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats?.total_users ?? 0}
              </div>
            </div>
            <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Hoy (24h)</div>
              <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {stats?.active_last_24h ?? 0}
              </div>
            </div>
            <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 uppercase">7 días</div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats?.active_last_7d ?? 0}
              </div>
            </div>
            <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 uppercase">30 días</div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats?.active_last_30d ?? 0}
              </div>
            </div>
            <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Respaldos</div>
              <div className="text-xl font-extrabold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {stats?.total_encrypted_backups ?? 0}
              </div>
            </div>
            <div className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-3 text-center">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Antiguas</div>
              <div className="text-xl font-extrabold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {stats?.outdated_users ?? 0}
              </div>
            </div>
          </div>

          {(stats?.pending_feedback_count ?? pendingFeedbackCount) > 0 && (
            <button
              type="button"
              onClick={() => setTab('reportes')}
              className="w-full rounded-[20px] bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-500/30 px-4 py-3 flex items-center justify-between text-xs font-bold text-sky-800 dark:text-sky-200"
            >
              <span className="inline-flex items-center gap-2">
                <MessageSquare className="w-4 h-4" />
                <span>
                  Tienes {stats?.pending_feedback_count ?? pendingFeedbackCount} reporte(s) pendiente(s)
                </span>
              </span>
              <span>Ver</span>
            </button>
          )}

          {/* 7-day signups mini chart */}
          <section className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Registros nuevos (últimos 7 días)
            </h2>
            {dailySignups.length === 0 ? (
              <p className="text-xs text-slate-400">Sin datos aún.</p>
            ) : (
              <div className="grid grid-cols-7 gap-2 items-end h-24 pt-2">
                {dailySignups.map((d) => {
                  const pct = Math.max(8, Math.round((d.count / maxSignup) * 100));
                  const label = d.day.slice(5);
                  return (
                    <div key={d.day} className="flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[10px] font-bold text-slate-600 dark:text-zinc-300 tabular-nums">
                        {d.count}
                      </span>
                      <div
                        className="w-full rounded-t-lg bg-[var(--acc-primary)] transition-all"
                        style={{ height: `${pct}%`, opacity: d.count > 0 ? 1 : 0.2 }}
                      />
                      <span className="text-[9px] text-slate-400 tabular-nums">{label}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
              Distribución por versión
            </h2>
            {(stats?.version_breakdown ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">Sin registros aún.</p>
            ) : (
              stats!.version_breakdown.map((v) => (
                <div key={v.version} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-zinc-200">v{v.version}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 font-bold text-slate-600 dark:text-zinc-300 tabular-nums">
                    {v.count}
                  </span>
                </div>
              ))
            )}
          </section>

          <section className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Usuarios recientes</span>
            </h2>
            {(stats?.recent_users ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">Sin usuarios todavía.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/5">
                {stats!.recent_users.map((u, i) => (
                  <div
                    key={`${u.display_name}-${i}`}
                    className="py-2 flex items-center justify-between text-xs gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{u.display_name}</span>
                        {u.is_beta_tester && (
                          <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[9px] font-extrabold shrink-0">
                            Beta
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {u.platform} · {new Date(u.last_seen_at).toLocaleDateString('es-VE')}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-600 dark:text-zinc-300 tabular-nums shrink-0">
                      v{u.app_version}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ===== TAB 2: REPORTES ===== */}
      {tab === 'reportes' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 px-3.5 py-2.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Filtro automático de textos fuera de lugar
              {flaggedCount > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                  {flaggedCount} filtrado(s)
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setHideFlagged((v) => !v)}
              className={`px-3 py-1 rounded-full text-[10px] font-bold shrink-0 transition ${
                hideFlagged
                  ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
              }`}
            >
              {hideFlagged ? 'Ocultando' : 'Mostrando'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {[
              { id: 'all', label: 'Todos' },
              { id: 'pending', label: 'Pendientes' },
              { id: 'in_progress', label: 'Revisión' },
              { id: 'resolved', label: 'Resueltos' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  setFeedbackFilter(opt.id as 'all' | 'pending' | 'in_progress' | 'resolved')
                }
                className={`py-2 rounded-xl text-[11px] font-bold border ${
                  feedbackFilter === opt.id
                    ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                    : 'bg-white dark:bg-[#141416] text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-white/10'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {filteredFeedback.length === 0 ? (
            <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-8 text-center text-xs text-slate-400">
              No hay reportes en este filtro todavía.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFeedback.map((fb) => (
                <div
                  key={fb.id}
                  className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            fb.kind === 'bug'
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30'
                              : fb.kind === 'suggestion'
                              ? 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30'
                              : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {fb.kind === 'bug'
                            ? 'Error'
                            : fb.kind === 'suggestion'
                            ? 'Sugerencia'
                            : 'Otro'}
                        </span>
                        {fb.app_version && (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-600 dark:text-zinc-300">
                            v{fb.app_version}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400">{fb.platform}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{fb.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: '¿Eliminar reporte?',
                          message: `Se borrará "${fb.title}".`,
                          confirmText: 'Eliminar',
                          cancelText: 'Cancelar',
                          tone: 'danger',
                        });
                        if (!ok) return;
                        await deleteUserFeedbackAdmin(fb.id);
                        await loadAll();
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <p className="text-xs text-slate-600 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                    {fb.message}
                  </p>

                  {fb.contact && (
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                      <strong>Contacto:</strong> {fb.contact}
                    </div>
                  )}

                  {fb.device_info && (
                    <div className="text-[10px] text-slate-400 truncate">{fb.device_info}</div>
                  )}

                  <div className="text-[10px] text-slate-400">
                    {new Date(fb.created_at).toLocaleString('es-VE')}
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {[
                      { id: 'pending', label: 'Pendiente' },
                      { id: 'in_progress', label: 'En revisión' },
                      { id: 'resolved', label: 'Resuelto' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={async () => {
                          const nextStatus = st.id as 'pending' | 'in_progress' | 'resolved';
                          const res = await updateUserFeedbackAdmin(
                            fb.id,
                            { status: nextStatus },
                            {
                              userId: fb.user_id,
                              title: fb.title,
                              prevStatus: fb.status,
                            }
                          );
                          if (res.notified) {
                            showToast(
                              'Reporte resuelto y notificación enviada al usuario',
                              'success'
                            );
                          }
                          await loadAll();
                        }}
                        className={`py-1.5 rounded-lg text-[10px] font-bold border ${
                          fb.status === st.id
                            ? st.id === 'resolved'
                              ? 'bg-emerald-600 text-white border-transparent'
                              : st.id === 'in_progress'
                              ? 'bg-amber-500 text-white border-transparent'
                              : 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                            : 'bg-slate-50 dark:bg-[#1C1C20] text-slate-500 dark:text-zinc-400 border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={feedbackNotes[fb.id] ?? ''}
                      onChange={(e) =>
                        setFeedbackNotes((prev) => ({ ...prev, [fb.id]: e.target.value }))
                      }
                      placeholder="Nota interna..."
                      className="flex-1 px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        await updateUserFeedbackAdmin(fb.id, {
                          admin_note: feedbackNotes[fb.id] ?? '',
                        });
                        showToast('Nota guardada', 'success');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-[11px] font-bold"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===== TAB 3: APOYO AL CREADOR EN VIVO ===== */}
      {tab === 'apoyo' && (
        <form onSubmit={handleSaveSupport} className="space-y-4">
          <section className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
              <Heart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Meta en vivo</span>
            </h2>
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="Título de la meta"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-400">Recaudado ($)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={goalCurrent}
                  onChange={(e) => setGoalCurrent(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400">Objetivo ($)</label>
                <input
                  type="number"
                  step="any"
                  min="1"
                  value={goalTarget}
                  onChange={(e) => setGoalTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white tabular-nums"
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                <span>
                  ${goalCurrent || 0} / ${goalTarget || 25} USD
                </span>
                <span>{supportPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--acc-primary)] transition-all"
                  style={{ width: `${supportPct}%` }}
                />
              </div>
            </div>
          </section>

          <section className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white">
                Métodos de apoyo
              </h2>
              <button
                type="button"
                onClick={() =>
                  setSupportMethods((prev) => [
                    ...prev,
                    {
                      id: `custom-${Date.now().toString(36)}`,
                      title: '',
                      subtitle: '',
                      badge: 'Cripto',
                      kind: 'copy',
                      value: '',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-700 dark:text-zinc-200"
              >
                <Plus className="w-3 h-3" />
                <span>Añadir</span>
              </button>
            </div>

            <div className="space-y-3">
              {supportMethods.map((m, idx) => (
                <div
                  key={`${m.id}-${idx}`}
                  className="rounded-2xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={m.title}
                      onChange={(e) =>
                        setSupportMethods((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                        )
                      }
                      placeholder="Nombre (ej. Binance Pay ID)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setSupportMethods((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={m.badge}
                      onChange={(e) =>
                        setSupportMethods((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, badge: e.target.value } : x))
                        )
                      }
                      placeholder="Etiqueta"
                      className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                    />
                    <StyledSelect
                      title="Acción"
                      value={m.kind}
                      onChange={(val) =>
                        setSupportMethods((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, kind: val as 'copy' | 'link' } : x
                          )
                        )
                      }
                      triggerClassName="bg-white dark:bg-[#141416] py-1.5"
                      options={[
                        { value: 'copy', label: 'Copiar texto' },
                        { value: 'link', label: 'Abrir enlace' },
                      ]}
                    />
                  </div>
                  <input
                    type="text"
                    value={m.subtitle}
                    onChange={(e) =>
                      setSupportMethods((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, subtitle: e.target.value } : x))
                      )
                    }
                    placeholder="Descripción corta"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={m.value}
                    onChange={(e) =>
                      setSupportMethods((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x))
                      )
                    }
                    placeholder="Dirección, ID o enlace HTTPS (vacío = Próximamente)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
              ))}
            </div>
          </section>

          <button
            type="submit"
            disabled={savingSupport}
            className="w-full py-3 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-60"
          >
            {savingSupport ? 'Guardando...' : 'Guardar cambios en vivo'}
          </button>
        </form>
      )}

      {/* ===== TAB 4: SISTEMA (Salud + Push tasas + Flags) ===== */}
      {tab === 'sistema' && (
        <div className="space-y-4">
          <section className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" />
                <span>Salud en vivo</span>
              </h2>
              <button
                type="button"
                disabled={healthBusy}
                onClick={handleCheckHealth}
                className="px-3 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-700 dark:text-zinc-200"
              >
                {healthBusy ? 'Probando...' : 'Comprobar salud'}
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-white/5">
                <span className="text-slate-500 dark:text-zinc-400">Base de datos nube</span>
                <span className="font-bold">
                  {sbHealth ? (
                    <span className={sbHealth.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'}>
                      {sbHealth.ok ? `OK (${sbHealth.latencyMs} ms)` : 'Error'}
                    </span>
                  ) : (
                    <span className="text-slate-400">Sin probar</span>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-white/5">
                <span className="text-slate-500 dark:text-zinc-400">APIs de tasas (USD/EUR/USDT)</span>
                <span className="font-bold">
                  {ratesHealth ? (
                    <span className={ratesHealth.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>
                      {ratesHealth.ok
                        ? `OK · $${ratesHealth.usd.toFixed(2)}`
                        : 'Fallback local'}
                    </span>
                  ) : (
                    <span className="text-slate-400">Sin probar</span>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500 dark:text-zinc-400">Último cron tasas (6h)</span>
                <span className="font-bold text-slate-700 dark:text-zinc-200 text-right">
                  {stats?.last_rates_cron_run
                    ? `${stats.last_rates_cron_run.status} · ${new Date(
                        stats.last_rates_cron_run.started_at
                      ).toLocaleString('es-VE', {
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}`
                    : 'Sin registros visibles'}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={pushingRates}
              onClick={handleTriggerRatesPush}
              className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {pushingRates ? 'Disparando...' : 'Disparar push de tasas ahora (FCM)'}
              </span>
            </button>
          </section>

          <form
            onSubmit={handleSaveSystem}
            className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5" />
              <span>Interruptores remotos</span>
            </h2>

            <div
              onClick={() => setAssistantEnabled((v) => !v)}
              className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-800 dark:text-zinc-200 py-1 cursor-pointer"
            >
              <span>Asistente financiero habilitado</span>
              <ToggleSwitch
                size="sm"
                checked={assistantEnabled}
                onChange={setAssistantEnabled}
                ariaLabel="Asistente financiero habilitado"
              />
            </div>

            <div
              onClick={() => setAssistantAdminOnly((v) => !v)}
              className="flex items-center justify-between gap-3 text-xs font-semibold text-slate-800 dark:text-zinc-200 py-1 cursor-pointer"
            >
              <span>Asistente solo para administrador</span>
              <ToggleSwitch
                size="sm"
                checked={assistantAdminOnly}
                onChange={setAssistantAdminOnly}
                ariaLabel="Asistente solo para administrador"
              />
            </div>

            <div className="space-y-1 pt-1">
              <label className="text-[11px] font-bold text-slate-500 dark:text-zinc-400">
                Versión mínima obligatoria (vacío = sin bloqueo)
              </label>
              <input
                type="text"
                value={minVersion}
                onChange={(e) => setMinVersion(e.target.value)}
                placeholder="Ej. 7.0.0"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div
              onClick={() => setMaintenanceMode((v) => !v)}
              className="flex items-center justify-between gap-3 text-xs font-semibold text-rose-700 dark:text-rose-400 pt-2 cursor-pointer"
            >
              <span>Modo mantenimiento</span>
              <ToggleSwitch
                size="sm"
                checked={maintenanceMode}
                onChange={setMaintenanceMode}
                ariaLabel="Modo mantenimiento"
              />
            </div>

            <textarea
              rows={2}
              value={maintenanceMsg}
              onChange={(e) => setMaintenanceMsg(e.target.value)}
              placeholder="Mensaje de mantenimiento para los usuarios..."
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />

            {remoteCfg?.updated_at && (
              <p className="text-[10px] text-slate-400">
                Último cambio: {new Date(remoteCfg.updated_at).toLocaleString('es-VE')}
              </p>
            )}

            <button
              type="submit"
              disabled={savingSystem}
              className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-60"
            >
              {savingSystem ? 'Guardando...' : 'Guardar configuración remota'}
            </button>
          </form>
        </div>
      )}

      {/* ===== TAB 5: VERSIONES ===== */}
      {tab === 'versiones' && (
        <div className="space-y-4">
          <form
            onSubmit={handlePublishOrUpdateRelease}
            className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>{editingReleaseId ? 'Editar versión' : 'Publicar nueva versión'}</span>
              </h2>
              {editingReleaseId && (
                <button
                  type="button"
                  onClick={resetReleaseForm}
                  className="p-1 text-slate-400"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={relVersion}
                onChange={(e) => setRelVersion(e.target.value)}
                placeholder="Versión (ej. 8.0.1)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={relTitle}
                onChange={(e) => setRelTitle(e.target.value)}
                placeholder="Título (ej. Finanshin v8.0.1)"
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <input
              type="url"
              required
              value={relUrl}
              onChange={(e) => setRelUrl(e.target.value)}
              placeholder="URL HTTPS del APK"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={relName}
              onChange={(e) => setRelName(e.target.value)}
              placeholder="Nombre del archivo (ej. Finanshin-v8.0.1.apk)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <textarea
              rows={3}
              value={relNotes}
              onChange={(e) => setRelNotes(e.target.value)}
              placeholder="Novedades públicas (una por línea con - )"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <div
              onClick={() => setRelMandatory((v) => !v)}
              className="flex items-center justify-between gap-3 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer py-1"
            >
              <span>Marcar como actualización recomendada/obligatoria</span>
              <ToggleSwitch
                size="sm"
                checked={relMandatory}
                onChange={setRelMandatory}
                ariaLabel="Marcar como actualización recomendada/obligatoria"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              {editingReleaseId ? 'Guardar cambios' : 'Publicar versión'}
            </button>
          </form>

          <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {releases.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                No hay versiones registradas en Supabase.
              </div>
            ) : (
              releases.map((rel) => (
                <div key={rel.id} className="p-3.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {rel.title}{' '}
                      <span className="text-slate-400 font-semibold">v{rel.version}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{rel.apk_name}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReleaseId(rel.id);
                        setRelVersion(rel.version);
                        setRelTitle(rel.title);
                        setRelUrl(rel.apk_url);
                        setRelName(rel.apk_name);
                        setRelNotes(rel.notes);
                        setRelMandatory(rel.is_mandatory);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleCloudReleaseActiveAdmin(rel.id, !rel.is_active);
                        await loadAll();
                      }}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        rel.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30'
                          : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {rel.is_active ? 'Activa' : 'Oculta'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===== TAB 6: AVISOS ===== */}
      {tab === 'avisos' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateOrUpdateAnnouncement}
            className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5" />
                <span>{editingAnnId ? 'Editar aviso' : 'Enviar aviso a los usuarios'}</span>
              </h2>
              {editingAnnId && (
                <button type="button" onClick={resetAnnForm} className="p-1 text-slate-400">
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Título del aviso"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <textarea
              rows={3}
              required
              value={annMsg}
              onChange={(e) => setAnnMsg(e.target.value)}
              placeholder="Mensaje corto (aparece en Inicio)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <StyledSelect
                title="Tipo de aviso"
                value={annKind}
                onChange={(val) => setAnnKind(val as 'info' | 'update' | 'warning')}
                triggerClassName="bg-slate-50 dark:bg-[#1C1C20]"
                options={[
                  { value: 'info', label: 'Información' },
                  { value: 'update', label: 'Actualización' },
                  { value: 'warning', label: 'Aviso importante' },
                ]}
              />
              <StyledSelect
                title="Expiración"
                value={annExpiry}
                onChange={setAnnExpiry}
                triggerClassName="bg-slate-50 dark:bg-[#1C1C20]"
                options={[
                  ...(editingAnnId ? [{ value: 'keep', label: 'Mantener actual' }] : []),
                  { value: 'none', label: 'Sin expiración' },
                  { value: '24h', label: '24 horas' },
                  { value: '3d', label: '3 días' },
                  { value: '7d', label: '7 días' },
                  { value: '30d', label: '30 días' },
                ]}
              />
            </div>
            <input
              type="text"
              value={annTargetVer}
              onChange={(e) => setAnnTargetVer(e.target.value)}
              placeholder="Solo hasta versión (opcional, ej. 7.2 para desactualizados)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              {editingAnnId ? 'Guardar cambios' : 'Publicar aviso global'}
            </button>
          </form>

          <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {announcements.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                No hay avisos publicados.
              </div>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{a.title}</div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">{a.message}</p>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1 text-[10px] text-slate-400">
                        {a.target_max_version && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                            ≤ v{a.target_max_version}
                          </span>
                        )}
                        {a.expires_at && (
                          <span>
                            Expira {new Date(a.expires_at).toLocaleDateString('es-VE')}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAnnId(a.id);
                          setAnnTitle(a.title);
                          setAnnMsg(a.message);
                          setAnnKind(a.kind);
                          setAnnExpiry('keep');
                          setAnnTargetVer(a.target_max_version || '');
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-white"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleAnnouncementActiveAdmin(a.id, !a.active);
                          await Promise.all([loadAll(), refreshAnnouncements()]);
                        }}
                        className={`px-2 py-1 rounded-full text-[10px] font-bold ${
                          a.active
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {a.active ? 'Activo' : 'Off'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: '¿Eliminar aviso?',
                            message: `Se borrará "${a.title}".`,
                            confirmText: 'Eliminar',
                            cancelText: 'Cancelar',
                            tone: 'danger',
                          });
                          if (!ok) return;
                          await deleteAnnouncementAdmin(a.id);
                          await Promise.all([loadAll(), refreshAnnouncements()]);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===== TAB 7: NOTIFICACIONES PUSH ===== */}
      {tab === 'notificaciones' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendNotification}
            className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 p-4 space-y-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5" />
              <span>Enviar notificación a los usuarios</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
              Push instantáneo FCM (independiente de la tasa de 6 horas).
            </p>
            <input
              type="text"
              required
              maxLength={120}
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="Título de la notificación"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <textarea
              rows={3}
              required
              maxLength={500}
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              placeholder="Mensaje que verán los usuarios en su teléfono"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <StyledSelect
              title="Tipo de notificación"
              value={notifKind}
              onChange={(val) => setNotifKind(val as 'general' | 'update' | 'alert')}
              triggerClassName="bg-slate-50 dark:bg-[#1C1C20]"
              options={[
                { value: 'general', label: 'General' },
                { value: 'update', label: 'Actualización' },
                { value: 'alert', label: 'Alerta importante' },
              ]}
            />
            <input
              type="text"
              value={notifTargetVer}
              onChange={(e) => setNotifTargetVer(e.target.value)}
              placeholder="Solo hasta versión (opcional, ej. 7.2 para push local/in-app)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white"
            />
            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={notifBusy}
                className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{notifBusy ? 'Enviando...' : 'Enviar notificación a todos'}</span>
              </button>
              <button
                type="button"
                onClick={handlePreviewNotification}
                className="w-full py-2 rounded-xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-bold"
              >
                Probar en este teléfono
              </button>
            </div>
          </form>

          <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {notifications.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                Aún no has enviado notificaciones.
              </div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">{n.title}</div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">{n.body}</p>
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-slate-400 mt-1">
                        <span>
                          {new Date(n.created_at).toLocaleString('es-VE', {
                            day: 'numeric',
                            month: 'short',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true,
                          })}
                          {' · '}
                          {n.kind === 'alert'
                            ? 'Alerta'
                            : n.kind === 'update'
                            ? 'Actualización'
                            : 'General'}
                        </span>
                        {n.target_max_version && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-bold">
                            ≤ v{n.target_max_version}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleAdminNotificationActiveAdmin(n.id, !n.active);
                          await loadAll();
                        }}
                        className={`px-2 py-1 rounded-full text-[10px] font-bold ${
                          n.active
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {n.active ? 'Activa' : 'Pausada'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: '¿Eliminar notificación?',
                            message: `Se borrará "${n.title}" del historial.`,
                            confirmText: 'Eliminar',
                            cancelText: 'Cancelar',
                            tone: 'danger',
                          });
                          if (!ok) return;
                          await deleteAdminNotificationAdmin(n.id);
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
