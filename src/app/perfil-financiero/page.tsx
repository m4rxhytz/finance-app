'use client';

import dynamic from 'next/dynamic';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Award,
  Calendar,
  Camera,
  Check,
  ChevronLeft,
  Coins,
  Flame,
  Gauge,
  HelpCircle,
  Lock,
  Moon,
  MoreVertical,
  Pencil,
  Plus,
  Receipt,
  ShoppingBag,
  Tag,
  Trash2,
  TrendingUp,
  Utensils,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import type { SpotlightStep } from '@/components/SpotlightTour';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { convertAmount, formatCurrency } from '@/lib/rates';

const SpotlightTour = dynamic(
  () => import('@/components/SpotlightTour').then((m) => m.SpotlightTour),
  { ssr: false }
);

const LEVELS = [
  {
    level: 1,
    minTx: 0,
    title: 'En formación',
    groupTitle: 'Hábitos base',
    unlocks: ['Comer fuera', 'Gasto nocturno', 'Cada cuánto compras'],
  },
  {
    level: 2,
    minTx: 10,
    title: 'Perfil activo',
    groupTitle: 'Patrones de consumo',
    unlocks: ['Categoría dominante', 'Ticket promedio', 'Día más gastador'],
  },
  {
    level: 3,
    minTx: 25,
    title: 'Estratega',
    groupTitle: 'Ahorro y moneda',
    unlocks: ['Tasa de ahorro', 'Preferencia de moneda', 'Constancia'],
  },
  {
    level: 4,
    minTx: 50,
    title: 'Control total',
    groupTitle: 'Perfil avanzado',
    unlocks: ['Personalidad financiera', 'Ritmo mensual estimado'],
  },
] as const;

const WEEKDAYS_ES = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

const DINING_KEYWORDS = [
  'restaurante',
  'café',
  'cafe',
  'comer fuera',
  'delivery',
  'snacks',
  'snack',
  'comida',
  'bar',
  'almuerzo',
  'cena',
  'postre',
];

