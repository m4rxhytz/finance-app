'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Check,
  ChevronLeft,
  Flag,
  Info,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CategoryIcon, GOAL_ICON_OPTIONS } from '@/components/CategoryIcon';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId } from '@/lib/db';
import { formatCurrency } from '@/lib/rates';
import type { Currency } from '@/types/finance';

const METAS_HELP_ITEMS = [
  {
    heading: 'Fondo de Emergencia y Ahorros Generales',
    text: 'Los apartados superiores te permiten separar tu colchón de seguridad de tus ahorros flexibles, con progreso visual circular.',
  },
  {
    heading: 'Metas con objetivo y plazo',
    text: 'Crea metas ilimitadas con moneda, monto objetivo y fecha límite opcional para calcular cuánto ahorrar cada mes.',
  },
];

function RingIcon({
  pct,
  ringColor,
  children,
}: {
  pct: number;
  ringColor: string;
  children: React.ReactNode;
}) {
  const size = 68;
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (Math.min(100, Math.max(0, pct)) / 100) * circ;
  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="transparent"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-slate-200 dark:text-white/10"
        />
        {pct > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="transparent"
            stroke={ringColor}
            strokeWidth={stroke}
            strokeDasharray={`${dash} ${circ - dash}`}
            strokeLinecap="round"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export default function MetasPage() {
  const router = useRouter();
  const { goals, settings } = useApp();

  const [tab, setTab] = useState<'activas' | 'completadas' | 'cumplidas'>('activas');
  const [modalOpen, setModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'emergency' | 'general' | null>(null);
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('Target');
  const [goalKind, setGoalKind] = useState<'emergency' | 'general' | 'custom'>('custom');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [deadline, setDeadline] = useState('');
  const [depositInputs, setDepositInputs] = useState<Record<string, string>>({});

  const emergencyGoal = useMemo(
    () =>
      goals.find(
        (g) =>
          g.goalKind === 'emergency' ||
          g.name.toLowerCase().includes('emergencia')
      ),
    [goals]
  );

  const generalGoal = useMemo(
    () =>
      goals.find(
        (g) =>
          g.goalKind === 'general' ||
          g.name.toLowerCase().includes('ahorros generales')
      ),
    [goals]
  );

  const openPresetGoal = (
    presetName: string,
    presetEmoji: string,
    kind: 'emergency' | 'general'
  ) => {
    setName(presetName);
    setEmoji(presetEmoji);
    setGoalKind(kind);
    setDeadline('');
    setTargetAmount('');
    setCurrentAmount('0');
    setModalOpen(true);
  };

  const openCustomGoal = () => {
    setName('');
    setEmoji('Target');
    setGoalKind('custom');
    setDeadline('');
    setTargetAmount('');
    setCurrentAmount('0');
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number.parseFloat(targetAmount.replace(',', '.'));
    const curr = Number.parseFloat(currentAmount.replace(',', '.')) || 0;
    if (!name.trim() || !Number.isFinite(target) || target <= 0) return;

    await db.goals.put({
      id: generateId('goal'),
      name: name.trim(),
      emoji: emoji.trim() || 'Target',
      goalKind,
      targetAmount: target,
      currentAmount: curr,
      currency,
      deadline: deadline || undefined,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setDeadline('');
    setModalOpen(false);
  };

  const handleDeposit = async (id: string, prevAmount: number) => {
    const raw = depositInputs[id] || '';
    const add = Number.parseFloat(raw.replace(',', '.'));
    if (!Number.isFinite(add) || add <= 0) return;
    await db.goals.update(id, { currentAmount: prevAmount + add });
    setDepositInputs((prev) => ({ ...prev, [id]: '' }));
  };

  const monthlySuggestion = useMemo(() => {
    const target = Number.parseFloat(targetAmount.replace(',', '.')) || 0;
    const curr = Number.parseFloat(currentAmount.replace(',', '.')) || 0;
    const remaining = Math.max(0, target - curr);
    if (!deadline || remaining <= 0) return null;
    const end = new Date(deadline + 'T00:00:00');
    const now = new Date();
    const months = Math.max(
      1,
      (end.getFullYear() - now.getFullYear()) * 12 + (end.getMonth() - now.getMonth())
    );
    return remaining / months;
  }, [targetAmount, currentAmount, deadline]);

  const filteredGoals = goals.filter((g) => {
    const done = g.currentAmount >= g.targetAmount;
    return tab === 'activas' ? !done : done;
  });

  const emPct = emergencyGoal
    ? Math.min(
        100,
        Math.round((emergencyGoal.currentAmount / Math.max(emergencyGoal.targetAmount, 1)) * 100)
      )
    : 0;
  const genPct = generalGoal
    ? Math.min(
        100,
        Math.round((generalGoal.currentAmount / Math.max(generalGoal.targetAmount, 1)) * 100)
      )
    : 0;

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold">Metas y Ahorros</h1>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </button>
      </header>

      {/* AHORROS Circular Ring Cards matching 26_metas.png */}
      <section className="space-y-2.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          AHORROS
        </span>
        <div className="grid grid-cols-2 gap-3">
          <div className="relative rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-5 flex flex-col items-center text-center space-y-2.5">
            <button
              type="button"
              onClick={() => setInfoModal('emergency')}
              className="absolute right-3 top-3 p-1 text-slate-400 hover:text-slate-600"
              aria-label="Info Fondo de Emergencia"
            >
              <Info className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                !emergencyGoal &&
                openPresetGoal('Fondo de Emergencia', 'ShieldCheck', 'emergency')
              }
              className="flex flex-col items-center space-y-2.5 w-full"
            >
              <RingIcon pct={emPct} ringColor="#F43F5E">
                <ShieldCheck className="w-6 h-6 text-rose-500" />
              </RingIcon>
              <div className="text-sm font-bold leading-tight">
                Fondo de Emergencia
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {emergencyGoal
                  ? `${formatCurrency(emergencyGoal.currentAmount, emergencyGoal.currency)} (${emPct}%)`
                  : 'Toca para crear'}
              </span>
            </button>
          </div>

          <div className="relative rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-5 flex flex-col items-center text-center space-y-2.5">
            <button
              type="button"
              onClick={() => setInfoModal('general')}
              className="absolute right-3 top-3 p-1 text-slate-400 hover:text-slate-600"
              aria-label="Info Ahorros Generales"
            >
              <Info className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                !generalGoal &&
                openPresetGoal('Ahorros Generales', 'Wallet', 'general')
              }
              className="flex flex-col items-center space-y-2.5 w-full"
            >
              <RingIcon pct={genPct} ringColor="var(--acc-primary)">
                <Wallet className="w-6 h-6 text-[var(--acc-text)]" />
              </RingIcon>
              <div className="text-sm font-bold leading-tight">
                Ahorros Generales
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {generalGoal
                  ? `${formatCurrency(generalGoal.currentAmount, generalGoal.currency)} (${genPct}%)`
                  : 'Toca para crear'}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* METAS Segmented Tabs */}
      <section className="space-y-3">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
          METAS
        </span>

        <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-3">
          {(
            [
              { id: 'activas', label: 'Activas' },
              { id: 'completadas', label: 'Completadas' },
              { id: 'cumplidas', label: 'Cumplidas' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-2 rounded-full text-xs font-semibold transition ${
                tab === t.id
                  ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {filteredGoals.length === 0 ? (
          <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center flex flex-col items-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-400">
              <Flag className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold">
              {tab === 'activas' ? 'Sin metas activas' : 'Sin metas cumplidas aún'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-xs">
              Crea una meta para ahorrar con un objetivo y un plazo concretos.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredGoals.map((g) => {
              const pct = Math.min(
                100,
                Math.round((g.currentAmount / Math.max(g.targetAmount, 1)) * 100)
              );
              return (
                <div
                  key={g.id}
                  className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-[var(--acc-text)]">
                        <CategoryIcon icon={g.emoji} className="w-5 h-5" />
                      </span>
                      <div>
                        <div className="text-sm font-bold">{g.name}</div>
                        <div className="text-xs text-slate-400 tabular-nums">
                          {formatCurrency(g.currentAmount, g.currency, {
                            hide: settings.hideBalances,
                          })}{' '}
                          /{' '}
                          {formatCurrency(g.targetAmount, g.currency, {
                            hide: settings.hideBalances,
                          })}
                          {g.deadline ? ` · Límite ${g.deadline}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[var(--acc-text)]">
                        {pct}%
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: '¿Eliminar meta?',
                            message: `Se eliminará la meta "${g.name}".`,
                            confirmText: 'Eliminar',
                            cancelText: 'Cancelar',
                            tone: 'danger',
                          });
                          if (!ok) return;
                          await db.goals.delete(g.id);
                          showToast('Meta eliminada', 'info');
                        }}
                        className="p-1.5 text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#242428] overflow-hidden">
                    <div
                      className="h-full bg-[var(--acc-primary)] rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex gap-2 pt-1">
                    <input
                      type="number"
                      step="any"
                      placeholder={`Abonar (${g.currency})`}
                      value={depositInputs[g.id] || ''}
                      onChange={(e) =>
                        setDepositInputs((prev) => ({ ...prev, [g.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeposit(g.id, g.currentAmount)}
                      className="px-4 py-2 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                    >
                      + Abonar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <button
        type="button"
        onClick={openCustomGoal}
        className="fixed right-5 bottom-6 z-30 w-14 h-14 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-xl flex items-center justify-center"
        aria-label="Nueva meta"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Info Modal for Ahorros Cards */}
      {infoModal && (
        <div
          onClick={() => setInfoModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-sm rounded-t-[28px] sm:rounded-[28px] bg-white border border-slate-200/80 px-6 pt-3 sm:pt-6 space-y-4 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center shrink-0">
                  {infoModal === 'emergency' ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Wallet className="w-5 h-5" />
                  )}
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {infoModal === 'emergency' ? 'Fondo de Emergencia' : 'Ahorros Generales'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-slate-500">
              {infoModal === 'emergency'
                ? 'Reserva recomendada equivalente a 3 a 6 meses de gastos básicos para cubrir imprevistos médicos, laborales o del hogar sin endeudarte.'
                : 'Alcancía libre para acumular reservas generales sin un destino único, ideal para oportunidades o proyectos futuros.'}
            </p>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold active:scale-[0.98] transition-transform"
            >
              Entendido
            </button>
          </div>
        </div>
      )}

      {/* Full-Screen Nueva Meta Modal */}
      {modalOpen && (
        <div className="fin-sheet-in fixed inset-0 z-50 bg-[#F5F5F7] dark:bg-[#0E0E10] flex flex-col max-w-md mx-auto sm:max-w-lg sm:my-4 sm:rounded-3xl overflow-hidden">
          <header className="px-4 pt-4 pb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <h3 className="text-base font-bold">Nueva meta de ahorro</h3>
            <div className="w-10" />
          </header>

          <form
            onSubmit={handleCreate}
            className="flex-1 flex flex-col justify-between px-4 pb-6 overflow-y-auto"
          >
            <div className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold uppercase text-slate-400 px-1">
                  ICONO DE LA META
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {GOAL_ICON_OPTIONS.map((iconKey) => (
                    <button
                      key={iconKey}
                      type="button"
                      onClick={() => setEmoji(iconKey)}
                      className={`h-11 rounded-2xl flex items-center justify-center ${
                        emoji === iconKey
                          ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] ring-2 ring-[var(--acc-border)]'
                          : 'bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      <CategoryIcon icon={iconKey} className="w-5 h-5" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 px-1 mb-1">
                  NOMBRE DE LA META
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Viaje, Fondo de emergencia, Laptop"
                  className="w-full px-4 py-3 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-400 px-1 mb-1">
                    MONTO OBJETIVO
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={targetAmount}
                    onChange={(e) => setTargetAmount(e.target.value)}
                    placeholder="Ej. 500"
                    className="w-full px-4 py-3 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 px-1 mb-1">
                    MONEDA
                  </label>
                  <StyledSelect
                    title="Moneda"
                    value={currency}
                    onChange={(v) => setCurrency(v as Currency)}
                    triggerClassName="px-3 py-3 rounded-2xl bg-white dark:bg-[#141416] text-xs font-bold"
                    options={[
                      { value: 'USD', label: 'USD' },
                      { value: 'USDT', label: 'USDT' },
                      { value: 'EUR', label: 'EUR' },
                      { value: 'VES', label: 'VES' },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 px-1 mb-1">
                  AHORRO INICIAL (OPCIONAL)
                </label>
                <input
                  type="number"
                  step="any"
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-4 py-3 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 px-1 mb-1">
                  FECHA LÍMITE (OPCIONAL)
                </label>
                <button
                  type="button"
                  onClick={() => setDatePickerOpen(true)}
                  className="w-full px-4 py-3 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-sm flex items-center justify-between"
                >
                  <span className={deadline ? '' : 'text-slate-400'}>
                    {deadline || 'Seleccionar fecha objetivo'}
                  </span>
                  <Calendar className="w-4 h-4 text-slate-400" />
                </button>
              </div>

              {monthlySuggestion !== null && (
                <div className="rounded-2xl bg-[var(--acc-soft-bg)] px-4 py-3 text-xs text-[var(--acc-text)] font-semibold">
                  Ahorro sugerido: {formatCurrency(monthlySuggestion, currency)} / mes para cumplir a tiempo.
                </div>
              )}
            </div>

            <button
              type="submit"
              className="mt-6 w-full py-3.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Guardar meta</span>
            </button>
          </form>
        </div>
      )}

      <DatePickerSheet
        open={datePickerOpen}
        value={deadline}
        allowClear
        title="Fecha límite de meta"
        onSelect={(iso) => setDeadline(iso)}
        onClose={() => setDatePickerOpen(false)}
      />

      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ayuda de Metas y Ahorros"
        items={METAS_HELP_ITEMS}
      />
    </div>
  );
}
