'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudDownload,
  CloudUpload,
  Eye,
  EyeOff,
  Home,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { confirmDialog, showToast } from '@/components/DialogHost';
import type { SpotlightStep } from '@/components/SpotlightTour';
import { getInstalledAppVersion } from '@/lib/app-updater';

const SpotlightTour = dynamic(
  () => import('@/components/SpotlightTour').then((m) => m.SpotlightTour),
  { ssr: false }
);
import {
  deleteEncryptedCloudBackup,
  deleteMyCloudAccount,
  getCloudBackupMeta,
  isCloudConfigured,
  restoreEncryptedCloudBackup,
  signInCloud,
  signOutCloud,
  signUpCloud,
  syncUserProfileHeartbeat,
  uploadEncryptedCloudBackup,
  type CloudBackupMeta,
} from '@/lib/cloud-service';

export default function CuentaNubePage() {
  const router = useRouter();
  const { cloudUser, isCloudAdmin, settings, updateSettings, refreshCloudSession } = useApp();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState(settings.userName || 'Finanshin');
  const [lastName, setLastName] = useState(settings.userLastName || '');
  const [savingName, setSavingName] = useState(false);
  const [displayName, setDisplayName] = useState(
    [settings.userName, settings.userLastName].filter(Boolean).join(' ') || 'Finanshin'
  );
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState('');
  const [authError, setAuthError] = useState('');
  const [showAuthPass, setShowAuthPass] = useState(false);

  const [backupMeta, setBackupMeta] = useState<CloudBackupMeta>({ exists: false });
  const [uploadPass, setUploadPass] = useState('');
  const [uploadPassConfirm, setUploadPassConfirm] = useState('');
  const [restorePass, setRestorePass] = useState('');
  const [showUploadPass, setShowUploadPass] = useState(false);
  const [showRestorePass, setShowRestorePass] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState('');
  const [backupError, setBackupError] = useState('');
  const [backupPanel, setBackupPanel] = useState<'none' | 'upload' | 'restore'>('none');
  const [helpOpen, setHelpOpen] = useState(false);

  const tourSteps: SpotlightStep[] = useMemo(
    () => [
      {
        target: 'cloud-name',
        title: 'Nombre y apellido',
        description:
          'Personaliza cómo aparece tu nombre en Finanshin. Se guarda en tu teléfono y en tu perfil cuando tienes sesión iniciada.',
        padding: 6,
        radius: 22,
      },
      {
        target: 'cloud-auth',
        title: 'Tu cuenta en la nube',
        description:
          'Inicia sesión o crea tu cuenta para habilitar respaldos cifrados, reportes con seguimiento y acceso anticipado.',
        padding: 6,
        radius: 22,
      },
      {
        target: 'cloud-backup',
        title: 'Copia cifrada Zero-Knowledge',
        description:
          'Tus datos se cifran localmente con AES-256-GCM antes de subirse. Cada copia nueva borra y reemplaza automáticamente la anterior.',
        padding: 6,
        radius: 22,
      },
    ],
    []
  );

  const configured = isCloudConfigured();

  useEffect(() => {
    setFirstName(settings.userName || 'Finanshin');
    setLastName(settings.userLastName || '');
    setDisplayName(
      [settings.userName, settings.userLastName].filter(Boolean).join(' ') || 'Finanshin'
    );
  }, [settings.userName, settings.userLastName]);

  useEffect(() => {
    if (!cloudUser) {
      setBackupMeta({ exists: false });
      return;
    }
    getCloudBackupMeta()
      .then(setBackupMeta)
      .catch(() => setBackupMeta({ exists: false }));
  }, [cloudUser]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFirst = firstName.trim() || 'Finanshin';
    const cleanLast = lastName.trim();
    const initials =
      `${cleanFirst[0] || ''}${cleanLast[0] || ''}`.toUpperCase() ||
      cleanFirst.slice(0, 1).toUpperCase() ||
      'F';
    setSavingName(true);
    try {
      await updateSettings({
        userName: cleanFirst,
        userLastName: cleanLast,
        userInitials: initials,
      });
      if (cloudUser) {
        const installed = await getInstalledAppVersion();
        const full = [cleanFirst, cleanLast].filter(Boolean).join(' ');
        await syncUserProfileHeartbeat(full, installed.versionName || '7.6');
      }
      showToast('Nombre y apellido guardados', 'success');
    } catch {
      showToast('No se pudo guardar tu nombre.', 'error');
    } finally {
      setSavingName(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthMsg('');
    setAuthBusy(true);
    try {
      if (mode === 'login') {
        await signInCloud(email, password);
        await refreshCloudSession();
        setPassword('');
        showToast('Sesión iniciada correctamente', 'success');
      } else {
        const res = await signUpCloud(email, password, displayName);
        setPassword('');
        if (res.needsEmailConfirmation) {
          setAuthMsg(
            'Te enviamos un correo de confirmación. Ábrelo para activar tu cuenta y luego inicia sesión.'
          );
          showToast('Revisa tu correo para confirmar tu cuenta', 'info', 4500);
        } else {
          await refreshCloudSession();
          showToast('Cuenta creada y conectada', 'success');
        }
      }
    } catch (err) {
      const rawMsg =
        err instanceof Error ? err.message : 'No se pudo completar la operación.';
      if (/invalid login credentials/i.test(rawMsg)) {
        setAuthError(
          'Correo o contraseña incorrectos. Revisa mayúsculas, minúsculas o espacios.'
        );
      } else if (/email rate limit exceeded|over_email_send_rate_limit/i.test(rawMsg)) {
        setAuthError(
          'Se alcanzó temporalmente el límite de correos de verificación. Intenta de nuevo en unos minutos.'
        );
      } else if (/user already registered|already been registered/i.test(rawMsg)) {
        setAuthError(
          'Este correo ya está registrado. Cambia a "Iniciar sesión" para entrar.'
        );
      } else if (/email not confirmed/i.test(rawMsg)) {
        setAuthError(
          'Aún falta confirmar tu correo. Revisa tu bandeja de entrada o carpeta de Spam.'
        );
      } else if (/password should be at least/i.test(rawMsg)) {
        setAuthError('La contraseña debe tener al menos 8 caracteres.');
      } else {
        setAuthError(rawMsg);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    const ok = await confirmDialog({
      title: '¿Cerrar sesión?',
      message: 'Tus datos financieros locales seguirán seguros en este teléfono.',
      confirmText: 'Cerrar sesión',
      cancelText: 'Cancelar',
    });
    if (!ok) return;
    await signOutCloud();
    await refreshCloudSession();
    showToast('Sesión cerrada', 'info');
  };

  const handleUploadBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupError('');
    setBackupMsg('');
    if (uploadPass.length < 8) {
      setBackupError('La clave de cifrado debe tener al menos 8 caracteres.');
      return;
    }
    if (uploadPass !== uploadPassConfirm) {
      setBackupError('Las claves de cifrado no coinciden.');
      return;
    }

    setBackupBusy(true);
    try {
      const installed = await getInstalledAppVersion();
      const res = await uploadEncryptedCloudBackup(
        uploadPass,
        installed.versionName || '6.0'
      );
      setBackupMeta({
        exists: true,
        updated_at: res.updatedAt,
        app_version: installed.versionName || '6.0',
        schema_version: 5,
        size_bytes: res.sizeBytes,
      });
      setUploadPass('');
      setUploadPassConfirm('');
      setBackupPanel('none');
      setBackupMsg('Copia cifrada guardada correctamente en la nube.');
      showToast('Respaldo cifrado guardado en la nube', 'success');
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'Error al subir respaldo cifrado.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setBackupError('');
    setBackupMsg('');
    if (restorePass.length < 8) {
      setBackupError('Ingresa tu clave de respaldo (mínimo 8 caracteres).');
      return;
    }
    const ok = await confirmDialog({
      title: '¿Restaurar desde la nube?',
      message:
        'Los datos locales actuales se reemplazarán por los del respaldo cifrado en tu cuenta.',
      confirmText: 'Restaurar',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;

    setBackupBusy(true);
    try {
      const summary = await restoreEncryptedCloudBackup(restorePass);
      setRestorePass('');
      setBackupPanel('none');
      setBackupMsg(
        `Restaurado: ${summary.accounts} cuentas, ${summary.categories} categorías y ${summary.transactions} movimientos.`
      );
      showToast('Respaldo restaurado correctamente', 'success');
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'No se pudo descifrar el respaldo.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const handleDeleteCloudBackup = async () => {
    const ok = await confirmDialog({
      title: '¿Eliminar respaldo de la nube?',
      message:
        'Se borrará solo la copia cifrada en Supabase. Tus datos en este teléfono no se tocarán.',
      confirmText: 'Eliminar copia',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    setBackupBusy(true);
    try {
      await deleteEncryptedCloudBackup();
      setBackupMeta({ exists: false });
      setBackupMsg('Copia cifrada eliminada de la nube.');
      showToast('Respaldo en la nube eliminado', 'info');
    } catch (err) {
      setBackupError(
        err instanceof Error ? err.message : 'No se pudo eliminar el respaldo.'
      );
    } finally {
      setBackupBusy(false);
    }
  };

  const formattedBackupDate = backupMeta.updated_at
    ? new Date(backupMeta.updated_at).toLocaleString('es-VE', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : '';

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          aria-label="Volver"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-extrabold text-slate-900">Cuenta y Nube</h1>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda de Cuenta y Nube"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </button>
      </header>

      {/* Datos personales: Nombre y apellido */}
      <form
        data-tour="cloud-name"
        onSubmit={handleSaveName}
        className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3"
      >
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-500">
          Nombre y apellido
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Nombre
            </label>
            <input
              type="text"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Tu nombre"
              maxLength={40}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-500 mb-1">
              Apellido
            </label>
            <input
              type="text"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Tu apellido"
              maxLength={40}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={savingName}
          className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-60"
        >
          {savingName ? 'Guardando...' : 'Guardar nombre y apellido'}
        </button>
      </form>

      {!cloudUser && (
        <div className="rounded-[24px] bg-white border border-slate-200/80 p-4 flex items-start gap-3">
          <span className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-slate-900">
              Privacidad Zero-Knowledge
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Tus saldos y movimientos viven en tu teléfono. Si activas el respaldo en la nube,
              se cifra localmente con <strong>AES-256-GCM</strong> antes de salir del dispositivo:
              ni el servidor ni el administrador pueden ver tu dinero.
            </p>
          </div>
        </div>
      )}

      {!configured ? (
        <div className="rounded-[24px] bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-4 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          Esta compilación no tiene configuradas las variables de conexión en la nube
          (modo 100% local activo).
        </div>
      ) : !cloudUser ? (
        <div data-tour="cloud-auth" className="rounded-[24px] bg-white border border-slate-200/80 p-5 space-y-4">
          <div className="rounded-full bg-slate-100 p-1 grid grid-cols-2">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setAuthError('');
                setAuthMsg('');
              }}
              className={`py-2 rounded-full text-xs font-bold transition ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setAuthError('');
                setAuthMsg('');
              }}
              className={`py-2 rounded-full text-xs font-bold transition ${
                mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Crear cuenta
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  Nombre o alias
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-400"
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Correo electrónico
              </label>
              <input
                type="email"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@correo.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                Contraseña (mínimo 8 caracteres)
              </label>
              <div className="relative">
                <input
                  type={showAuthPass ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-11 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-900 focus:outline-none focus:border-slate-400"
                />
                <button
                  type="button"
                  onClick={() => setShowAuthPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-800 transition"
                  aria-label={showAuthPass ? 'Ocultar contraseña' : 'Ver contraseña'}
                >
                  {showAuthPass ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
                {authError}
              </div>
            )}
            {authMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
                {authMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold disabled:opacity-60"
            >
              {authBusy
                ? 'Conectando...'
                : mode === 'login'
                ? 'Entrar'
                : 'Crear cuenta opcional'}
            </button>
          </form>

          <p className="text-[11px] text-center text-slate-400">
            Es completamente opcional. Puedes seguir usando Finanshin sin cuenta.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Session Card */}
          <div className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Cloud className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-slate-900 truncate">
                    {cloudUser.email}
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                      cloudUser.emailConfirmed ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {cloudUser.emailConfirmed
                        ? '¡Listo! Correo verificado'
                        : 'Pendiente de verificar correo'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="p-2.5 rounded-xl bg-slate-100 text-slate-600 hover:text-rose-600 transition shrink-0"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Ya puedes usar Finanshin normalmente. Tus cuentas y movimientos se guardan en este
              teléfono.
            </p>

            <Link
              href="/"
              className="w-full py-3 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" />
              <span>Volver al inicio</span>
            </Link>
          </div>

          {/* Server-verified Admin Entry */}
          {isCloudAdmin && (
            <Link
              href="/admin"
              className="w-full rounded-[24px] bg-[var(--acc-primary)] text-[var(--acc-on-primary)] p-4 flex items-center justify-between shadow-sm"
            >
              <div className="flex items-center gap-3">
                <Shield className="w-5 h-5" />
                <div>
                  <div className="text-sm font-extrabold">Panel de Administrador</div>
                  <div className="text-[11px] opacity-80">
                    Métricas, versiones y avisos globales
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4" />
            </Link>
          )}

          {/* Phase 2: Optional Encrypted Cloud Backup */}
          <div className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-[var(--acc-text)]" />
                  <span>Copia de seguridad en la nube (opcional)</span>
                </h2>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Opcional: guarda una copia cifrada de tus datos por si cambias de teléfono o
                  borras la app. Solo tú puedes abrirla con tu clave secreta.
                </p>
                <p className="text-[11px] font-medium text-slate-400 pt-0.5">
                  {backupMeta.exists
                    ? `Última copia: ${formattedBackupDate} · v${backupMeta.app_version || '6.0'} · ${(
                        (backupMeta.size_bytes || 0) / 1024
                      ).toFixed(1)} KB`
                    : 'Aún no has guardado una copia en la nube.'}
                </p>
              </div>
              {backupMeta.exists && (
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={handleDeleteCloudBackup}
                  className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                  title="Eliminar copia de la nube"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {backupError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 font-medium">
                {backupError}
              </div>
            )}
            {backupMsg && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 font-medium">
                {backupMsg}
              </div>
            )}

            <div data-tour="cloud-backup" className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setBackupError('');
                  setBackupMsg('');
                  setBackupPanel((p) => (p === 'upload' ? 'none' : 'upload'));
                }}
                className={`py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
                  backupPanel === 'upload'
                    ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                    : 'bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>Guardar copia</span>
              </button>
              <button
                type="button"
                disabled={!backupMeta.exists}
                onClick={() => {
                  setBackupError('');
                  setBackupMsg('');
                  setBackupPanel((p) => (p === 'restore' ? 'none' : 'restore'));
                }}
                className={`py-2.5 px-3 rounded-2xl text-xs font-bold flex items-center justify-center gap-1.5 border transition disabled:opacity-45 ${
                  backupPanel === 'restore'
                    ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                    : 'bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <CloudDownload className="w-3.5 h-3.5" />
                <span>Restaurar copia</span>
              </button>
            </div>

            {/* Collapsible Upload Form */}
            {backupPanel === 'upload' && (
              <form
                onSubmit={handleUploadBackup}
                className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5"
              >
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>Guardar copia cifrada</span>
                </div>
                <div className="relative">
                  <input
                    type={showUploadPass ? 'text' : 'password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={uploadPass}
                    onChange={(e) => setUploadPass(e.target.value)}
                    placeholder="Clave de cifrado (mín. 8 caracteres)"
                    className="w-full pl-3 pr-10 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUploadPass((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-500 hover:text-slate-800 transition"
                    aria-label={showUploadPass ? 'Ocultar clave' : 'Ver clave'}
                  >
                    {showUploadPass ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showUploadPass ? 'text' : 'password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={uploadPassConfirm}
                    onChange={(e) => setUploadPassConfirm(e.target.value)}
                    placeholder="Confirmar clave de cifrado"
                    className="w-full pl-3 pr-10 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowUploadPass((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-500 hover:text-slate-800 transition"
                    aria-label={showUploadPass ? 'Ocultar clave' : 'Ver clave'}
                  >
                    {showUploadPass ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[10px] text-amber-700 leading-snug">
                  Al guardar una nueva copia se borrará y reemplazará automáticamente la copia anterior en la nube.{' '}
                  Inventa una clave secreta de al menos 8 caracteres. Si la olvidas, nadie puede
                  recuperar la copia.
                </p>
                <button
                  type="submit"
                  disabled={backupBusy}
                  className="w-full py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-60"
                >
                  {backupBusy ? 'Procesando...' : 'Cifrar y guardar copia'}
                </button>
              </form>
            )}

            {/* Collapsible Restore Form */}
            {backupPanel === 'restore' && (
              <form
                onSubmit={handleRestoreBackup}
                className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5"
              >
                <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span>Restaurar copia desde la nube</span>
                </div>
                <div className="relative">
                  <input
                    type={showRestorePass ? 'text' : 'password'}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={restorePass}
                    onChange={(e) => setRestorePass(e.target.value)}
                    placeholder="Tu clave secreta de respaldo"
                    className="w-full pl-3 pr-10 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRestorePass((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-500 hover:text-slate-800 transition"
                    aria-label={showRestorePass ? 'Ocultar clave' : 'Ver clave'}
                  >
                    {showRestorePass ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={backupBusy || !backupMeta.exists}
                  className="w-full py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-xs font-bold disabled:opacity-45"
                >
                  {backupBusy ? 'Procesando...' : 'Descifrar y restaurar datos'}
                </button>
              </form>
            )}
          </div>

          {/* Compact Privacy Note */}
          <div className="rounded-2xl bg-slate-50 dark:bg-[#1C1C20] border border-slate-200/70 dark:border-white/10 px-3.5 py-2.5 flex items-center gap-2.5 text-[11px] text-slate-500 dark:text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              Cifrado local <strong>AES-256-GCM</strong> Zero-Knowledge: ni el servidor ni el
              administrador pueden ver tus saldos.
            </span>
          </div>

          {/* Delete Cloud Account (Google Play requirement) */}
          <button
            type="button"
            disabled={authBusy}
            onClick={async () => {
              const ok = await confirmDialog({
                title: '¿Eliminar tu cuenta en la nube?',
                message:
                  'Se borrarán permanentemente tu cuenta, tu perfil, tu respaldo cifrado y tus reportes en la nube. Tus datos locales en este teléfono no se eliminan.',
                confirmText: 'Sí, eliminar cuenta',
                cancelText: 'Cancelar',
                tone: 'danger',
              });
              if (!ok) return;
              setAuthBusy(true);
              try {
                await deleteMyCloudAccount();
                await refreshCloudSession();
                setBackupMeta({ exists: false });
                setBackupPanel('none');
                showToast('Tu cuenta en la nube fue eliminada.', 'success');
              } catch (err) {
                showToast(
                  err instanceof Error
                    ? err.message
                    : 'No se pudo eliminar la cuenta. Intenta de nuevo.',
                  'error'
                );
              } finally {
                setAuthBusy(false);
              }
            }}
            className="w-full py-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" />
            <span>Eliminar mi cuenta en la nube</span>
          </button>
        </div>
      )}

      {helpOpen && (
        <SpotlightTour open={helpOpen} onClose={() => setHelpOpen(false)} steps={tourSteps} />
      )}
    </div>
  );
}
