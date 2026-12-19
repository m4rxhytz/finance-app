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
  Heart,
  KeyRound,
  LayoutGrid,
  Loader2,
  Palette,
  RotateCcw,
  Search,
  Shield,
  Smartphone,
  Sparkles,
  Upload,
  User,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BalancePillsEditor } from '@/components/BalancePillsEditor';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { StyledSelect } from '@/components/StyledSelect';
import { testGeminiApiKey } from '@/lib/ai-client';
import {
  exportBackupJson,
  exportTransactionsCsv,
  importBackupJson,
  loadDemoData,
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
  | 'monedas'
  | 'notificaciones'
  | 'uso'
  | 'gemini'
  | 'respaldos';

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
  } = useApp();

  const [search, setSearch] = useState('');
  const [activeSection, setActiveSection] = useState<ActiveSection>(null);

  const [userName, setUserName] = useState(settings.userName || 'Finanzas');
  const [userLastName, setUserLastName] = useState(settings.userLastName || '');
  const [userEmail, setUserEmail] = useState(settings.userEmail || '');
  const [userInitials, setUserInitials] = useState(settings.userInitials || 'F');
  const [profileSaved, setProfileSaved] = useState(false);

  const [pinInput, setPinInput] = useState(settings.pinCode || '');
  const [apiKeyInput, setApiKeyInput] = useState(settings.geminiApiKey || '');
  const [testingKey, setTestingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [backupMsg, setBackupMsg] = useState('');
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
    if (
      sec === 'perfil' ||
      sec === 'respaldos' ||
      sec === 'seguridad' ||
      sec === 'apariencia' ||
      sec === 'monedas'
    ) {
      setActiveSection(sec);
    }
  }, [searchParams]);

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

  const handleLoadDemo = async () => {
    if (transactions.length > 0) {
      const ok = await confirmDialog({
        title: '¿Cargar datos de demostración?',
        message: 'Esto reemplazará tus cuentas y movimientos actuales por datos de ejemplo de Venezuela.',
        confirmText: 'Cargar demo',
        cancelText: 'Cancelar',
        tone: 'warning',
      });
      if (!ok) return;
    }
    await loadDemoData();
    setBackupMsg('Datos de demostración cargados.');
    showToast('Datos de demostración cargados', 'success');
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

      {/* Group 1: Perfil & Seguridad */}
      {(matches('perfil nombre apellido correo drive') ||
        matches('seguridad pin ocultar saldos')) && (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
          {matches('perfil nombre apellido correo drive') && (
            <button
              type="button"
              onClick={() => setActiveSection('perfil')}
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <User className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
                <div>
                  <div className="text-sm font-bold">Perfil</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Tu nombre, apellido, correo y respaldo
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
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
          {matches('apariencia paleta colores moneda tasa') && (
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
                    Paleta de colores, moneda y tasa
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
        matches('respaldos json csv backup demo')) && (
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

          {matches('cuenta nube cifrado respaldo supabase sesion admin') && (
            <Link
              href="/cuenta-nube"
              className="w-full px-4 py-4 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
            >
              <div className="flex items-center gap-3.5">
                <Cloud className="w-5 h-5 text-[var(--acc-text)]" />
                <div>
                  <div className="text-sm font-bold">Cuenta y Nube (Cifrado)</div>
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    Respaldo AES-256 opcional en la nube
                  </div>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>
          )}

          {matches('respaldos json csv backup demo') && (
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
                    Exportar JSON, CSV y datos demo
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
              <div className="text-xs text-slate-500">
                Finance es 100% gratis · Meta Google Play ($25)
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </Link>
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
        Finance v6.6 · Nube Cifrada
      </div>

      {/* Focused Sub-Panel Modal */}
      {activeSection && (
        <div
          onClick={() => setActiveSection(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[85vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                {activeSection === 'perfil'
                  ? 'Mi perfil'
                  : activeSection === 'seguridad'
                  ? 'Seguridad'
                  : activeSection === 'apariencia'
                  ? 'Apariencia y Moneda'
                  : activeSection === 'monedas'
                  ? 'Monedas del balance'
                  : activeSection === 'notificaciones'
                  ? 'Notificaciones'
                  : activeSection === 'uso'
                  ? 'Uso de la app'
                  : activeSection === 'gemini'
                  ? 'IA por Voz (Gemini)'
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
                <label className="flex items-center justify-between rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] p-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold">Ocultar saldos al abrir</div>
                    <div className="text-[11px] text-slate-400">
                      Muestra cuadrados privados al iniciar
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(settings.hideOnLaunch)}
                    onChange={(e) =>
                      updateSettings({
                        hideOnLaunch: e.target.checked,
                        hideBalances: e.target.checked,
                      })
                    }
                    className="accent-[var(--acc-primary)] w-4 h-4"
                  />
                </label>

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
                      onClick={() => updateSettings({ pinCode: pinInput })}
                      className="px-4 py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                    >
                      Guardar
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeSection === 'apariencia' && (
              <div className="space-y-4">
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
                <label className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 cursor-pointer">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      Notificación de tasas cada 6 horas
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      Recibe tasas (USD, EUR y USDT) y avisos de nuevas versiones sin necesidad de abrir la app.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.notificationsEnabled ?? true}
                    onChange={async (e) => {
                      const next = e.target.checked;
                      await updateSettings({ notificationsEnabled: next });
                      if (next) {
                        await requestNativeNotificationPermission();
                      }
                    }}
                    className="accent-[var(--acc-primary)] w-4 h-4 shrink-0"
                  />
                </label>

                <button
                  type="button"
                  onClick={async () => {
                    const res = await syncNowAndNotifyNative();
                    if (!res) {
                      showToast('Disponible solo en la app Android', 'info');
                      return;
                    }
                    if (res.notified) {
                      showToast('Notificación enviada: Finance: tasa actualizada', 'success');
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

                <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
                  <div className="text-[11px] text-slate-600 leading-relaxed">
                    En teléfonos <strong>Honor / Xiaomi</strong>, desactiva el ahorro de batería (o activa &ldquo;Gestionar manualmente&rdquo; en Inicio de aplicaciones) para recibir notificaciones de tasas y actualizaciones sin abrir Finance.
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

                <button
                  type="button"
                  onClick={handleLoadDemo}
                  className="w-full py-2.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold"
                >
                  Cargar datos de demostración (Venezuela)
                </button>

                {backupMsg && (
                  <div className="px-3.5 py-2.5 rounded-2xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{backupMsg}</span>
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
