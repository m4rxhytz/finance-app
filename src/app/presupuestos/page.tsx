'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  PieChart,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CategoryIcon } from '@/components/CategoryIcon';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { DonutChart } from '@/components/DonutChart';
import type { SpotlightStep } from '@/components/SpotlightTour';
import { db, generateId, getCurrentMonthKey } from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency } from '@/lib/rates';
import type { Budget, BudgetPlan, Currency } from '@/types/finance';

const SpotlightTour = dynamic(
  () => import('@/components/SpotlightTour').then((m) => m.SpotlightTour),
  { ssr: false }
);

const INCOME_PRESET_SOURCES = [
  'Salario',
  'Freelance',
  'Negocio',
  'Remesas',
  'Bonos',
  'Otros',
];

export default function PresupuestosPage() {
  const { budgets, budgetPlans, categories, transactions, rates, settings } = useApp();

  const [monthKey, setMonthKey] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);

  // Wizard state (4 steps matching 23_presupuesto_paso1.png -> summary)
  const [wizardOpen, setWizardOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [period, setPeriod] = useState<'quincenal' | 'mensual' | 'personalizado'>('mensual');
  const [startDay, setStartDay] = useState<'1' | '15'>('1');
  const [customPayDays, setCustomPayDays] = useState<number[]>([1, 15]);
  const [newPayDayInput, setNewPayDayInput] = useState('');
  const [incomeType, setIncomeType] = useState<'fijos' | 'variables'>('fijos');
  const [selectedSources, setSelectedSources] = useState<Record<string, string>>({
    Salario: '',
  });
  const [sourceCurrencies, setSourceCurrencies] = useState<Record<string, Currency>>({
    Salario: 'USD',
  });
  const [customSourceName, setCustomSourceName] = useState('');
  const [savingsMode, setSavingsMode] = useState<'pct' | 'amount'>('pct');
  const [savingsPct, setSavingsPct] = useState(20);
  const [savingsDirectInput, setSavingsDirectInput] = useState('0');
  const [catAllocations, setCatAllocations] = useState<Record<string, string>>({});
  const [incomeError, setIncomeError] = useState(false);
  const [savingPlan, setSavingPlan] = useState(false);

  useEffect(() => {
    setMonthKey(getCurrentMonthKey());
  }, []);

  const parentExpenseCategories = useMemo(() => {
    const allExp = categories.filter((c) => c.type === 'expense');
    const parents = allExp.filter((c) => !c.parentId);
    return parents.length > 0 ? parents : allExp;
  }, [categories]);

  const monthBudgets = useMemo(
    () => budgets.filter((b) => b.monthKey === monthKey),
    [budgets, monthKey]
  );

  const monthPlan = useMemo(
    () => budgetPlans.find((p) => p.monthKey === monthKey),
    [budgetPlans, monthKey]
  );

  // Map subcategories up to parent if needed so spending reflects under parent budget too
  const parentLookup = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.id, c.parentId || c.id);
    }
    return map;
  }, [categories]);

  const spentByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.type !== 'expense' || !monthKey || !tx.date.startsWith(monthKey)) continue;
      const cid = tx.categoryId || 'cat-exp-otros';
      const inUsd = convertAmount(tx.amount, tx.currency, 'USD', rates, 'bcv');
      map.set(cid, (map.get(cid) ?? 0) + inUsd);
      const pid = parentLookup.get(cid);
      if (pid && pid !== cid) {
        map.set(pid, (map.get(pid) ?? 0) + inUsd);
      }
    }
    return map;
  }, [transactions, monthKey, rates, parentLookup]);

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const totals = useMemo(() => {
    let totalBudget = 0;
    let totalSpent = 0;
    for (const b of monthBudgets) {
      totalBudget += convertAmount(b.amount, b.currency, 'USD', rates, 'bcv');
      totalSpent += spentByCategory.get(b.categoryId) ?? 0;
    }
    return { totalBudget, totalSpent };
  }, [monthBudgets, spentByCategory, rates]);

  const openWizard = () => {
    if (monthPlan) {
      setPeriod(monthPlan.period);
      setStartDay(monthPlan.startDay);
      setCustomPayDays(
        Array.isArray(monthPlan.customPayDays) && monthPlan.customPayDays.length > 0
          ? monthPlan.customPayDays
          : [1, 15]
      );
      setIncomeType(monthPlan.incomeType);
      const srcMap: Record<string, string> = {};
      const currMap: Record<string, Currency> = {};
      for (const s of monthPlan.incomeSources) {
        const cur: Currency = s.currency || 'USD';
        const amt =
          s.originalAmount !== undefined && s.originalAmount > 0
            ? s.originalAmount
            : s.amountUsd > 0
            ? s.amountUsd
            : 0;
        srcMap[s.name] = amt > 0 ? String(amt) : '';
        currMap[s.name] = cur;
      }
      setSelectedSources(Object.keys(srcMap).length > 0 ? srcMap : { Salario: '' });
      setSourceCurrencies(Object.keys(currMap).length > 0 ? currMap : { Salario: 'USD' });
      setSavingsPct(monthPlan.savingsPct);
      setSavingsDirectInput(String(monthPlan.savingsAmountUsd || 0));
    } else {
      setPeriod('mensual');
      setStartDay('1');
      setCustomPayDays([1, 15]);
      setIncomeType('fijos');
      setSelectedSources({ Salario: '' });
      setSourceCurrencies({ Salario: 'USD' });
      setSavingsPct(20);
      setSavingsDirectInput('0');
    }
    setNewPayDayInput('');
    setCustomSourceName('');

    const allocMap: Record<string, string> = {};
    for (const b of monthBudgets) {
      const inUsd = convertAmount(b.amount, b.currency, 'USD', rates, 'bcv');
      allocMap[b.categoryId] = String(Number(inUsd.toFixed(2)));
    }
    setCatAllocations(allocMap);
    setIncomeError(false);
    setStep(1);
    setWizardOpen(true);
  };

  // Wizard computed totals (each source converted from its own currency)
  const expectedIncomeUsd = useMemo(() => {
    let sum = 0;
    for (const [name, val] of Object.entries(selectedSources)) {
      const raw = Number.parseFloat((val || '').replace(',', '.')) || 0;
      if (raw <= 0) continue;
      const srcCurr: Currency = sourceCurrencies[name] || 'USD';
      sum +=
        srcCurr === 'USD'
          ? raw
          : convertAmount(
              raw,
              srcCurr,
              'USD',
              rates,
              srcCurr === 'USDT' ? 'usdt' : 'bcv'
            );
    }
    return Number(sum.toFixed(2));
  }, [selectedSources, sourceCurrencies, rates]);

  const computedSavingsUsd = useMemo(() => {
    if (savingsMode === 'amount') {
      return Math.max(0, Number.parseFloat(savingsDirectInput.replace(',', '.')) || 0);
    }
    return Number(((expectedIncomeUsd * savingsPct) / 100).toFixed(2));
  }, [savingsMode, savingsDirectInput, expectedIncomeUsd, savingsPct]);

  const computedSavingsPct = useMemo(() => {
    if (savingsMode === 'pct') return savingsPct;
    if (expectedIncomeUsd <= 0) return 0;
    return Math.min(100, Math.round((computedSavingsUsd / expectedIncomeUsd) * 100));
  }, [savingsMode, savingsPct, expectedIncomeUsd, computedSavingsUsd]);

  const availableForExpensesUsd = Math.max(
    0,
    Number((expectedIncomeUsd - computedSavingsUsd).toFixed(2))
  );

  const allocatedExpensesUsd = useMemo(() => {
    let sum = 0;
    for (const raw of Object.values(catAllocations)) {
      const num = Number.parseFloat((raw || '').replace(',', '.')) || 0;
      if (num > 0) sum += num;
    }
    return Number(sum.toFixed(2));
  }, [catAllocations]);

  const remainingForExpensesUsd = Math.max(
    0,
    Number((availableForExpensesUsd - allocatedExpensesUsd).toFixed(2))
  );
  const isOverAllocated = allocatedExpensesUsd > availableForExpensesUsd + 0.001;

  const handleCategoryAllocationChange = (catId: string, rawInput: string) => {
    const trimmed = rawInput.trim();
    if (trimmed === '') {
      setCatAllocations((prev) => ({ ...prev, [catId]: '' }));
      return;
    }
    const num = Number.parseFloat(trimmed.replace(',', '.'));
    if (!Number.isFinite(num) || num < 0) return;

    let otherAllocatedUsd = 0;
    for (const [key, val] of Object.entries(catAllocations)) {
      if (key === catId) continue;
      const parsed = Number.parseFloat((val || '').replace(',', '.')) || 0;
      if (parsed > 0) otherAllocatedUsd += parsed;
    }
    const maxForThisCat = Math.max(
      0,
      Number((availableForExpensesUsd - otherAllocatedUsd).toFixed(2))
    );

    if (num > maxForThisCat + 0.0001) {
      if (maxForThisCat <= 0) {
        showToast(
          'Ya asignaste todo tu saldo disponible para egresos. Reduce otra categoría si deseas reasignar.',
          'warning'
        );
        return;
      }
      setCatAllocations((prev) => ({ ...prev, [catId]: String(maxForThisCat) }));
      showToast(
        `Solo tienes ${formatCurrency(maxForThisCat, 'USD')} disponibles para esta categoría.`,
        'warning'
      );
      return;
    }

    setCatAllocations((prev) => ({ ...prev, [catId]: rawInput }));
  };

  const handleNextStep = () => {
    if (step === 2 && expectedIncomeUsd <= 0) {
      setIncomeError(true);
      showToast('Ingresa el monto de tus ingresos para continuar.', 'warning');
      return;
    }
    if (step === 3 && isOverAllocated) {
      showToast(
        'Tus egresos asignados superan lo disponible. Ajusta los montos para continuar.',
        'warning'
      );
      return;
    }
    setIncomeError(false);
    setStep((s) => (s + 1) as 2 | 3 | 4);
  };

  const handleConfirmPlan = async () => {
    if (!monthKey) return;
    if (expectedIncomeUsd <= 0) {
      setIncomeError(true);
      setStep(2);
      showToast('Ingresa el monto de tus ingresos para continuar.', 'warning');
      return;
    }
    if (isOverAllocated) {
      setStep(3);
      showToast(
        'Tus egresos asignados superan lo disponible. Ajusta los montos para continuar.',
        'warning'
      );
      return;
    }
    setSavingPlan(true);
    try {
      const nowIso = new Date().toISOString();
      const sourcesArr = Object.entries(selectedSources)
        .map(([name, val]) => {
          const raw = Number.parseFloat((val || '').replace(',', '.')) || 0;
          const srcCurr: Currency = sourceCurrencies[name] || 'USD';
          const amountUsd =
            srcCurr === 'USD'
              ? raw
              : Number(
                  convertAmount(
                    raw,
                    srcCurr,
                    'USD',
                    rates,
                    srcCurr === 'USDT' ? 'usdt' : 'bcv'
                  ).toFixed(2)
                );
          return {
            name,
            amountUsd,
            originalAmount: raw,
            currency: srcCurr,
          };
        })
        .filter((s) => s.name.trim());

      const plan: BudgetPlan = {
        monthKey,
        period,
        startDay,
        customPayDays:
          period === 'personalizado'
            ? [...customPayDays].sort((a, b) => a - b)
            : undefined,
        incomeType,
        incomeSources: sourcesArr,
        expectedIncomeUsd,
        savingsPct: computedSavingsPct,
        savingsAmountUsd: computedSavingsUsd,
        updatedAt: nowIso,
      };
      await db.budgetPlans.put(plan);

      const newBudgets: Budget[] = [];
      for (const [catId, raw] of Object.entries(catAllocations)) {
        const amt = Number.parseFloat((raw || '').replace(',', '.')) || 0;
        if (amt > 0) {
          newBudgets.push({
            id: generateId('bud'),
            monthKey,
            categoryId: catId,
            amount: amt,
            currency: 'USD' as Currency,
            createdAt: nowIso,
          });
        }
      }

      const oldIds = monthBudgets.map((b) => b.id);
      if (oldIds.length > 0) {
        await db.budgets.bulkDelete(oldIds);
      }
      if (newBudgets.length > 0) {
        await db.budgets.bulkPut(newBudgets);
      }

      setWizardOpen(false);
    } finally {
      setSavingPlan(false);
    }
  };

  const handleCopyPreviousMonth = async () => {
    if (!monthKey) return;
    const prevKey = shiftMonthKey(monthKey, -1);
    const prevBudgets = budgets.filter((b) => b.monthKey === prevKey);
    const prevPlan = budgetPlans.find((p) => p.monthKey === prevKey);
    if (prevBudgets.length === 0 && !prevPlan) {
      openWizard();
      return;
    }
    const nowIso = new Date().toISOString();
    if (prevPlan) {
      await db.budgetPlans.put({ ...prevPlan, monthKey, updatedAt: nowIso });
    }
    if (prevBudgets.length > 0) {
      const cloned: Budget[] = prevBudgets.map((b) => ({
        id: generateId('bud'),
        monthKey,
        categoryId: b.categoryId,
        amount: b.amount,
        currency: b.currency,
        createdAt: nowIso,
      }));
      await db.budgets.bulkPut(cloned);
    }
  };

  const donutSlices = useMemo(() => {
    const sav = computedSavingsUsd;
    const exp = availableForExpensesUsd;
    if (sav <= 0 && exp <= 0) {
      return [
        { id: 'sav', label: 'Ahorro', emoji: 'PiggyBank', color: '#10B981', value: 20 },
        { id: 'exp', label: 'Disponible egresos', emoji: 'Receipt', color: '#52525B', value: 80 },
      ];
    }
    return [
      { id: 'sav', label: 'Meta ahorro', emoji: 'PiggyBank', color: '#10B981', value: sav },
      { id: 'exp', label: 'Para egresos', emoji: 'Receipt', color: '#52525B', value: exp },
    ].filter((s) => s.value > 0);
  }, [computedSavingsUsd, availableForExpensesUsd]);

  const presupuestosTourSteps = useMemo<SpotlightStep[]>(() => {
    if (wizardOpen) {
      return [
        {
          target: 'wizard-period',
          title: 'Período del presupuesto',
          description:
            'Elige si quieres organizar y reiniciar tu plan cada quincena o cada mes.',
          padding: 6,
          radius: 999,
        },
        {
          target: 'wizard-start-day',
          title: 'Día de inicio',
          description:
            'Define si tu presupuesto comienza el día 1 o el día 15 según tus fechas de cobro.',
          padding: 6,
          radius: 999,
        },
        {
          target: 'wizard-income-type',
          title: 'Tipo de ingresos',
          description:
            'Indica si recibes ingresos fijos o variables para ajustar tu planificación con mayor flexibilidad.',
          padding: 6,
          radius: 999,
        },
        {
          target: 'wizard-currency',
          title: 'Moneda de ingreso',
          description:
            'Escribe tus ingresos esperados en USD o en Bolívares; Finanshin convierte todo automáticamente a tasa BCV.',
          padding: 6,
          radius: 999,
        },
        {
          target: 'wizard-sources',
          title: 'Fuentes de ingreso',
          description:
            'Activa tus fuentes de ingreso (Salario, Freelance, Negocio, etc.) y coloca el monto estimado de cada una.',
          padding: 8,
          radius: 22,
        },
        {
          target: 'wizard-savings',
          title: 'Meta de ahorro',
          description:
            'Aparta un porcentaje o un monto fijo para ahorro antes de repartir tus gastos. La gráfica se actualiza en vivo.',
          padding: 6,
          radius: 24,
        },
        {
          target: 'wizard-allocations',
          title: 'Límites por categoría',
          description:
            'Asigna cuánto planeas gastar en cada categoría durante el período. Abajo ves cuánto llevas gastado en el mes.',
          padding: 6,
          radius: 24,
        },
        {
          target: 'wizard-summary',
          title: 'Resumen final',
          description:
            'Verifica tus ingresos esperados, meta de ahorro, monto asignado y tu margen libre antes de guardar el plan.',
          padding: 6,
          radius: 24,
        },
        {
          target: 'wizard-next',
          title: 'Continuar o confirmar',
          description:
            'Pulsa este botón para avanzar al siguiente paso o confirmar y guardar tu presupuesto.',
          padding: 6,
          radius: 999,
        },
      ];
    }

    return [
      {
        target: 'budget-month',
        title: 'Selector de mes',
        description:
          'Navega entre meses anteriores o futuros para consultar o planificar cada presupuesto por separado.',
        padding: 6,
        radius: 999,
      },
      {
        target: 'budget-plan-btn',
        title: 'Editar o replanificar',
        description:
          'Abre el asistente guiado de 4 pasos para ajustar tu período, ingresos, meta de ahorro o límites por categoría.',
        padding: 6,
        radius: 999,
      },
      {
        target: 'budget-empty-plan',
        title: 'Comenzar a planificar',
        description:
          'Inicia el asistente de 4 pasos para definir tus ingresos esperados, tu meta de ahorro y tus límites de gasto.',
        padding: 6,
        radius: 999,
      },
      {
        target: 'budget-empty-copy',
        title: 'Copiar del mes anterior',
        description:
          'Ahorra tiempo duplicando el plan y los límites del mes pasado en un solo toque.',
        padding: 8,
        radius: 14,
      },
      {
        target: 'budget-plan-summary',
        title: 'Resumen de tu plan',
        description:
          'Muestra de un vistazo tus ingresos estimados, tu meta de ahorro y el total presupuestado para este mes.',
        padding: 6,
        radius: 22,
      },
      {
        target: 'budget-progress',
        title: 'Gastado vs planificado',
        description:
          'Compara en tiempo real todo lo que has gastado este mes contra el límite total que definiste.',
        padding: 6,
        radius: 22,
      },
      {
        target: 'budget-categories',
        title: 'Límites por categoría',
        description:
          'Controla cuánto llevas consumido en cada categoría. La barra cambia a rojo si superas el límite y puedes eliminar cualquiera.',
        padding: 6,
        radius: 22,
      },
      {
        target: 'fab',
        title: 'Botón de acción rápida (+)',
        description:
          'Registra rápidamente un nuevo egreso o ingreso para que tu presupuesto se actualice al instante.',
        padding: 8,
        radius: 999,
      },
      {
        target: 'nav-tabs',
        title: 'Barra de navegación',
        description:
          'Cambia entre Inicio, Presupuestos y el Menú con todas las herramientas de Finanshin.',
        padding: 4,
        radius: 18,
      },
    ];
  }, [wizardOpen]);

  return (
    <div className="px-4 pt-3 space-y-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </button>
      </div>

      <div
        data-tour="budget-month"
        className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-4 py-3 flex items-center justify-between"
      >
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, -1))}
          className="p-1 text-slate-500 dark:text-zinc-300"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-sm font-semibold">
          {monthKey ? formatMonthLabel(monthKey) : '...'}
        </span>
        <button
          type="button"
          onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, 1))}
          className="p-1 text-slate-500 dark:text-zinc-300"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight">Presupuestos</h1>
        {(monthBudgets.length > 0 || monthPlan) && (
          <button
            type="button"
            data-tour="budget-plan-btn"
            onClick={openWizard}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
          >
            <Edit3 className="w-3.5 h-3.5" />
            Planificar
          </button>
        )}
      </div>

      {monthBudgets.length === 0 && !monthPlan ? (
        <div className="rounded-[26px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center flex flex-col items-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-500 dark:text-zinc-300">
            <PieChart className="w-5 h-5" />
          </div>

          <div className="space-y-1.5 max-w-xs">
            <h2 className="text-base font-bold">Sin presupuesto</h2>
            <p className="text-sm text-slate-500 dark:text-zinc-400 leading-relaxed">
              Aún no has creado un presupuesto para este mes. Planifica ingresos, ahorro y límites por categoría.
            </p>
          </div>

          <button
            type="button"
            data-tour="budget-empty-plan"
            onClick={openWizard}
            className="px-7 py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold transition"
          >
            Comenzar a planificar
          </button>

          <button
            type="button"
            data-tour="budget-empty-copy"
            onClick={handleCopyPreviousMonth}
            className="text-sm font-medium text-slate-700 dark:text-zinc-200 underline underline-offset-4"
          >
            Copiar del mes anterior
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {monthPlan && (
            <div
              data-tour="budget-plan-summary"
              className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold capitalize text-[var(--acc-text)]">
                  Plan {monthPlan.period} · Inicio día {monthPlan.startDay}
                </span>
                <span className="text-slate-400 capitalize">
                  Ingresos {monthPlan.incomeType}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-slate-50 dark:bg-[#1D1D20] p-2.5">
                  <div className="text-[10px] text-slate-400">Ingresos est.</div>
                  <div className="text-xs font-extrabold tabular-nums mt-0.5">
                    {formatCurrency(monthPlan.expectedIncomeUsd, 'USD', {
                      hide: settings.hideBalances,
                    })}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#1D1D20] p-2.5">
                  <div className="text-[10px] text-slate-400">
                    Ahorro ({monthPlan.savingsPct}%)
                  </div>
                  <div className="text-xs font-extrabold text-[var(--acc-text)] tabular-nums mt-0.5">
                    {formatCurrency(monthPlan.savingsAmountUsd, 'USD', {
                      hide: settings.hideBalances,
                    })}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-[#1D1D20] p-2.5">
                  <div className="text-[10px] text-slate-400">Presupuestado</div>
                  <div className="text-xs font-extrabold tabular-nums mt-0.5">
                    {formatCurrency(totals.totalBudget, 'USD', {
                      hide: settings.hideBalances,
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {monthBudgets.length > 0 && (
            <div
              data-tour="budget-progress"
              className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-5 space-y-3"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                <span>Gastado vs planificado</span>
                <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(totals.totalSpent, 'USD', {
                    hide: settings.hideBalances,
                  })}{' '}
                  /{' '}
                  {formatCurrency(totals.totalBudget, 'USD', {
                    hide: settings.hideBalances,
                  })}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100 dark:bg-[#242428] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${
                    totals.totalSpent > totals.totalBudget ? 'bg-rose-500' : 'bg-[var(--acc-primary)]'
                  }`}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((totals.totalSpent / Math.max(totals.totalBudget, 1)) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          <div data-tour="budget-categories" className="space-y-3">
            {monthBudgets.map((b) => {
              const cat = categoryMap.get(b.categoryId);
              const budgetUsd = convertAmount(b.amount, b.currency, 'USD', rates, 'bcv');
              const spentUsd = spentByCategory.get(b.categoryId) ?? 0;
              const pct = Math.min(100, Math.round((spentUsd / Math.max(budgetUsd, 1)) * 100));
              const over = spentUsd > budgetUsd;

              return (
                <div
                  key={b.id}
                  className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: cat?.color ? `${cat.color}22` : undefined,
                          color: cat?.color || undefined,
                        }}
                      >
                        <CategoryIcon icon={cat?.emoji} className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold truncate">
                          {cat?.name || 'Categoría'}
                        </div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {formatCurrency(spentUsd, 'USD', { hide: settings.hideBalances })} /{' '}
                          {formatCurrency(budgetUsd, 'USD', { hide: settings.hideBalances })}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          over ? 'text-rose-400' : 'text-[var(--acc-text)]'
                        }`}
                      >
                        {pct}%
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirmDialog({
                            title: '¿Eliminar presupuesto?',
                            message: `Se eliminará el límite de "${cat?.name || 'esta categoría'}".`,
                            confirmText: 'Eliminar',
                            cancelText: 'Cancelar',
                            tone: 'danger',
                          });
                          if (!ok) return;
                          await db.budgets.delete(b.id);
                          showToast('Presupuesto eliminado', 'info');
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#242428] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${over ? 'bg-rose-500' : 'bg-[var(--acc-primary)]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4-Step Guided Budget Wizard matching 23_presupuesto_paso1.png */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 bg-[#F5F5F7] dark:bg-[#0E0E10] text-slate-900 dark:text-white flex flex-col max-w-md mx-auto sm:max-w-lg sm:my-4 sm:rounded-3xl overflow-hidden shadow-2xl">
          {/* Top Bar + 4 Progress Bars */}
          <header className="px-4 pt-[max(env(safe-area-inset-top),14px)] pb-3 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (step === 1) setWizardOpen(false);
                else setStep((s) => (s - 1) as 1 | 2 | 3 | 4);
              }}
              className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>

            <div className="flex-1 grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((idx) => (
                <div
                  key={idx}
                  className={`h-1.5 rounded-full transition ${
                    idx <= step
                      ? 'bg-[var(--acc-primary)]'
                      : 'bg-slate-300 dark:bg-white/15'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition shrink-0"
              aria-label="Ayuda del planificador"
            >
              <span className="text-[16px] font-black leading-none select-none">?</span>
            </button>
          </header>

          {/* Step Body */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-6">
            {step === 1 && (
              <>
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-extrabold tracking-tight">
                    Período del presupuesto
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-zinc-400">
                    Define cada cuánto se renueva tu presupuesto
                  </p>
                </div>

                <div
                  data-tour="wizard-period"
                  className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-3"
                >
                  {(['quincenal', 'mensual', 'personalizado'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriod(p)}
                      className={`py-2.5 rounded-full text-xs font-semibold capitalize transition ${
                        period === p
                          ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>

                {period === 'personalizado' ? (
                  <div className="space-y-3 rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-4">
                    <div className="space-y-0.5">
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        DÍAS DE COBRO EN EL MES (1–31)
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Agrega todas las fechas en que recibes pagos (ej. 4 fechas distintas al mes).
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {customPayDays
                        .slice()
                        .sort((a, b) => a - b)
                        .map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              if (customPayDays.length <= 1) return;
                              setCustomPayDays((prev) => prev.filter((x) => x !== d));
                            }}
                            className="px-3 py-1.5 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] text-xs font-extrabold inline-flex items-center gap-1.5"
                          >
                            <span>Día {d}</span>
                            {customPayDays.length > 1 && <span className="opacity-70">×</span>}
                          </button>
                        ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={31}
                        inputMode="numeric"
                        value={newPayDayInput}
                        onChange={(e) => setNewPayDayInput(e.target.value)}
                        placeholder="Día (1 a 31)"
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const d = Number.parseInt(newPayDayInput, 10);
                          if (!Number.isFinite(d) || d < 1 || d > 31) {
                            showToast('Ingresa un día válido entre 1 y 31.', 'warning');
                            return;
                          }
                          if (!customPayDays.includes(d)) {
                            setCustomPayDays((prev) => [...prev, d].sort((a, b) => a - b));
                          }
                          setNewPayDayInput('');
                        }}
                        className="px-4 py-2 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                      >
                        + Agregar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      DÍA DE INICIO
                    </label>
                    <div
                      data-tour="wizard-start-day"
                      className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2"
                    >
                      {(['1', '15'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setStartDay(d)}
                          className={`py-2.5 rounded-full text-sm font-semibold transition ${
                            startDay === d
                              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                              : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          Día {d}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-slate-200/70 dark:border-white/10 pt-5 space-y-2">
                  <h3 className="text-2xl font-extrabold tracking-tight">
                    ¿Cómo son tus ingresos?
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-zinc-400">
                    Si tus ingresos varían, puedes ajustarlos o saltar este paso
                  </p>
                  <div
                    data-tour="wizard-income-type"
                    className="pt-2 rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2"
                  >
                    {(['fijos', 'variables'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setIncomeType(t)}
                        className={`py-2.5 rounded-full text-sm font-semibold capitalize transition ${
                          incomeType === t
                            ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-extrabold tracking-tight">
                    Fuentes de ingreso
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-zinc-400">
                    Selecciona de dónde proviene tu presupuesto {period} y el monto estimado
                  </p>
                </div>

                <div data-tour="wizard-currency" className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  Cada fuente o negocio puede tener su propia moneda (USD, Bs, USDT o EUR).
                </div>

                <div data-tour="wizard-sources" className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {INCOME_PRESET_SOURCES.map((src) => {
                    const active = src in selectedSources;
                    return (
                      <button
                        key={src}
                        type="button"
                        onClick={() => {
                          setSelectedSources((prev) => {
                            const copy = { ...prev };
                            if (src in copy) {
                              if (Object.keys(copy).length > 1) delete copy[src];
                            } else {
                              copy[src] = '';
                            }
                            return copy;
                          });
                          setSourceCurrencies((prev) => (src in prev ? prev : { ...prev, [src]: 'USD' }));
                        }}
                        className={`px-4 py-2 rounded-full text-xs font-bold border transition ${
                          active
                            ? 'bg-[var(--acc-primary)] border-transparent text-[var(--acc-on-primary)]'
                            : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {src}
                      </button>
                    );
                  })}
                </div>

                {/* Add custom business/source name */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customSourceName}
                    onChange={(e) => setCustomSourceName(e.target.value)}
                    placeholder="Agregar otro negocio o fuente..."
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = customSourceName.trim();
                      if (!clean) return;
                      setSelectedSources((prev) => (clean in prev ? prev : { ...prev, [clean]: '' }));
                      setSourceCurrencies((prev) => (clean in prev ? prev : { ...prev, [clean]: 'USD' }));
                      setCustomSourceName('');
                    }}
                    className="px-3.5 py-2.5 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold shrink-0"
                  >
                    + Añadir
                  </button>
                </div>

                <div className="space-y-3">
                  {Object.entries(selectedSources).map(([src, val]) => {
                    const srcCurr: Currency = sourceCurrencies[src] || 'USD';
                    const rawNum = Number.parseFloat((val || '').replace(',', '.')) || 0;
                    const eqUsd =
                      srcCurr === 'USD'
                        ? rawNum
                        : convertAmount(
                            rawNum,
                            srcCurr,
                            'USD',
                            rates,
                            srcCurr === 'USDT' ? 'usdt' : 'bcv'
                          );
                    return (
                      <div
                        key={src}
                        className="rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center shrink-0">
                              <Wallet className="w-4 h-4" />
                            </span>
                            <span className="text-sm font-bold truncate">{src}</span>
                          </div>
                          {Object.keys(selectedSources).length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSources((prev) => {
                                  const copy = { ...prev };
                                  delete copy[src];
                                  return copy;
                                });
                              }}
                              className="p-1 text-slate-400 hover:text-rose-500"
                              aria-label="Quitar fuente"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="rounded-xl bg-slate-100 dark:bg-[#1D1D20] p-0.5 inline-flex shrink-0">
                            {(['USD', 'VES', 'USDT', 'EUR'] as const).map((c) => (
                              <button
                                key={c}
                                type="button"
                                onClick={() =>
                                  setSourceCurrencies((prev) => ({ ...prev, [src]: c }))
                                }
                                className={`px-2 py-1.5 rounded-lg text-[10px] font-extrabold transition ${
                                  srcCurr === c
                                    ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                                    : 'text-slate-500 dark:text-zinc-400'
                                }`}
                              >
                                {c === 'VES' ? 'Bs' : c}
                              </button>
                            ))}
                          </div>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder={`Monto (${srcCurr})`}
                            value={val}
                            onChange={(e) => {
                              const next = e.target.value;
                              if (next !== '' && Number.parseFloat(next.replace(',', '.')) < 0) {
                                return;
                              }
                              setIncomeError(false);
                              setSelectedSources((prev) => ({ ...prev, [src]: next }));
                            }}
                            className={`flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border text-right text-sm font-bold tabular-nums ${
                              incomeError && expectedIncomeUsd <= 0
                                ? 'border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-200'
                                : 'border-slate-200 dark:border-white/10'
                            }`}
                          />
                        </div>
                        {rawNum > 0 && srcCurr !== 'USD' && (
                          <div className="text-[11px] text-right text-slate-400 tabular-nums">
                            ≈ {formatCurrency(eqUsd, 'USD')}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500">
                    Total ingreso estimado (USD)
                  </span>
                  <span className="text-lg font-extrabold text-[var(--acc-text)] tabular-nums">
                    {formatCurrency(expectedIncomeUsd, 'USD')}
                  </span>
                </div>
                {incomeError && expectedIncomeUsd <= 0 && (
                  <p className="text-xs font-semibold text-rose-500 px-1">
                    Debes ingresar al menos un monto mayor a 0 para poder continuar.
                  </p>
                )}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <div className="space-y-1">
                  <h2 className="text-2xl font-extrabold tracking-tight">
                    Ahorro y egresos
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-zinc-400">
                    Define cuánto ahorrar y reparte el resto entre tus categorías
                  </p>
                </div>

                {/* Savings Goal + Live DonutChart */}
                <div
                  data-tour="wizard-savings"
                  className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold">Meta de ahorro</span>
                    <div className="rounded-full bg-slate-100 dark:bg-[#1D1D20] p-1 inline-flex">
                      <button
                        type="button"
                        onClick={() => setSavingsMode('pct')}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                          savingsMode === 'pct' ? 'bg-white dark:bg-[#27272A] shadow-sm' : ''
                        }`}
                      >
                        %
                      </button>
                      <button
                        type="button"
                        onClick={() => setSavingsMode('amount')}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold ${
                          savingsMode === 'amount' ? 'bg-white dark:bg-[#27272A] shadow-sm' : ''
                        }`}
                      >
                        Monto $
                      </button>
                    </div>
                  </div>

                  {savingsMode === 'pct' ? (
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-bold">
                        <span>{savingsPct}% para ahorro</span>
                        <span className="text-[var(--acc-text)]">
                          {formatCurrency(computedSavingsUsd, 'USD')}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={60}
                        step={5}
                        value={savingsPct}
                        onChange={(e) => setSavingsPct(Number(e.target.value))}
                        className="w-full fin-range"
                      />
                    </div>
                  ) : (
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={savingsDirectInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (raw === '') {
                          setSavingsDirectInput('');
                          return;
                        }
                        const parsed = Number.parseFloat(raw.replace(',', '.'));
                        if (!Number.isFinite(parsed) || parsed < 0) return;
                        if (parsed > expectedIncomeUsd) {
                          setSavingsDirectInput(String(expectedIncomeUsd));
                          showToast(
                            'El ahorro no puede superar tus ingresos esperados.',
                            'warning'
                          );
                          return;
                        }
                        setSavingsDirectInput(raw);
                      }}
                      placeholder="Monto de ahorro en USD"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm font-bold tabular-nums"
                    />
                  )}

                  <DonutChart
                    slices={donutSlices}
                    total={Math.max(1, expectedIncomeUsd || 100)}
                    currency="USD"
                    hideBalances={false}
                  />
                </div>

                {/* Expense Category Allocations */}
                <div data-tour="wizard-allocations" className="space-y-2">
                  <div className="flex items-center justify-between gap-2 px-1 text-xs">
                    <span className="font-bold uppercase text-slate-400">
                      ASIGNAR A EGRESOS (USD)
                    </span>
                    <span
                      className={`font-semibold tabular-nums ${
                        isOverAllocated
                          ? 'text-rose-500'
                          : remainingForExpensesUsd > 0
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      }`}
                    >
                      Disponible: {formatCurrency(remainingForExpensesUsd, 'USD')}{' '}
                      <span className="text-slate-400 font-normal">
                        de {formatCurrency(availableForExpensesUsd, 'USD')}
                      </span>
                    </span>
                  </div>

                  {isOverAllocated && (
                    <div className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-600">
                      Tus egresos asignados ({formatCurrency(allocatedExpensesUsd, 'USD')}) superan
                      tu disponible ({formatCurrency(availableForExpensesUsd, 'USD')}). Reduce
                      alguna categoría para continuar.
                    </div>
                  )}

                  <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                    {parentExpenseCategories.map((cat) => {
                      const spent = spentByCategory.get(cat.id) ?? 0;
                      const currentVal =
                        Number.parseFloat((catAllocations[cat.id] || '').replace(',', '.')) || 0;
                      const lockedEmpty = remainingForExpensesUsd <= 0 && currentVal <= 0;
                      return (
                        <div
                          key={cat.id}
                          className="px-4 py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: `${cat.color}22`, color: cat.color }}
                            >
                              <CategoryIcon icon={cat.emoji} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{cat.name}</div>
                              <div className="text-[10px] text-slate-400">
                                Gastado mes: {formatCurrency(spent, 'USD')}
                              </div>
                            </div>
                          </div>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            disabled={lockedEmpty}
                            placeholder={lockedEmpty ? 'Sin saldo' : '$ 0'}
                            value={catAllocations[cat.id] || ''}
                            onChange={(e) =>
                              handleCategoryAllocationChange(cat.id, e.target.value)
                            }
                            className={`w-24 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-right text-xs font-bold tabular-nums ${
                              lockedEmpty ? 'opacity-50 cursor-not-allowed' : ''
                            }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <div className="space-y-1">
                  <h2 className="text-2xl font-extrabold tracking-tight">
                    Resumen del presupuesto
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-zinc-400">
                    Revisa tu plan para {formatMonthLabel(monthKey)} antes de confirmar
                  </p>
                </div>

                <div
                  data-tour="wizard-summary"
                  className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-5 space-y-3 text-sm"
                >
                  <div className="flex justify-between">
                    <span className="text-slate-500">Período</span>
                    <span className="font-bold capitalize">
                      {period} (día {startDay})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Ingresos esperados</span>
                    <span className="font-extrabold tabular-nums">
                      {formatCurrency(expectedIncomeUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      Meta de ahorro ({computedSavingsPct}%)
                    </span>
                    <span className="font-extrabold text-[var(--acc-text)] tabular-nums">
                      {formatCurrency(computedSavingsUsd, 'USD')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Asignado a egresos</span>
                    <span className="font-extrabold tabular-nums">
                      {formatCurrency(allocatedExpensesUsd, 'USD')}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex justify-between">
                    <span className="font-bold">Margen libre</span>
                    <span
                      className={`font-extrabold tabular-nums ${
                        availableForExpensesUsd - allocatedExpensesUsd < 0
                          ? 'text-rose-500'
                          : 'text-[var(--acc-text)]'
                      }`}
                    >
                      {formatCurrency(
                        availableForExpensesUsd - allocatedExpensesUsd,
                        'USD'
                      )}
                    </span>
                  </div>
                </div>

                <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                  {parentExpenseCategories
                    .filter(
                      (c) => (Number.parseFloat((catAllocations[c.id] || '').replace(',', '.')) || 0) > 0
                    )
                    .map((c) => (
                      <div
                        key={c.id}
                        className="px-4 py-3 flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold inline-flex items-center gap-2">
                          <CategoryIcon icon={c.emoji} className="w-3.5 h-3.5" style={{ color: c.color }} />
                          <span>{c.name}</span>
                        </span>
                        <span className="font-bold tabular-nums">
                          {formatCurrency(
                            Number.parseFloat((catAllocations[c.id] || '').replace(',', '.')) || 0,
                            'USD'
                          )}
                        </span>
                      </div>
                    ))}
                  {allocatedExpensesUsd === 0 && (
                    <div className="p-4 text-center text-xs text-slate-400">
                      No asignaste límites a categorías específicas; solo se guardará tu plan general de ingresos y ahorro.
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {/* Sticky Bottom Action Button */}
          <div className="px-4 pb-6 pt-3 border-t border-slate-200/70 dark:border-white/10 bg-[#F5F5F7] dark:bg-[#0E0E10]">
            {step < 4 ? (
              <button
                type="button"
                data-tour="wizard-next"
                onClick={handleNextStep}
                className={`w-full py-3.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold transition-opacity ${
                  (step === 2 && expectedIncomeUsd <= 0) || (step === 3 && isOverAllocated)
                    ? 'opacity-60'
                    : ''
                }`}
              >
                {step === 1
                  ? 'Seleccionar ingresos'
                  : step === 2
                  ? 'Definir ahorro'
                  : 'Ver resumen'}
              </button>
            ) : (
              <button
                type="button"
                data-tour="wizard-next"
                disabled={savingPlan}
                onClick={handleConfirmPlan}
                className="w-full py-3.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>{savingPlan ? 'Guardando...' : 'Confirmar presupuesto'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {helpOpen && (
        <SpotlightTour
          open={helpOpen}
          onClose={() => setHelpOpen(false)}
          steps={presupuestosTourSteps}
        />
      )}
    </div>
  );
}