function cropSquareToDataUrl(file: File, size = 320, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Imagen inválida'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no soportado'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function parseIsoDateLocal(iso: string): Date | null {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function getLevelForTxCount(txCount: number): number {
  if (txCount >= 50) return 4;
  if (txCount >= 25) return 3;
  if (txCount >= 10) return 2;
  return 1;
}

function computeInitials(firstName: string, lastName: string): string {
  const f = firstName.trim();
  const l = lastName.trim();
  if (f && l) return (f[0] + l[0]).toUpperCase();
  if (f) return f[0].toUpperCase();
  if (l) return l[0].toUpperCase();
  return 'F';
}

export default function PerfilFinancieroPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const {
    transactions,
    categories,
    rates,
    settings,
    updateSettings,
    openQuickEntry,
    isCloudAdmin,
    isBetaTester,
  } = useApp();

  const canTestLevels = Boolean(isCloudAdmin || isBetaTester);
  const [previewLevel, setPreviewLevel] = useState<number | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  const perfilTourSteps: SpotlightStep[] = useMemo(
    () => [
      {
        target: 'perfil-avatar',
        title: 'Foto y nombre personal',
        description:
          'Toca el círculo para elegir tu foto o toca tu nombre para editarlo cuando quieras.',
        padding: 8,
        radius: 28,
      },
      {
        target: 'perfil-levels',
        title: 'Niveles progresivos',
        description:
          'Cada movimiento que registras suma +1 para subir de nivel y desbloquear nuevos análisis de tus hábitos.',
        padding: 6,
        radius: 24,
      },
      {
        target: 'perfil-traits',
        title: 'Lo que te define',
        description:
          'Aquí ves tus hábitos reales: comer fuera, gasto nocturno, frecuencia de compra, ahorro y más.',
        padding: 6,
        radius: 22,
      },
    ],
    []
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [nameModalOpen, setNameModalOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [lastNameDraft, setLastNameDraft] = useState('');
  const [selectedLevelInfo, setSelectedLevelInfo] = useState<number | null>(null);
  const [savingPhoto, setSavingPhoto] = useState(false);

  const stats = useMemo(() => {
    const txCount = transactions.length;
    const level = getLevelForTxCount(txCount);
    const currentLevelMeta = LEVELS[level - 1];
    const nextLevelMeta = level < 4 ? LEVELS[level] : null;

    const progressPct = nextLevelMeta
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((txCount - currentLevelMeta.minTx) /
                (nextLevelMeta.minTx - currentLevelMeta.minTx)) *
                100
            )
          )
        )
      : 100;

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const catTotals = new Map<string, { name: string; totalUsd: number }>();
    const weekdayTotals = [0, 0, 0, 0, 0, 0, 0];
    const activeDatesSet = new Set<string>();

    let expenseCount = 0;
    let totalExpUsd = 0;
    let totalIncUsd = 0;
    let diningOutUsd = 0;
    let diningOutCount = 0;
    let nightExpenseCount = 0;
    let vesExpUsd = 0;
    let fxExpUsd = 0;
    let minExpTime: number | null = null;
    let maxExpTime: number | null = null;

    for (const tx of transactions) {
      if (tx.date) activeDatesSet.add(tx.date);

      const amountUsd = convertAmount(
        tx.amount,
        tx.currency,
        'USD',
        rates,
        settings.ratePreference
      );

      if (tx.type === 'income') {
        totalIncUsd += amountUsd;
      } else if (tx.type === 'expense') {
        expenseCount += 1;
        totalExpUsd += amountUsd;

        if (tx.currency === 'VES') vesExpUsd += amountUsd;
        else fxExpUsd += amountUsd;

        const catName = catMap.get(tx.categoryId || '')?.name || 'Sin categoría';
        const lowerCat = catName.toLowerCase();
        const isDining = DINING_KEYWORDS.some((kw) => lowerCat.includes(kw));
        if (isDining) {
          diningOutUsd += amountUsd;
          diningOutCount += 1;
        }

        const prevCat = catTotals.get(tx.categoryId || 'none');
        catTotals.set(tx.categoryId || 'none', {
          name: catName,
          totalUsd: (prevCat?.totalUsd ?? 0) + amountUsd,
        });

        const createdDate = tx.createdAt ? new Date(tx.createdAt) : null;
        if (createdDate && !Number.isNaN(createdDate.getTime())) {
          const hour = createdDate.getHours();
          if (hour >= 19 || hour < 5) {
            nightExpenseCount += 1;
          }
        }

        const txLocalDate = tx.date ? parseIsoDateLocal(tx.date) : null;
        if (txLocalDate) {
          weekdayTotals[txLocalDate.getDay()] += amountUsd;
          const t = txLocalDate.getTime();
          if (minExpTime === null || t < minExpTime) minExpTime = t;
          if (maxExpTime === null || t > maxExpTime) maxExpTime = t;
        }
      }
    }

    const diningPct = totalExpUsd > 0 ? Math.round((diningOutUsd / totalExpUsd) * 100) : 0;

    const nightPct =
      expenseCount > 0 ? Math.round((nightExpenseCount / expenseCount) * 100) : 0;
    const nightLabel =
      expenseCount === 0
        ? 'Sin datos'
        : nightPct > 45
        ? 'Alto'
        : nightPct >= 20
        ? 'Moderado'
        : 'Bajo';

    const spanDays =
      minExpTime !== null && maxExpTime !== null
        ? Math.max(1, Math.round((maxExpTime - minExpTime) / 86_400_000) + 1)
        : 1;
    const avgDaysBetween = expenseCount > 0 ? spanDays / expenseCount : 0;
    const weeklyFreq =
      expenseCount > 0 ? Number(((expenseCount / spanDays) * 7).toFixed(1)) : 0;
    const purchaseCadence =
      expenseCount === 0
        ? 'Sin registros'
        : avgDaysBetween < 1.3
        ? 'Casi diario'
        : `Cada ${Number(avgDaysBetween.toFixed(1))} días`;

    // Nivel 2
    let topCatName = 'Sin datos';
    let topCatPct = 0;
    if (totalExpUsd > 0 && catTotals.size > 0) {
      let best = { name: 'Sin categoría', totalUsd: -1 };
      catTotals.forEach((entry) => {
        if (entry.totalUsd > best.totalUsd) best = entry;
      });
      topCatName = best.name;
      topCatPct = Math.round((best.totalUsd / totalExpUsd) * 100);
    }

    const avgTicketUsd = expenseCount > 0 ? totalExpUsd / expenseCount : 0;

    let topWeekday = 'Sin datos';
    let topWeekdayTotal = 0;
    weekdayTotals.forEach((sum, idx) => {
      if (sum > topWeekdayTotal) {
        topWeekdayTotal = sum;
        topWeekday = WEEKDAYS_ES[idx];
      }
    });

    // Nivel 3
    const savingsRate =
      totalIncUsd > 0
        ? Math.max(0, Math.round(((totalIncUsd - totalExpUsd) / totalIncUsd) * 100))
        : 0;
    const totalCurrencyExp = vesExpUsd + fxExpUsd;
    const vesPct =
      totalCurrencyExp > 0 ? Math.round((vesExpUsd / totalCurrencyExp) * 100) : 0;
    const fxPct = totalCurrencyExp > 0 ? 100 - vesPct : 0;
    const activeDays = activeDatesSet.size;

    // Nivel 4
    let archetype = 'Perfil Equilibrado';
    let archetypeDesc = 'Mantienes un ritmo de gasto estable y variado.';
    if (savingsRate >= 25 && totalIncUsd > 0) {
      archetype = 'Estratega del Ahorro';
      archetypeDesc = 'Priorizas guardar parte importante de tus ingresos.';
    } else if (diningPct >= 30 && diningOutCount > 0) {
      archetype = 'Amante del Buen Comer';
      archetypeDesc = 'Gran parte de tu presupuesto se va en comida fuera.';
    } else if (nightPct >= 35 && nightExpenseCount > 0) {
      archetype = 'Nocturno Impulsivo';
      archetypeDesc = 'Concentras buena parte de tus compras en la noche.';
    }

    const dailyPaceUsd = expenseCount > 0 ? totalExpUsd / spanDays : 0;
    const projectedMonthlyUsd = dailyPaceUsd * 30;

    const unlockedTraitsCount = LEVELS.filter((l) => level >= l.level).reduce(
      (sum, l) => sum + l.unlocks.length,
      0
    );

    return {
      txCount,
      expenseCount,
      level,
      currentLevelMeta,
      nextLevelMeta,
      progressPct,
      diningPct,
      diningOutCount,
      nightPct,
      nightLabel,
      nightExpenseCount,
      purchaseCadence,
      weeklyFreq,
      topCatName,
      topCatPct,
      avgTicketUsd,
      topWeekday,
      savingsRate,
      vesPct,
      fxPct,
      activeDays,
      archetype,
      archetypeDesc,
      projectedMonthlyUsd,
      unlockedTraitsCount,
    };
  }, [transactions, categories, rates, settings.ratePreference]);

  const effectiveLevel = canTestLevels && previewLevel !== null ? previewLevel : stats.level;
  const activeInfoLevel = selectedLevelInfo ?? effectiveLevel;
  const activeInfoMeta = LEVELS[activeInfoLevel - 1];

  const fullName =
    [settings.userName, settings.userLastName].filter(Boolean).join(' ').trim() ||
    'Tu perfil';
  const firstName = settings.userName?.trim() || 'Usuario';

  const triggerPhotoPicker = () => {
    setMenuOpen(false);
    fileInputRef.current?.click();
  };

  const openNameEditor = () => {
    setMenuOpen(false);
    setNameDraft(settings.userName || '');
    setLastNameDraft(settings.userLastName || '');
    setNameModalOpen(true);
  };

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    const cleanFirst = nameDraft.trim();
    const cleanLast = lastNameDraft.trim();
    if (!cleanFirst) {
      showToast('Escribe tu nombre para guardarlo', 'warning');
      return;
    }
    const initials = computeInitials(cleanFirst, cleanLast);
    await updateSettings({
      userName: cleanFirst,
      userLastName: cleanLast,
      userInitials: initials,
    });
    setNameModalOpen(false);
    showToast('Nombre actualizado', 'success');
  };

  const handlePhotoSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSavingPhoto(true);
    try {
      const dataUrl = await cropSquareToDataUrl(file, 320, 0.8);
      await updateSettings({ userPhotoDataUrl: dataUrl });
      showToast('Foto de perfil actualizada', 'success');
    } catch {
      showToast('No se pudo cargar esa imagen', 'error');
    } finally {
      setSavingPhoto(false);
    }
  };

  const handleRemovePhoto = async () => {
    setMenuOpen(false);
    const ok = await confirmDialog({
      title: 'Quitar foto de perfil',
      message: 'Se volverán a mostrar tus iniciales en Inicio, Menú y Perfil.',
      confirmText: 'Quitar foto',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await updateSettings({ userPhotoDataUrl: '' });
    showToast('Foto eliminada', 'info');
  };

  return (
    <div className="px-4 pt-3 pb-8 space-y-5 relative">
      {menuOpen && (
        <div
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-20"
          aria-hidden="true"
        />
      )}

      {/* Header */}
      <header className="flex items-center justify-between relative z-30">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-800 shadow-sm active:scale-95 transition"
          aria-label="Volver"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold text-slate-900">Perfil</h1>
        <div className="flex items-center gap-2 relative">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
            aria-label="Ayuda de Perfil"
          >
            <span className="text-[16px] font-black leading-none select-none">?</span>
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-800 shadow-sm active:scale-95 transition"
            aria-label="Opciones del perfil"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-12 z-30 w-52 rounded-2xl bg-white border border-slate-200 shadow-xl p-1.5 space-y-0.5">
              <button
                type="button"
                onClick={openNameEditor}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 active:bg-slate-100 text-left transition"
              >
                <Pencil className="w-4 h-4 text-slate-500" />
                <span>Editar nombre</span>
              </button>
              <button
                type="button"
                onClick={triggerPhotoPicker}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 active:bg-slate-100 text-left transition"
              >
                <Camera className="w-4 h-4 text-slate-500" />
                <span>Cambiar foto</span>
              </button>
              {settings.userPhotoDataUrl && (
                <button
                  type="button"
                  onClick={handleRemovePhoto}
                  className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50 active:bg-rose-100 text-left transition"
                >
                  <Trash2 className="w-4 h-4 text-rose-500" />
                  <span>Quitar foto</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setHelpOpen(true);
                }}
                className="w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 active:bg-slate-100 text-left transition border-t border-slate-100 mt-0.5 pt-2.5"
              >
                <HelpCircle className="w-4 h-4 text-slate-500" />
                <span>Ayuda</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Top Section: Tappable Circular User Photo */}
      <section data-tour="perfil-avatar" className="flex flex-col items-center text-center pt-1 pb-1">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePhotoSelected}
        />

        <div className="relative">
          <button
            type="button"
            onClick={triggerPhotoPicker}
            disabled={savingPhoto}
            className="w-28 h-28 rounded-full p-1 bg-white border-2 border-[var(--acc-border)] shadow-md active:scale-[0.98] transition block"
            aria-label="Cambiar foto de perfil"
          >
            <div className="w-full h-full rounded-full overflow-hidden bg-gradient-to-br from-[#18181B] via-[#27272A] to-[#52525B] flex items-center justify-center">
              {settings.userPhotoDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={settings.userPhotoDataUrl}
                  alt="Foto de perfil"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-3xl font-extrabold tracking-wide text-white">
                  {settings.userInitials || 'F'}
                </span>
              )}
            </div>
          </button>

          <button
            type="button"
            onClick={triggerPhotoPicker}
            disabled={savingPhoto}
            className="absolute bottom-0.5 right-0.5 w-9 h-9 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-2 border-white shadow-md flex items-center justify-center active:scale-95 transition"
            aria-label="Subir foto"
          >
            <Camera className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={openNameEditor}
          className="mt-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl hover:bg-slate-100 active:scale-[0.98] transition"
          aria-label="Editar nombre"
        >
          <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
            {fullName}
          </h2>
          <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>
      </section>

      {/* Dedicated Levels Section (separate from Photo) */}
      <section data-tour="perfil-levels" className="rounded-[24px] bg-white border border-slate-200 p-4 space-y-3.5 shadow-sm">
        {canTestLevels && (
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-white/5 flex-wrap">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Probar niveles (Beta)
            </span>
            <div className="flex items-center gap-1">
              {[null, 1, 2, 3, 4].map((lv) => (
                <button
                  key={String(lv)}
                  type="button"
                  onClick={() => setPreviewLevel(lv)}
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition ${
                    previewLevel === lv
                      ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {lv === null ? 'Real' : `N${lv}`}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Niveles</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {stats.txCount}{' '}
              {stats.txCount === 1 ? 'movimiento' : 'movimientos'} ·{' '}
              {stats.nextLevelMeta ? (
                <span className="whitespace-nowrap">
                  Faltan {stats.nextLevelMeta.minTx - stats.txCount} para Nivel{' '}
                  {stats.nextLevelMeta.level}
                </span>
              ) : (
                'Nivel máximo alcanzado'
              )}
            </p>
          </div>
          <span className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
            Nivel {stats.level} de 4
          </span>
        </div>

        {/* Linear progress bar */}
        <div className="space-y-1.5">
          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--acc-primary)] transition-all duration-300"
              style={{ width: `${stats.progressPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-400 font-medium">
            <span className="tabular-nums">
              {stats.nextLevelMeta
                ? `${stats.txCount} / ${stats.nextLevelMeta.minTx} mov.`
                : `${stats.txCount} mov.`}
            </span>
            <span className="tabular-nums">{stats.progressPct}%</span>
          </div>
        </div>

        {/* 4-step Level Track */}
        <div className="grid grid-cols-4 gap-2">
          {LEVELS.map((lv) => {
            const reached = effectiveLevel >= lv.level;
            const isSelected = activeInfoLevel === lv.level;
            return (
              <button
                key={lv.level}
                type="button"
                onClick={() => setSelectedLevelInfo(lv.level)}
                className={`rounded-2xl border px-2 py-2.5 flex flex-col items-center gap-1 transition ${
                  isSelected
                    ? 'border-[var(--acc-primary)] bg-[var(--acc-soft-bg)]'
                    : reached
                    ? 'border-slate-200 bg-slate-50'
                    : 'border-dashed border-slate-200 bg-white'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center ${
                    reached
                      ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                      : 'bg-slate-100 text-slate-400'
                  }`}
                >
                  {reached ? <Check className="w-3.5 h-3.5" /> : <Lock className="w-3 h-3" />}
                </span>
                <span className="text-[11px] font-extrabold text-slate-900">
                  Nv. {lv.level}
                </span>
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {lv.minTx}+ mov.
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected level detail strip */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-600 flex items-start justify-between gap-3">
          <div className="space-y-0.5">
            <span className="font-bold text-slate-900">
              Nivel {activeInfoMeta.level} · {activeInfoMeta.groupTitle}
            </span>
            <p className="text-[11px] text-slate-500 leading-snug">
              Desbloquea: {activeInfoMeta.unlocks.join(', ')}.
            </p>
          </div>
          <span
            className={`shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full ${
              effectiveLevel >= activeInfoMeta.level
                ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]'
                : 'bg-slate-200/70 text-slate-500'
            }`}
          >
            {effectiveLevel >= activeInfoMeta.level ? 'Activo' : 'Bloqueado'}
          </span>
        </div>

        {/* Quick CTA to log movements */}
        <button
          type="button"
          onClick={() => openQuickEntry({ tab: 'manual', type: 'expense' })}
          className="w-full py-2.5 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold flex items-center justify-center gap-1.5 active:scale-[0.99] transition"
        >
          <Plus className="w-4 h-4" />
          Registrar movimiento
        </button>
      </section>

      {/* Bottom Half: Progressive "Esto es lo que te define" */}
      <section data-tour="perfil-traits" className="space-y-4 pt-1">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold tracking-tight text-slate-900">
            {firstName}, esto es lo que te define
          </h3>
          <span className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] border border-[var(--acc-border)]">
            {stats.unlockedTraitsCount} de 11 rasgos
          </span>
        </div>

        {/* Nivel 1 — Always unlocked */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-bold text-slate-700">
              Nivel 1 · Hábitos base
            </span>
            <span className="text-[10px] font-bold text-[var(--acc-text)]">
              Desbloqueado
            </span>
          </div>

          <div className="rounded-[22px] bg-white border border-slate-200 divide-y divide-slate-100 shadow-sm">
            {/* Comer fuera */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <Utensils className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">Comer fuera</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {stats.diningOutCount > 0
                      ? `${stats.diningOutCount} ${stats.diningOutCount === 1 ? 'vez' : 'veces'} en restaurantes, café o delivery`
                      : 'Sin gastos de comida fuera aún'}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                {stats.diningPct}%
              </span>
            </div>

            {/* Gasto nocturno */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Moon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">Gasto nocturno</div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {stats.expenseCount > 0
                      ? `${stats.nightExpenseCount} egresos entre 7:00 p. m. y 5:00 a. m.`
                      : 'Se mide con la hora de tus egresos'}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums text-right">
                {stats.nightPct}% · {stats.nightLabel}
              </span>
            </div>

            {/* Cada cuánto compras */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900">
                    Cada cuánto compras
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {stats.expenseCount > 0
                      ? `${stats.weeklyFreq} compras por semana`
                      : 'Registra egresos para calcular tu ritmo'}
                  </div>
                </div>
              </div>
              <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                {stats.purchaseCadence}
              </span>
            </div>
          </div>
        </div>

        {/* Nivel 2 — Patrones de consumo */}
        {effectiveLevel >= 2 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-700">
                Nivel 2 · Patrones de consumo
              </span>
              <span className="text-[10px] font-bold text-[var(--acc-text)]">
                Desbloqueado
              </span>
            </div>

            <div className="rounded-[22px] bg-white border border-slate-200 divide-y divide-slate-100 shadow-sm">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Tag className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      Categoría dominante
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {stats.topCatName}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                  {stats.topCatPct}%
                </span>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">Ticket promedio</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Gasto promedio por egreso
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(stats.avgTicketUsd, 'USD')}
                </span>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Calendar className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      Día más gastador
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Día con mayor monto gastado
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-slate-900">
                  {stats.topWeekday}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <LockedTierCard
            level={2}
            groupTitle="Patrones de consumo"
            remaining={10 - stats.txCount}
            unlocks={LEVELS[1].unlocks}
          />
        )}

        {/* Nivel 3 — Ahorro y moneda */}
        {effectiveLevel >= 3 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-700">
                Nivel 3 · Ahorro y moneda
              </span>
              <span className="text-[10px] font-bold text-[var(--acc-text)]">
                Desbloqueado
              </span>
            </div>

            <div className="rounded-[22px] bg-white border border-slate-200 divide-y divide-slate-100 shadow-sm">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">Tasa de ahorro</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Porcentaje conservado de tus ingresos
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                  {stats.savingsRate}%
                </span>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      Preferencia de moneda
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Distribución de tus egresos
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-extrabold text-slate-900 tabular-nums">
                  Bs {stats.vesPct}% · $ {stats.fxPct}%
                </span>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">Constancia</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Días con movimientos registrados
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                  {stats.activeDays} días
                </span>
              </div>
            </div>
          </div>
        ) : (
          <LockedTierCard
            level={3}
            groupTitle="Ahorro y moneda"
            remaining={25 - stats.txCount}
            unlocks={LEVELS[2].unlocks}
          />
        )}

        {/* Nivel 4 — Perfil avanzado */}
        {effectiveLevel >= 4 ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-700">
                Nivel 4 · Perfil avanzado
              </span>
              <span className="text-[10px] font-bold text-[var(--acc-text)]">
                Desbloqueado
              </span>
            </div>

            <div className="rounded-[22px] bg-white border border-slate-200 divide-y divide-slate-100 shadow-sm">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center shrink-0">
                    <Award className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      {stats.archetype}
                    </div>
                    <div className="text-[11px] text-slate-500 leading-snug">
                      {stats.archetypeDesc}
                    </div>
                  </div>
                </div>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                    <Gauge className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      Ritmo mensual estimado
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      Proyección a 30 días según tu ritmo
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-sm font-extrabold text-slate-900 tabular-nums">
                  {formatCurrency(stats.projectedMonthlyUsd, 'USD')}
                </span>
              </div>
            </div>
          </div>
        ) : (
          <LockedTierCard
            level={4}
            groupTitle="Perfil avanzado"
            remaining={50 - stats.txCount}
            unlocks={LEVELS[3].unlocks}
          />
        )}
      </section>

      {helpOpen && (
        <SpotlightTour
          open={helpOpen}
          onClose={() => setHelpOpen(false)}
          steps={perfilTourSteps}
        />
      )}

      {/* Editar nombre bottom-sheet modal */}
      {nameModalOpen && (
        <div
          onClick={() => setNameModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handleSaveName}
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white border border-slate-200/80 px-5 pt-3 space-y-4 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-extrabold text-slate-900">
                Editar nombre
              </h3>
              <button
                type="button"
                onClick={() => setNameModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="w-11 h-11 rounded-full overflow-hidden bg-gradient-to-br from-[#18181B] via-[#27272A] to-[#52525B] flex items-center justify-center text-white text-sm font-extrabold shrink-0">
                {settings.userPhotoDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.userPhotoDataUrl}
                    alt="Vista previa"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  computeInitials(nameDraft, lastNameDraft)
                )}
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 truncate">
                  {[nameDraft.trim(), lastNameDraft.trim()].filter(Boolean).join(' ') ||
                    'Tu nombre'}
                </div>
                <div className="text-[11px] text-slate-500">
                  Iniciales: {computeInitials(nameDraft, lastNameDraft)}
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Nombre
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Tu nombre"
                  autoFocus
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700">
                  Apellido <span className="text-slate-400 font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  maxLength={32}
                  value={lastNameDraft}
                  onChange={(e) => setLastNameDraft(e.target.value)}
                  placeholder="Tu apellido (opcional)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium text-slate-900 focus:outline-none focus:border-[var(--acc-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setNameModalOpen(false)}
                className="py-2.5 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-slate-700 active:scale-[0.99] transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="py-2.5 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold active:scale-[0.99] transition"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function LockedTierCard({
  level,
  groupTitle,
  remaining,
  unlocks,
}: {
  level: number;
  groupTitle: string;
  remaining: number;
  unlocks: readonly string[];
}) {
  return (
    <div className="rounded-[20px] bg-slate-50 border border-dashed border-slate-200 p-4 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 rounded-full bg-slate-200/80 text-slate-500 flex items-center justify-center shrink-0">
            <Lock className="w-3.5 h-3.5" />
          </span>
          <span className="text-xs font-extrabold text-slate-700 truncate">
            Nivel {level} · {groupTitle}
          </span>
        </div>
        <span className="shrink-0 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500 tabular-nums">
          Faltan {Math.max(1, remaining)} mov.
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {unlocks.map((label) => (
          <span
            key={label}
            className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white border border-slate-200/80 text-slate-500"
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
