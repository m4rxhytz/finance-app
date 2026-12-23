'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  BarChart2,
  Bell,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Coins,
  Database,
  Download,
  ExternalLink,
  Fingerprint,
  FlaskConical,
  Globe,
  Heart,
  Info,
  KeyRound,
  LayoutGrid,
  Loader2,
  MessageSquarePlus,
  Moon,
  Palette,
  RotateCcw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Sun,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { BalancePillsEditor } from '@/components/BalancePillsEditor';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect } from '@/components/StyledSelect';
import { testGeminiApiKey } from '@/lib/ai-client';
import {
  exportBackupJson,
  exportTransactionsCsv,
  importBackupJson,
  resetAllData,
} from '@/lib/db';
import { saveTextFile } from '@/lib/file-export';
import {
  openBatteryOptimizationSettingsNative,
  requestNativeNotificationPermission,
  syncNowAndNotifyNative,
} from '@/lib/rates-sync-native';
import type { ColorPalette, Currency, RatePreference } from '@/types/finance';

const COLOR_PALETTES: Array<{
  id: ColorPalette;
  name: string;
  desc: string;
  badge?: string;
  swatches: [string, string, string];
}> = [
  {
    id: 'graphite',
    name: 'Grafito y Carbón',
    desc: 'Limpio, neutro y moderno',
    badge: 'Base',
    swatches: ['#18181B', '#52525B', '#E4E4E7'],
  },
  {
    id: 'blue',
    name: 'Azul Marino',
    desc: 'Confianza, estabilidad y banca',
    swatches: ['#0F3D75', '#2563EB', '#DBEAFE'],
  },
  {
    id: 'green',
    name: 'Verde Esmeralda',
    desc: 'Ahorro, crecimiento y claridad',
    swatches: ['#065F46', '#10B981', '#D1FAE5'],
  },
  {
    id: 'purple',
    name: 'Morado Violeta',
    desc: 'Fintech moderna y pagos P2P',
    swatches: ['#5B21B6', '#8B5CF6', '#EDE9FE'],
  },
];

type ActiveSection =
  | null
  | 'perfil'
  | 'seguridad'
  | 'apariencia'
  | 'idioma'
  | 'beta'
  | 'monedas'
  | 'notificaciones'
  | 'uso'
  | 'gemini'
  | 'respaldos'
  | 'reportar'
  | 'sobre_mi';

function AjustesContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    accounts,
    categories,
    transactions,
    budgets,
    goals,
    debts,
    settings,
    updateSettings,
    openBankScan,
    canInstallPwa,
    installPwa,
    cloudUser,
    isCloudAdmin,
    isBetaTester,
    refreshBetaStatus,
  } = useApp();

  const [search, setSearch] = useState('');
  const [activeSection, setActiveSection] = useState<ActiveSection>(null);

  const [userName, setUserName] = useState(settings.userName || 'Finanzas');
  const [userLastName, setUserLastName] = useState(settings.userLastName || '');
  const [userEmail, setUserEmail] = useState(settings.userEmail || '');
  const [userInitials, setUserInitials] = useState(settings.userInitials || 'F');
  const [profileSaved, setProfileSaved] = useState(false);

  const [pinInput, setPinInput] = useState(settings.pinCode || '');
  const [betaCodeInput, setBetaCodeInput] = useState('');
  const [betaBusy, setBetaBusy] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState(settings.geminiApiKey || '');
  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [backupMsg, setBackupMsg] = useState('');
  const [fbKind, setFbKind] = useState<'bug' | 'suggestion' | 'other'>('bug');
  const [fbTitle, setFbTitle] = useState('');
  const [fbMessage, setFbMessage] = useState('');
  const [fbContact, setFbContact] = useState('');
  const [fbSending, setFbSending] = useState(false);
  const [myReports, setMyReports] = useState<
    Array<{ id: string; title: string; status: string; kind: string; created_at: string }>
  >([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setUserName(settings.userName || 'Finanzas');
    setUserLastName(settings.userLastName || '');
    setUserEmail(settings.userEmail || '');
    setUserInitials(settings.userInitials || 'F');
    setPinInput(settings.pinCode || '');
    setApiKeyInput(settings.geminiApiKey || '');
  }, [settings]);

  useEffect(() => {
    const sec = searchParams.get('section');
    if (sec === 'perfil') {
      router.replace('/cuenta-nube');
      return;
    }
    if (
      sec === 'respaldos' ||
      sec === 'seguridad' ||
      sec === 'apariencia' ||
      sec === 'monedas'
    ) {
      setActiveSection(sec);
    }
  }, [searchParams, router]);

  useEffect(() => {
    if (activeSection !== 'reportar' || !cloudUser) return;
    import('@/lib/cloud-service')
      .then((m) => m.listMyFeedback())
      .then((list) => setMyReports(list))
      .catch(() => undefined);
  }, [activeSection, cloudUser]);

  const q = search.trim().toLowerCase();
  const matches = (keywords: string) => !q || keywords.toLowerCase().includes(q);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = userName.trim() || 'Finanzas';
    const cleanLast = userLastName.trim();
    const autoInitials =
      userInitials.trim().slice(0, 2).toUpperCase() ||
      `${cleanName[0] || 'F'}${cleanLast[0] || ''}`.toUpperCase();
    await updateSettings({
      userName: cleanName,
      userLastName: cleanLast,
      userEmail: userEmail.trim(),
      userInitials: autoInitials,
    });
    setUserInitials(autoInitials);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 1800);
    showToast('Perfil actualizado', 'success');
  };

  const handleSaveApiKey = async () => {
    await updateSettings({ geminiApiKey: apiKeyInput.trim() });
    setKeyStatus({
      ok: true,
      msg: apiKeyInput.trim()
        ? 'API Key guardada localmente en tu teléfono.'
        : 'API Key eliminada. Se usará el motor local offline.',
    });
    showToast(apiKeyInput.trim() ? 'API Key guardada' : 'API Key eliminada', 'success');
  };

  const handleTestApiKey = async () => {
    setTestingKey(true);
    setKeyStatus(null);
    try {
      const result = await testGeminiApiKey(apiKeyInput.trim());
      if (result.ok) {
        await updateSettings({ geminiApiKey: apiKeyInput.trim() });
        setKeyStatus({ ok: true, msg: 'Conexión exitosa con Gemini 2.5 Flash.' });
      } else {
        setKeyStatus({ ok: false, msg: result.error || 'La clave no es válida.' });
      }
    } finally {
      setTestingKey(false);
    }
  };

  const handleExportJson = async () => {
    try {
      const json = await exportBackupJson();
      const filename = `finanzas-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const res = await saveTextFile(filename, json, 'application/json');
      const msg = `Respaldo guardado en ${res.location}`;
      setBackupMsg(msg);
      showToast(msg, 'success', 3400);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al guardar el respaldo.';
      setBackupMsg(msg);
      showToast(msg, 'error');
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = exportTransactionsCsv(transactions, accounts, categories);
      const filename = `finanzas-movimientos-${new Date().toISOString().slice(0, 10)}.csv`;
      const res = await saveTextFile(filename, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
      const msg = `CSV guardado en ${res.location}`;
      setBackupMsg(msg);
      showToast(msg, 'success', 3400);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al exportar CSV.';
      setBackupMsg(msg);
      showToast(msg, 'error');
    }
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importBackupJson(text);
      const msg = `Restaurado: ${result.accounts} cuentas, ${result.transactions} movimientos.`;
      setBackupMsg(msg);
      showToast(msg, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al importar el respaldo.';
      setBackupMsg(msg);
      showToast(msg, 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fbSending) return;
    setFbSending(true);
    try {
      const [cloudMod, updaterMod] = await Promise.all([
        import('@/lib/cloud-service'),
        import('@/lib/app-updater'),
      ]);
      const installed = await updaterMod.getInstalledAppVersion();
      await cloudMod.submitUserFeedback({
        kind: fbKind,
        title: fbTitle,
        message: fbMessage,
        contact: fbContact,
        appVersion: installed.versionName || '7.5',
      });
      setFbTitle('');
      setFbMessage('');
      setFbContact('');
      setFbKind('bug');
      const updatedMine = await cloudMod.listMyFeedback();
      setMyReports(updatedMine);
      setActiveSection(null);
      showToast('¡Gracias! Te avisaremos cuando tu reporte esté resuelto.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'No se pudo enviar. Revisa tu conexión.',
        'error'
      );
    } finally {
      setFbSending(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirmDialog({
      title: '¿Borrar todos los datos?',
      message: 'Se eliminarán todas tus cuentas, movimientos, presupuestos, metas y ajustes locales. Esta acción no se puede deshacer.',
      confirmText: 'Borrar todo',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await resetAllData();
    setApiKeyInput('');
    setBackupMsg('Datos borrados. Comenzando de cero.');
    showToast('Datos borrados. Comenzando de cero.', 'info');
  };

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      {/* Header matching 30_configuracion_top.png */}
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="w-10" />
      </header>

      {/* Search Config */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar configuración"
          className="w-full pl-11 pr-4 py-3 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 text-sm text-slate-900 dark:text-white focus:outline-none"
        />
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
        Configuración
      </h1>

      {/* Group 1: Cuenta y Nube & Seguridad */}
      {(matches('perfil cuenta nube nombre apellido correo respaldo sesion') ||
        matches('seguridad pin ocultar saldos')) && (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {matches('perfil cuenta nube nombre apellido correo respaldo sesion') && (
            <Link
              href="/cuenta-nube"
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Cloud className="w-5 h-5 text-[var(--acc-text)] shrink-0" />
                <div className="min-w-0">
                  <div className="text-sm font-bold">Cuenta y Nube</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                    {cloudUser
                      ? cloudUser.email
                      : 'Nombre, apellido, sesión y respaldo cifrado'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </Link>
          )}

          {matches('seguridad pin ocultar saldos') && (
            <button
              type="button"
              onClick={() => setActiveSection('seguridad')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Shield className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Seguridad</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    PIN local y privacidad de saldos
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
      )}

      {/* Group 2: Apariencia, Personalizar inicio, Monedas del balance, Notificaciones, Uso */}
      {(matches('apariencia tema claro oscuro moneda tasa') ||
        matches('personalizar inicio accesos widgets') ||
        matches('monedas balance cripto bitcoin ethereum usdt euro bolivares editar') ||
        matches('notificaciones recordatorios') ||
        matches('uso limites cuentas movimientos')) && (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {matches('apariencia tema claro oscuro paleta colores moneda tasa') && (
            <button
              type="button"
              onClick={() => setActiveSection('apariencia')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Palette className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Apariencia</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {settings.theme === 'dark' ? 'Tema oscuro (muestra)' : 'Tema claro'} · Paleta, moneda y tasa
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('personalizar inicio accesos widgets') && (
            <Link
              href="/personalizar"
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <LayoutGrid className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Personalizar inicio</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Accesos directos y widgets de pantalla
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
          )}

          {matches('monedas balance cripto bitcoin ethereum usdt euro bolivares editar') && (
            <button
              type="button"
              onClick={() => setActiveSection('monedas')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Coins className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Monedas del balance</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Editar Bs, USD, EUR, USDT y criptomonedas
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('notificaciones recordatorios') && (
            <button
              type="button"
              onClick={() => setActiveSection('notificaciones')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Bell className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Notificaciones</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Recordatorios y alertas locales
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('idioma language español ingles english') && (
            <button
              type="button"
              onClick={() => setActiveSection('idioma')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Globe className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Idioma / Language</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {settings.language === 'en' ? 'English' : 'Español (predeterminado)'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('betatester beta tester codigo inventario acceso anticipado') && (
            <button
              type="button"
              onClick={() => setActiveSection('beta')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <FlaskConical className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <div className="text-sm font-bold flex items-center gap-2">
                    <span>Programa Betatester</span>
                    {(isBetaTester || isCloudAdmin) && (
                      <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[9px] font-extrabold">
                        Activo
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {isBetaTester || isCloudAdmin
                      ? 'Funciones anticipadas e Inventario'
                      : 'Inscríbete con tu código de invitación'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('uso limites cuentas movimientos') && (
            <button
              type="button"
              onClick={() => setActiveSection('uso')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <BarChart2 className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Uso</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Conteo de registros (todo ilimitado)
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
      )}

      {/* Group 3: Detectar apps, IA Gemini & Respaldos */}
      {(matches('detectar escanear apps bancos billeteras') ||
        matches('ia gemini voz api key') ||
        matches('respaldos json csv backup')) && (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {matches('detectar escanear apps bancos billeteras') && (
            <button
              type="button"
              onClick={openBankScan}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Smartphone className="w-5 h-5 text-[var(--acc-text)]" />
                <div>
                  <div className="text-sm font-bold">Detectar apps de bancos</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Analiza tus apps para agregar cuentas rápido
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('ia gemini voz api key') && (
            <button
              type="button"
              onClick={() => setActiveSection('gemini')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Sparkles className="w-5 h-5 text-[var(--acc-text)]" />
                <div>
                  <div className="text-sm font-bold">IA por Voz (Gemini)</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    {settings.geminiApiKey ? 'Clave configurada' : 'Opcional · Motor local activo'}
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {matches('respaldos json csv backup') && (
            <button
              type="button"
              onClick={() => setActiveSection('respaldos')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Database className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Respaldos y Datos</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Exportar y restaurar copias locales JSON / CSV
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}
        </div>
      )}

      {canInstallPwa && (
        <button
          type="button"
          onClick={installPwa}
          className="w-full rounded-[22px] bg-[var(--acc-soft-bg)] border border-[var(--acc-border)] p-4 flex items-center justify-between text-[var(--acc-text)]"
        >
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5" />
            <span className="text-sm font-bold">Instalar acceso directo</span>
          </div>
          <ChevronRight className="w-4 h-4" />
        </button>
      )}

      {/* Apoya al creador */}
      {matches('apoya apoyar creador donar meta google play') && (
        <Link
          href="/apoyar"
          className="w-full rounded-[24px] bg-white border border-slate-200 p-4 flex items-center justify-between text-left hover:border-[var(--acc-border)] transition shadow-sm"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <Heart className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">Apoya al creador</div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                Finanshin es 100% gratis · Meta Google Play ($25)
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </Link>
      )}

      {/* Reportar un error o sugerencia */}
      {matches('reportar error bug sugerencia problema soporte ayuda comentario') && (
        <button
          type="button"
          onClick={() => setActiveSection('reportar')}
          className="w-full rounded-[24px] bg-white border border-slate-200 p-4 flex items-center justify-between text-left hover:border-[var(--acc-border)] transition shadow-sm"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <MessageSquarePlus className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">
                Reportar un error o sugerencia
              </div>
              <div className="text-xs text-slate-500">
                Cuéntanos si algo falló o qué te gustaría mejorar
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      )}

      {/* Sobre mí */}
      {matches('sobre mi acerca creador historia github finance') && (
        <button
          type="button"
          onClick={() => setActiveSection('sobre_mi')}
          className="w-full rounded-[24px] bg-white border border-slate-200 p-4 flex items-center justify-between text-left hover:border-[var(--acc-border)] transition shadow-sm"
        >
          <div className="flex items-center gap-3.5">
            <span className="w-9 h-9 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <Info className="w-5 h-5" />
            </span>
            <div>
              <div className="text-sm font-bold text-slate-900">Sobre mí</div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                Historia de Finanshin y enlace a GitHub
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      )}

      {/* Group 4: Comenzar de cero */}
      {matches('comenzar cero borrar reiniciar') && (
        <button
          type="button"
          onClick={handleReset}
          className="w-full rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 flex items-center justify-between text-left hover:border-rose-500/40 transition"
        >
          <div className="flex items-center gap-3.5">
            <RotateCcw className="w-5 h-5 text-[#EF4444]" />
            <div>
              <div className="text-sm font-bold text-[#EF4444]">Comenzar de cero</div>
              <div className="text-xs text-slate-500 dark:text-zinc-400">
                Borra tus datos locales del teléfono
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400" />
        </button>
      )}

      <div className="text-center text-[11px] text-slate-400 pt-2">
        Finanshin v8.0.1 · Nube Cifrada
      </div>

      {/* Focused Sub-Panel Modal */}
      {activeSection && (
        <div
          onClick={() => setActiveSection(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-white/15 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                {activeSection === 'perfil'
                  ? 'Mi perfil'
                  : activeSection === 'seguridad'
                  ? 'Seguridad'
                  : activeSection === 'apariencia'
                  ? 'Apariencia y Moneda'
                  : activeSection === 'idioma'
                  ? 'Idioma / Language'
                  : activeSection === 'beta'
                  ? 'Programa Betatester'
                  : activeSection === 'monedas'
                  ? 'Monedas del balance'
                  : activeSection === 'notificaciones'
                  ? 'Notificaciones'
                  : activeSection === 'uso'
                  ? 'Uso de la app'
                  : activeSection === 'gemini'
                  ? 'IA por Voz (Gemini)'
                  : activeSection === 'reportar'
                  ? 'Reportar un error o sugerencia'
                  : activeSection === 'sobre_mi'
                  ? 'Sobre mí'
                  : 'Respaldos y Datos'}
              </h2>
              <button
                type="button"
                onClick={() => setActiveSection(null)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeSection === 'monedas' && <BalancePillsEditor />}

            {activeSection === 'perfil' && (
              <form onSubmit={handleSaveProfile} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Nombre
                    </label>
                    <input
                      type="text"
                      value={userName}
                      onChange={(e) => setUserName(e.target.value)}
                      placeholder="Nombre"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Apellido
                    </label>
                    <input
                      type="text"
                      value={userLastName}
                      onChange={(e) => setUserLastName(e.target.value)}
                      placeholder="Apellido"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20] text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <div className="col-span-3">
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      placeholder="tu@correo.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                      Inicial
                    </label>
                    <input
                      type="text"
                      maxLength={2}
                      value={userInitials}
                      onChange={(e) => setUserInitials(e.target.value.toUpperCase())}
                      placeholder="F"
                      className="w-full px-2 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20] text-sm font-bold text-center"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200/70 dark:border-white/5 p-3 flex items-start gap-2.5 text-xs text-slate-500 dark:text-zinc-400">
                  <Cloud className="w-4 h-4 text-[var(--acc-text)] shrink-0 mt-0.5" />
                  <span>
                    Tu correo se usará próximamente para sincronizar respaldos en Google Drive. Por ahora tus datos viven de forma segura en tu teléfono.
                  </span>
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  {profileSaved ? 'Perfil guardado ✓' : 'Guardar perfil'}
                </button>
              </form>
            )}

            {activeSection === 'seguridad' && (
              <div className="space-y-4">
                <div
                  onClick={() => {
                    const next = !settings.hideOnLaunch;
                    updateSettings({ hideOnLaunch: next, hideBalances: next });
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] p-3.5 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold">Ocultar saldos al abrir</div>
                    <div className="text-[11px] text-slate-400">
                      Muestra cuadrados privados al iniciar
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(settings.hideOnLaunch)}
                    onChange={(next) =>
                      updateSettings({
                        hideOnLaunch: next,
                        hideBalances: next,
                      })
                    }
                    ariaLabel="Ocultar saldos al abrir"
                  />
                </div>

                <div
                  onClick={async () => {
                    const want = !settings.requireLockOnLaunch;
                    const hasPin = Boolean(settings.pinCode && settings.pinCode.length === 4);
                    const hasBio = Boolean(settings.biometricEnabled);
                    if (want && !hasPin && !hasBio) {
                      showToast(
                        'Primero guarda un PIN de 4 dígitos o activa tu huella dactilar.',
                        'warning'
                      );
                      return;
                    }
                    await updateSettings({ requireLockOnLaunch: want });
                    showToast(
                      want ? 'Bloqueo al abrir activado' : 'Bloqueo al abrir desactivado',
                      'success'
                    );
                  }}
                  className="flex items-center justify-between rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] p-3.5 cursor-pointer gap-3"
                >
                  <div>
                    <div className="text-xs font-bold">Pedir PIN o huella al abrir la app</div>
                    <div className="text-[11px] text-slate-400">
                      Bloquea Finanshin cada vez que inicias
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(settings.requireLockOnLaunch)}
                    onChange={async (want) => {
                      const hasPin = Boolean(settings.pinCode && settings.pinCode.length === 4);
                      const hasBio = Boolean(settings.biometricEnabled);
                      if (want && !hasPin && !hasBio) {
                        showToast(
                          'Primero guarda un PIN de 4 dígitos o activa tu huella dactilar.',
                          'warning'
                        );
                        return;
                      }
                      await updateSettings({ requireLockOnLaunch: want });
                      showToast(
                        want ? 'Bloqueo al abrir activado' : 'Bloqueo al abrir desactivado',
                        'success'
                      );
                    }}
                    ariaLabel="Pedir PIN o huella al abrir la app"
                  />
                </div>

                <div
                  onClick={async () => {
                    const want = !settings.biometricEnabled;
                    if (want) {
                      const bio =
                        typeof window !== 'undefined'
                          ? (
                              window as unknown as {
                                FinanceBiometric?: { isAvailable?: () => boolean };
                              }
                            ).FinanceBiometric
                          : undefined;
                      if (bio?.isAvailable && !bio.isAvailable()) {
                        showToast(
                          'Este teléfono no tiene huella dactilar configurada.',
                          'warning'
                        );
                        return;
                      }
                    }
                    await updateSettings({ biometricEnabled: want });
                    showToast(
                      want ? 'Lector de huellas activado' : 'Lector de huellas desactivado',
                      'success'
                    );
                  }}
                  className="flex items-center justify-between rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] p-3.5 cursor-pointer gap-3"
                >
                  <div className="flex items-start gap-2.5">
                    <Fingerprint className="w-4 h-4 text-[var(--acc-text)] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-bold">Usar lector de huellas</div>
                      <div className="text-[11px] text-slate-400">
                        Para desbloquear rápido o recuperar tu PIN
                      </div>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={Boolean(settings.biometricEnabled)}
                    onChange={async (want) => {
                      if (want) {
                        const bio =
                          typeof window !== 'undefined'
                            ? (
                                window as unknown as {
                                  FinanceBiometric?: { isAvailable?: () => boolean };
                                }
                              ).FinanceBiometric
                            : undefined;
                        if (bio?.isAvailable && !bio.isAvailable()) {
                          showToast(
                            'Este teléfono no tiene huella dactilar configurada.',
                            'warning'
                          );
                          return;
                        }
                      }
                      await updateSettings({ biometricEnabled: want });
                      showToast(
                        want ? 'Lector de huellas activado' : 'Lector de huellas desactivado',
                        'success'
                      );
                    }}
                    ariaLabel="Usar lector de huellas"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase text-slate-400">
                    PIN local de acceso (opcional, 4 dígitos)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Vacío = sin PIN"
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 text-sm tracking-widest"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        if (pinInput.length > 0 && pinInput.length < 4) {
                          showToast('El PIN debe tener exactamente 4 dígitos.', 'warning');
                          return;
                        }
                        await updateSettings({ pinCode: pinInput });
                        showToast(
                          pinInput ? 'PIN guardado correctamente' : 'PIN eliminado',
                          'success'
                        );
                      }}
                      className="px-4 py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                    >
                      Guardar
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug pt-1">
                    Si olvidas tu PIN, podrás restablecerlo con tu huella dactilar o la contraseña
                    de tu Cuenta y Nube.
                  </p>
                </div>
              </div>
            )}

            {activeSection === 'idioma' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Elige el idioma de la interfaz. Español se mantiene como predeterminado al instalar.
                </p>
                <div className="grid grid-cols-1 gap-2">
                  {[
                    { id: 'es' as const, title: 'Español', sub: 'Idioma predeterminado' },
                    { id: 'en' as const, title: 'English', sub: 'English interface' },
                  ].map((opt) => {
                    const active = (settings.language || 'es') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={async () => {
                          await updateSettings({ language: opt.id });
                          showToast(
                            opt.id === 'en' ? 'Language set to English' : 'Idioma: Español',
                            'success'
                          );
                        }}
                        className={`w-full rounded-2xl border px-4 py-3.5 flex items-center justify-between text-left transition ${
                          active
                            ? 'border-[var(--acc-border)] bg-[var(--acc-soft-bg)]/60'
                            : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20]'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                            {opt.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {opt.sub}
                          </div>
                        </div>
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                            active
                              ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                              : 'border-slate-300 dark:border-white/25'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeSection === 'beta' && (
              <div className="space-y-4">
                {isBetaTester || isCloudAdmin ? (
                  <>
                    <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                      <div className="font-extrabold flex items-center gap-1.5">
                        <FlaskConical className="w-4 h-4" />
                        <span>
                          {isCloudAdmin
                            ? 'Acceso completo de Betatester activo'
                            : '¡Eres parte del Programa Betatester!'}
                        </span>
                      </div>
                      <p className="text-[11px] opacity-90 leading-snug">
                        Tienes acceso anticipado a Inventario del hogar, la gráfica con espiral a
                        120 fps y la prueba de niveles en Perfil.
                      </p>
                    </div>

                    <div
                      onClick={async () => {
                        const next = !(settings.showInventoryTab !== false);
                        await updateSettings({ showInventoryTab: next });
                        showToast(
                          next ? 'Pestaña Inventario visible' : 'Pestaña Inventario oculta',
                          'success'
                        );
                      }}
                      className="flex items-center justify-between rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] p-3.5 cursor-pointer gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold">Mostrar pestaña Inventario</div>
                        <div className="text-[11px] text-slate-400">
                          Muestra u oculta Inventario en la barra inferior
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={settings.showInventoryTab !== false}
                        onChange={async (next) => {
                          await updateSettings({ showInventoryTab: next });
                          showToast(
                            next ? 'Pestaña Inventario visible' : 'Pestaña Inventario oculta',
                            'success'
                          );
                        }}
                        ariaLabel="Mostrar pestaña Inventario"
                      />
                    </div>
                  </>
                ) : !cloudUser ? (
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 p-4 text-center space-y-3">
                    <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                      Para unirte al Programa Betatester primero inicia sesión en{' '}
                      <strong>Cuenta y Nube</strong>.
                    </p>
                    <Link
                      href="/cuenta-nube"
                      className="inline-block px-4 py-2 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                    >
                      Ir a Cuenta y Nube
                    </Link>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!betaCodeInput.trim()) return;
                      setBetaBusy(true);
                      try {
                        const cloudMod = await import('@/lib/cloud-service');
                        const res = await cloudMod.redeemBetaTesterCode(betaCodeInput);
                        if (res.ok) {
                          setBetaCodeInput('');
                          await refreshBetaStatus();
                          await updateSettings({ isBetaTester: true, showInventoryTab: true });
                          showToast('¡Bienvenido al Programa Betatester!', 'success', 3500);
                        } else {
                          showToast(res.error || 'Código inválido.', 'error');
                        }
                      } catch {
                        showToast('No se pudo validar el código. Revisa tu conexión.', 'error');
                      } finally {
                        setBetaBusy(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                      Ingresa tu código de invitación para desbloquear funciones anticipadas como{' '}
                      <strong>Inventario</strong>, vista previa de niveles y mejoras experimentales.
                    </p>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={betaCodeInput}
                      onChange={(e) => setBetaCodeInput(e.target.value.trim())}
                      placeholder="Código de invitación"
                      className="w-full px-3.5 py-3 rounded-xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 text-sm font-bold tracking-widest text-center"
                    />
                    <button
                      type="submit"
                      disabled={betaBusy || !betaCodeInput.trim()}
                      className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-50"
                    >
                      {betaBusy ? 'Verificando...' : 'Activar acceso Betatester'}
                    </button>
                  </form>
                )}
              </div>
            )}

            {activeSection === 'apariencia' && (
              <div className="space-y-4">
                {/* Selector de Tema (2 pestañas: Claro predeterminado / Oscuro muestra) */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Modo de tema
                    </label>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-bold text-slate-500 dark:text-zinc-300">
                      Primera muestra
                    </span>
                  </div>
                  <div
                    role="tablist"
                    aria-label="Seleccionar tema"
                    className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-[#1D1D20] border border-slate-200/70 dark:border-white/10"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={(settings.theme || 'light') !== 'dark'}
                      onClick={async () => {
                        await updateSettings({ theme: 'light' });
                        showToast('Tema claro activado', 'success', 1600);
                      }}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                        (settings.theme || 'light') !== 'dark'
                          ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      <Sun className="w-4 h-4" />
                      <span>Tema claro</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={settings.theme === 'dark'}
                      onClick={async () => {
                        await updateSettings({ theme: 'dark' });
                        showToast('Tema oscuro activado (muestra)', 'success', 1800);
                      }}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-extrabold transition ${
                        settings.theme === 'dark'
                          ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      <Moon className="w-4 h-4" />
                      <span>Tema oscuro</span>
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-400 dark:text-zinc-400 leading-snug">
                    El tema claro queda por defecto al instalar. El tema oscuro está en primera muestra y seguirá puliéndose.
                  </p>
                </div>

                {/* Preset Color Palettes */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Paleta de colores
                  </label>
                  <div className="grid grid-cols-1 gap-2">
                    {COLOR_PALETTES.map((p) => {
                      const active = (settings.colorPalette || 'graphite') === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={async () => {
                            await updateSettings({ colorPalette: p.id });
                            showToast(`Tema "${p.name}" aplicado`, 'success', 1800);
                          }}
                          className={`w-full rounded-2xl border px-3.5 py-3 flex items-center justify-between gap-3 text-left transition ${
                            active
                              ? 'border-[var(--acc-border)] bg-[var(--acc-soft-bg)]/60 dark:bg-[var(--acc-soft-bg)]/70'
                              : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20]'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex items-center -space-x-2 shrink-0">
                              {p.swatches.map((hex, idx) => (
                                <span
                                  key={hex + idx}
                                  className="w-6 h-6 rounded-full border-2 border-white dark:border-[#141416] shadow-sm"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {p.name}
                                </span>
                                {p.badge && (
                                  <span className="px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-[9px] font-bold text-slate-600 dark:text-zinc-300">
                                    {p.badge}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {p.desc}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                              active
                                ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                                : 'border-slate-300 dark:border-white/25'
                            }`}
                          >
                            {active && <Check className="w-3 h-3" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Moneda de cálculo principal
                  </label>
                  <StyledSelect
                    title="Moneda de cálculo principal"
                    value={settings.displayCurrency}
                    onChange={(val) => updateSettings({ displayCurrency: val as Currency })}
                    options={[
                      { value: 'USD', label: 'Dólares (USD)', subtitle: 'Moneda base estable' },
                      { value: 'VES', label: 'Bolívares (VES)', subtitle: 'Moneda local' },
                      { value: 'USDT', label: 'USDT', subtitle: 'Referencia cripto' },
                      { value: 'EUR', label: 'Euros (EUR)', subtitle: 'Tasa oficial BCV' },
                    ]}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                    Tasa de referencia por defecto
                  </label>
                  <StyledSelect
                    title="Tasa de referencia por defecto"
                    value={settings.ratePreference}
                    onChange={(val) => updateSettings({ ratePreference: val as RatePreference })}
                    options={[
                      { value: 'bcv', label: 'Dólar BCV', subtitle: 'Tasa oficial' },
                      { value: 'usdt', label: 'USDT / Paralelo', subtitle: 'Mercado P2P' },
                      { value: 'custom', label: 'Personalizada', subtitle: 'Valor definido por ti' },
                    ]}
                  />
                </div>
              </div>
            )}

            {activeSection === 'notificaciones' && (
              <div className="space-y-3">
                <div
                  onClick={async () => {
                    const next = !(settings.notificationsEnabled ?? true);
                    await updateSettings({ notificationsEnabled: next });
                    if (next) {
                      await requestNativeNotificationPermission();
                    }
                  }}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200/80 dark:border-white/10 p-3.5 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      Notificación de tasas cada 6 horas
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug mt-0.5">
                      Recibe tasas (USD, EUR y USDT) y avisos de nuevas versiones sin necesidad de abrir la app.
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={settings.notificationsEnabled ?? true}
                    onChange={async (next) => {
                      await updateSettings({ notificationsEnabled: next });
                      if (next) {
                        await requestNativeNotificationPermission();
                      }
                    }}
                    ariaLabel="Notificación de tasas cada 6 horas"
                  />
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await syncNowAndNotifyNative();
                    if (!res) {
                      showToast('Disponible solo en la app Android', 'info');
                      return;
                    }
                    if (res.notified) {
                      showToast('Notificación enviada: Finanshin: tasa actualizada', 'success');
                    } else {
                      await requestNativeNotificationPermission();
                      showToast('Activa el permiso de notificaciones en Android', 'warning');
                    }
                  }}
                  className="w-full py-2.5 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold flex items-center justify-center gap-2 active:scale-[0.99] transition"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Probar notificación de tasas ahora</span>
                </button>

                <div className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5">
                  <div className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                    En teléfonos <strong>Honor / Xiaomi</strong>, desactiva el ahorro de batería (o activa &ldquo;Gestionar manualmente&rdquo; en Inicio de aplicaciones) para recibir notificaciones de tasas y actualizaciones sin abrir Finanshin.
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await openBatteryOptimizationSettingsNative();
                      if (!ok) {
                        showToast('Disponible solo en la app Android', 'info');
                      }
                    }}
                    className="w-full py-2 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-bold hover:bg-slate-100 transition"
                  >
                    Permitir en segundo plano (Honor / Xiaomi)
                  </button>
                </div>
              </div>
            )}

            {activeSection === 'uso' && (
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'Cuentas', count: accounts.length },
                  { label: 'Movimientos', count: transactions.length },
                  { label: 'Categorías', count: categories.length },
                  { label: 'Presupuestos', count: budgets.length },
                  { label: 'Metas', count: goals.length },
                  { label: 'Cobrar / Pagar', count: debts.length },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] p-3"
                  >
                    <div className="text-[11px] text-slate-400">{row.label}</div>
                    <div className="text-base font-extrabold tabular-nums">
                      {row.count} <span className="text-[10px] font-medium text-[var(--acc-text)]">· Ilimitado</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeSection === 'gemini' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Clave personal opcional</span>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--acc-text)]"
                  >
                    Clave gratis
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder="AIzaSy... (solo se guarda en tu dispositivo)"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1D1D20] text-xs font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleSaveApiKey}
                    className="py-2.5 rounded-full bg-slate-200 dark:bg-[#242428] text-xs font-semibold"
                  >
                    Guardar clave
                  </button>
                  <button
                    type="button"
                    onClick={handleTestApiKey}
                    disabled={testingKey || !apiKeyInput.trim()}
                    className="py-2.5 rounded-full bg-[var(--acc-primary)] disabled:opacity-50 text-[var(--acc-on-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    {testingKey && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Probar clave
                  </button>
                </div>
                {keyStatus && (
                  <div
                    className={`px-3.5 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-2 ${
                      keyStatus.ok
                        ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]'
                        : 'bg-[#FDECEC] text-[#DC2626] dark:bg-rose-500/15 dark:text-rose-400'
                    }`}
                  >
                    {keyStatus.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{keyStatus.msg}</span>
                  </div>
                )}
              </div>
            )}

            {activeSection === 'respaldos' && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#1D1D20] text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                    Descargar Backup JSON
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#1D1D20] text-xs font-semibold"
                  >
                    <Upload className="w-3.5 h-3.5 text-sky-400" />
                    Restaurar desde JSON
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleImportJson}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-[#1D1D20] text-xs font-semibold"
                  >
                    <Download className="w-3.5 h-3.5 text-teal-400" />
                    Exportar CSV (Excel)
                  </button>
                </div>

                {backupMsg && (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{backupMsg}</span>
                  </div>
                )}
              </div>
            )}

            {activeSection === 'reportar' && !cloudUser && (
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-center space-y-3">
                <span className="w-11 h-11 rounded-2xl bg-white border border-slate-200 text-[var(--acc-text)] flex items-center justify-center mx-auto">
                  <Cloud className="w-5 h-5" />
                </span>
                <div className="space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Cuenta y Nube requerida
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Para enviar un reporte o sugerencia necesitas iniciar sesión en{' '}
                    <strong>Cuenta y Nube</strong>. Así podremos avisarte cuando esté resuelto.
                  </p>
                </div>
                <Link
                  href="/cuenta-nube"
                  onClick={() => setActiveSection(null)}
                  className="inline-block w-full py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  Ir a Cuenta y Nube
                </Link>
              </div>
            )}

            {activeSection === 'reportar' && cloudUser && (
              <div className="space-y-4">
              <form onSubmit={handleSubmitFeedback} className="space-y-3">
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-1 grid grid-cols-3 gap-1">
                  {[
                    { id: 'bug', label: 'Error / Bug' },
                    { id: 'suggestion', label: 'Sugerencia' },
                    { id: 'other', label: 'Otro' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFbKind(opt.id as 'bug' | 'suggestion' | 'other')}
                      className={`py-2 rounded-xl text-xs font-bold transition ${
                        fbKind === opt.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-500'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={fbTitle}
                  onChange={(e) => setFbTitle(e.target.value)}
                  placeholder="Resumen corto (ej. Error al abrir gráfica)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />

                <textarea
                  rows={4}
                  required
                  minLength={5}
                  maxLength={2000}
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  placeholder="Describe qué pasó, en qué pantalla estabas o qué idea tienes..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />

                <input
                  type="text"
                  maxLength={120}
                  value={fbContact}
                  onChange={(e) => setFbContact(e.target.value)}
                  placeholder="Correo o usuario (opcional, por si deseas respuesta)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                />

                <p className="text-[11px] text-slate-400 leading-snug">
                  Solo se adjunta tu versión de Finanshin y tipo de dispositivo. Nunca tus datos
                  financieros ni saldos.
                </p>

                <button
                  type="submit"
                  disabled={fbSending}
                  className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold disabled:opacity-60"
                >
                  {fbSending ? 'Enviando...' : 'Enviar reporte'}
                </button>
              </form>

              {myReports.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
                    Tus reportes enviados
                  </div>
                  <div className="space-y-2">
                    {myReports.slice(0, 5).map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            {r.title}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {new Date(r.created_at).toLocaleDateString('es-VE')}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            r.status === 'resolved'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : r.status === 'in_progress'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-slate-200/70 text-slate-600'
                          }`}
                        >
                          {r.status === 'resolved'
                            ? 'Resuelto'
                            : r.status === 'in_progress'
                            ? 'En revisión'
                            : 'Pendiente'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </div>
            )}

            {activeSection === 'sobre_mi' && (
              <div className="space-y-4">
                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5 text-center space-y-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/logo-wordmark.png"
                    alt="Finanshin"
                    className="h-7 w-auto mx-auto rounded-[8px] shadow-sm object-contain"
                  />
                  <p className="text-sm text-slate-700 leading-relaxed">
                    Soy una persona que quería mantener sus finanzas en orden sin tener que pagar
                    una suscripción cada tanto para tener que hacer una cosa básica
                  </p>
                </div>

                <a
                  href="https://github.com/m4rxhytz/finance-app"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    window.open(
                      'https://github.com/m4rxhytz/finance-app',
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  className="w-full rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-3 hover:border-[var(--acc-border)] transition shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#18181B] text-white flex items-center justify-center shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        className="w-5 h-5"
                        aria-hidden="true"
                      >
                        <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                      </svg>
                    </span>
                    <div className="min-w-0 text-left">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        GitHub de Finanshin
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        m4rxhytz/finance-app · Código abierto y versiones
                      </div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                </a>

                <a
                  href="https://m4rxhytz.github.io/finance-app/privacy.html"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    window.open(
                      'https://m4rxhytz.github.io/finance-app/privacy.html',
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                  className="w-full rounded-2xl bg-white dark:bg-[#1C1C20] border border-slate-200 dark:border-white/10 p-4 flex items-center justify-between gap-3 hover:border-[var(--acc-border)] transition shadow-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 text-left">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Política de privacidad
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                        Cómo protegemos tus datos y eliminación de cuenta
                      </div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AjustesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-xs text-slate-400">
          Cargando configuración...
        </div>
      }
    >
      <AjustesContent />
    </Suspense>
  );
}
