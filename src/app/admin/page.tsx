'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  BellRing,
  ChevronLeft,
  Download,
  Lock,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect } from '@/components/StyledSelect';
import {
  createAnnouncementAdmin,
  deleteAdminNotificationAdmin,
  deleteAnnouncementAdmin,
  fetchAdminDashboardStats,
  listAllAdminNotificationsAdmin,
  listAllAnnouncementsAdmin,
  listAllCloudReleasesAdmin,
  publishCloudReleaseAdmin,
  sendAdminNotificationAdmin,
  toggleAdminNotificationActiveAdmin,
  toggleAnnouncementActiveAdmin,
  toggleCloudReleaseActiveAdmin,
  type AdminAnnouncementRecord,
  type AdminDashboardStats,
  type AdminNotificationRecord,
  type AdminReleaseRecord,
} from '@/lib/cloud-service';
import { notifyAdminMessageNative } from '@/lib/rates-sync-native';

export default function AdminPage() {
  const router = useRouter();
  const { cloudUser, isCloudAdmin, refreshAnnouncements } = useApp();

  const [tab, setTab] = useState<'resumen' | 'versiones' | 'avisos' | 'notificaciones'>('resumen');
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [releases, setReleases] = useState<AdminReleaseRecord[]>([]);
  const [announcements, setAnnouncements] = useState<AdminAnnouncementRecord[]>([]);
  const [notifications, setNotifications] = useState<AdminNotificationRecord[]>([]);

  // Release form
  const [relVersion, setRelVersion] = useState('');
  const [relTitle, setRelTitle] = useState('');
  const [relUrl, setRelUrl] = useState('');
  const [relName, setRelName] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [relMandatory, setRelMandatory] = useState(false);

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annMsg, setAnnMsg] = useState('');
  const [annKind, setAnnKind] = useState<'info' | 'update' | 'warning'>('info');

  // Push Notification form
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifKind, setNotifKind] = useState<'general' | 'update' | 'alert'>('general');
  const [notifBusy, setNotifBusy] = useState(false);

  const loadAll = useCallback(async () => {
    if (!isCloudAdmin) return;
    setLoading(true);
    try {
      const [s, r, a, n] = await Promise.all([
        fetchAdminDashboardStats(),
        listAllCloudReleasesAdmin(),
        listAllAnnouncementsAdmin(),
        listAllAdminNotificationsAdmin(),
      ]);
      setStats(s);
      setReleases(r);
      setAnnouncements(a);
      setNotifications(n);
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

  if (!cloudUser || !isCloudAdmin) {
    return (
      <div className="px-4 pt-6 pb-24 space-y-5">
        <header className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-extrabold text-slate-900">Administrador</h1>
          <div className="w-10" />
        </header>

        <div className="rounded-[24px] bg-white border border-slate-200 p-8 text-center space-y-3">
          <span className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </span>
          <h2 className="text-base font-extrabold text-slate-900">
            Acceso restringido
          </h2>
          <p className="text-xs text-slate-500 leading-relaxed">
            Este panel está protegido y validado directamente en el servidor.
            Inicia sesión con tu cuenta de administrador verificada para continuar.
          </p>
          <Link
            href="/cuenta-nube"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
          >
            Ir a Cuenta y Nube
          </Link>
        </div>
      </div>
    );
  }

  const handlePublishRelease = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await publishCloudReleaseAdmin({
        version: relVersion,
        title: relTitle || `Finance v${relVersion}`,
        notes: relNotes,
        apk_url: relUrl,
        apk_name: relName || `Finance-v${relVersion}.apk`,
        is_mandatory: relMandatory,
      });
      setRelVersion('');
      setRelTitle('');
      setRelUrl('');
      setRelName('');
      setRelNotes('');
      setRelMandatory(false);
      showToast('Versión publicada en Supabase', 'success');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo publicar la versión.',
        'error'
      );
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMsg.trim()) return;
    try {
      await createAnnouncementAdmin({
        title: annTitle,
        message: annMsg,
        kind: annKind,
      });
      setAnnTitle('');
      setAnnMsg('');
      setAnnKind('info');
      showToast('Aviso global publicado', 'success');
      await Promise.all([loadAll(), refreshAnnouncements()]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo publicar el aviso.',
        'error'
      );
    }
  };

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifBody.trim()) return;
    const ok = await confirmDialog({
      title: '¿Enviar notificación a todos?',
      message: `Se enviará "${notifTitle.trim()}" como notificación a todos los usuarios de Finance.`,
      confirmText: 'Enviar',
      cancelText: 'Cancelar',
    });
    if (!ok) return;
    setNotifBusy(true);
    try {
      await sendAdminNotificationAdmin({
        title: notifTitle,
        body: notifBody,
        kind: notifKind,
      });
      setNotifTitle('');
      setNotifBody('');
      setNotifKind('general');
      showToast('Notificación enviada a todos los usuarios', 'success');
      await Promise.all([loadAll(), refreshAnnouncements()]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo enviar la notificación.',
        'error'
      );
    } finally {
      setNotifBusy(false);
    }
  };

  const handlePreviewNotification = async () => {
    const title = notifTitle.trim() || 'Prueba de Finance';
    const body = notifBody.trim() || 'Así se verá tu notificación con el nuevo logo.';
    const shown = await notifyAdminMessageNative({
      id: `preview-${Date.now()}`,
      title,
      body,
      force: true,
    });
    if (shown) {
      showToast('Notificación de prueba enviada a este teléfono', 'success');
    } else {
      showToast(
        'No se pudo mostrar en este dispositivo (revisa el permiso de notificaciones).',
        'info'
      );
    }
  };

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-1.5">
          <Shield className="w-4 h-4 text-[var(--acc-text)]" />
          <h1 className="text-lg font-extrabold text-slate-900">Panel Admin</h1>
        </div>
        <button
          type="button"
          onClick={loadAll}
          disabled={loading}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-600"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      <div className="rounded-full bg-white border border-slate-200 p-1 grid grid-cols-4 gap-0.5">
        {(
          [
            { id: 'resumen', label: 'Resumen' },
            { id: 'versiones', label: 'Versiones' },
            { id: 'avisos', label: 'Avisos' },
            { id: 'notificaciones', label: 'Notif.' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`py-2 rounded-full text-[11px] font-bold transition ${
              tab === item.id
                ? 'bg-slate-200 text-slate-900'
                : 'text-slate-500'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'resumen' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 text-center">
              <div className="text-[11px] font-semibold text-slate-400">Usuarios</div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {stats?.total_users ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 text-center">
              <div className="text-[11px] font-semibold text-slate-400">Activos 7d</div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {stats?.active_last_7d ?? 0}
              </div>
            </div>
            <div className="rounded-2xl bg-white border border-slate-200/80 p-3.5 text-center">
              <div className="text-[11px] font-semibold text-slate-400">Respaldos</div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                {stats?.total_encrypted_backups ?? 0}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[11px] text-emerald-800 leading-relaxed">
            Por privacidad Zero-Knowledge, este panel muestra solo alias, versión y actividad. Nunca muestra saldos, cuentas ni respaldos descifrados de ningún usuario.
          </div>

          <section className="rounded-[22px] bg-white border border-slate-200/80 p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900">
              Distribución por versión
            </h2>
            {(stats?.version_breakdown ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">Sin registros aún.</p>
            ) : (
              stats!.version_breakdown.map((v) => (
                <div key={v.version} className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">v{v.version}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold text-slate-600 tabular-nums">
                    {v.count}
                  </span>
                </div>
              ))
            )}
          </section>

          <section className="rounded-[22px] bg-white border border-slate-200/80 p-4 space-y-2.5">
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>Usuarios recientes</span>
            </h2>
            {(stats?.recent_users ?? []).length === 0 ? (
              <p className="text-xs text-slate-400">Sin usuarios todavía.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {stats!.recent_users.map((u, i) => (
                  <div key={`${u.display_name}-${i}`} className="py-2 flex items-center justify-between text-xs gap-2">
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{u.display_name}</div>
                      <div className="text-[10px] text-slate-400">
                        {u.platform} · {new Date(u.last_seen_at).toLocaleDateString('es-VE')}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 tabular-nums shrink-0">
                      v{u.app_version}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'versiones' && (
        <div className="space-y-4">
          <form
            onSubmit={handlePublishRelease}
            className="rounded-[22px] bg-white border border-slate-200/80 p-4 space-y-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
              <Download className="w-3.5 h-3.5" />
              <span>Publicar nueva versión</span>
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={relVersion}
                onChange={(e) => setRelVersion(e.target.value)}
                placeholder="Versión (ej. 6.1.0)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
              <input
                type="text"
                value={relTitle}
                onChange={(e) => setRelTitle(e.target.value)}
                placeholder="Título (ej. Finance v6.1)"
                className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
              />
            </div>
            <input
              type="url"
              required
              value={relUrl}
              onChange={(e) => setRelUrl(e.target.value)}
              placeholder="URL HTTPS del APK (GitHub Release, etc.)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <input
              type="text"
              value={relName}
              onChange={(e) => setRelName(e.target.value)}
              placeholder="Nombre del archivo (ej. Finance-v6.1.apk)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <textarea
              rows={3}
              value={relNotes}
              onChange={(e) => setRelNotes(e.target.value)}
              placeholder="Novedades (una por línea empezando con - )"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={relMandatory}
                onChange={(e) => setRelMandatory(e.target.checked)}
                className="accent-[var(--acc-primary)]"
              />
              <span>Marcar como actualización recomendada/obligatoria</span>
            </label>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              Publicar versión
            </button>
          </form>

          <div className="rounded-[22px] bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
            {releases.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                No hay versiones registradas en Supabase.
              </div>
            ) : (
              releases.map((rel) => (
                <div key={rel.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900">
                      {rel.title} <span className="text-slate-400 font-semibold">v{rel.version}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{rel.apk_name}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleCloudReleaseActiveAdmin(rel.id, !rel.is_active);
                      await loadAll();
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                      rel.is_active
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {rel.is_active ? 'Activa' : 'Oculta'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'avisos' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateAnnouncement}
            className="rounded-[22px] bg-white border border-slate-200/80 p-4 space-y-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" />
              <span>Enviar aviso a los usuarios</span>
            </h2>
            <input
              type="text"
              required
              value={annTitle}
              onChange={(e) => setAnnTitle(e.target.value)}
              placeholder="Título del aviso"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <textarea
              rows={3}
              required
              value={annMsg}
              onChange={(e) => setAnnMsg(e.target.value)}
              placeholder="Mensaje corto (aparece en Inicio y en notificación de fondo)"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <StyledSelect
              title="Tipo de aviso"
              value={annKind}
              onChange={(val) => setAnnKind(val as 'info' | 'update' | 'warning')}
              triggerClassName="bg-slate-50"
              options={[
                { value: 'info', label: 'Información' },
                { value: 'update', label: 'Actualización' },
                { value: 'warning', label: 'Aviso importante' },
              ]}
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
            >
              Publicar aviso global
            </button>
          </form>

          <div className="rounded-[22px] bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
            {announcements.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                No hay avisos publicados.
              </div>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900">{a.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{a.message}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          await toggleAnnouncementActiveAdmin(a.id, !a.active);
                          await Promise.all([loadAll(), refreshAnnouncements()]);
                        }}
                        className={`px-2 py-1 rounded-full text-[10px] font-bold ${
                          a.active
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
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

      {tab === 'notificaciones' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSendNotification}
            className="rounded-[22px] bg-white border border-slate-200/80 p-4 space-y-3"
          >
            <h2 className="text-xs font-extrabold uppercase tracking-wide text-slate-900 flex items-center gap-1.5">
              <BellRing className="w-3.5 h-3.5" />
              <span>Enviar notificación a los usuarios</span>
            </h2>
            <p className="text-[11px] text-slate-500 leading-snug">
              Llega al instante a quienes abran la app y cada ~15 minutos en segundo plano a los
              demás teléfonos (independiente de la tasa de 6 horas).
            </p>
            <input
              type="text"
              required
              maxLength={120}
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="Título de la notificación"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <textarea
              rows={3}
              required
              maxLength={500}
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              placeholder="Mensaje que verán los usuarios en su teléfono"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
            />
            <StyledSelect
              title="Tipo de notificación"
              value={notifKind}
              onChange={(val) => setNotifKind(val as 'general' | 'update' | 'alert')}
              triggerClassName="bg-slate-50"
              options={[
                { value: 'general', label: 'General' },
                { value: 'update', label: 'Actualización' },
                { value: 'alert', label: 'Alerta importante' },
              ]}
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
                className="w-full py-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold"
              >
                Probar en este teléfono
              </button>
            </div>
          </form>

          <div className="rounded-[22px] bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
            {notifications.length === 0 ? (
              <div className="p-5 text-center text-xs text-slate-400">
                Aún no has enviado notificaciones.
              </div>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900">{n.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{n.body}</p>
                      <div className="text-[10px] text-slate-400 mt-1">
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
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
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
