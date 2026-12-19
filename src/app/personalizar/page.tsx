'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeftRight,
  ArrowUpDown,
  Calculator,
  CalendarClock,
  ChevronLeft,
  Clock,
  CreditCard,
  HandCoins,
  Minus,
  PieChart,
  Plus,
  Repeat,
  ShoppingCart,
  Tag,
  Target,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BalancePillsEditor } from '@/components/BalancePillsEditor';
import type { HomeWidgetId, ShortcutId } from '@/types/finance';

const ALL_SHORTCUTS: Array<{ id: ShortcutId; label: string; icon: typeof Calculator }> = [
  { id: 'tasas', label: 'Calculadora', icon: Calculator },
  { id: 'movimientos', label: 'Movimientos', icon: ArrowLeftRight },
  { id: 'cuentas', label: 'Cuentas', icon: Wallet },
  { id: 'categorias', label: 'Categorías', icon: Tag },
  { id: 'recurrentes', label: 'Recurrentes', icon: Repeat },
  { id: 'listas', label: 'Lista de com...', icon: ShoppingCart },
  { id: 'metas', label: 'Metas', icon: Target },
  { id: 'deudas', label: 'Pagar/Cobrar', icon: HandCoins },
  { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard },
];

const ALL_WIDGETS: Array<{ id: HomeWidgetId; label: string; icon: typeof TrendingUp }> = [
  { id: 'tendencia', label: 'Tendencia', icon: TrendingUp },
  { id: 'proximos', label: 'Próximos pagos', icon: CalendarClock },
  { id: 'metas', label: 'Metas', icon: Target },
  { id: 'categorias', label: 'Top categorías', icon: PieChart },
  { id: 'movimientos', label: 'Movimientos recientes', icon: Clock },
  { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard },
];

function PersonalizarContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { settings, updateSettings } = useApp();
  const [tab, setTab] = useState<'accesos' | 'widgets' | 'monedas'>('accesos');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'widgets' || t === 'monedas' || t === 'accesos') {
      setTab(t);
    }
  }, [searchParams]);

  const activeShortcuts = settings.homeShortcuts || ['tasas', 'movimientos', 'cuentas'];
  const activeWidgets = settings.homeWidgets || [];

  const removeShortcut = (id: ShortcutId) => {
    updateSettings({
      homeShortcuts: activeShortcuts.filter((s) => s !== id),
    });
  };

  const addShortcut = (id: ShortcutId) => {
    if (activeShortcuts.length >= 3 || activeShortcuts.includes(id)) return;
    updateSettings({
      homeShortcuts: [...activeShortcuts, id],
    });
  };

  const removeWidget = (id: HomeWidgetId) => {
    updateSettings({
      homeWidgets: activeWidgets.filter((w) => w !== id),
    });
  };

  const addWidget = (id: HomeWidgetId) => {
    if (activeWidgets.includes(id)) return;
    updateSettings({
      homeWidgets: [...activeWidgets, id],
    });
  };

  return (
    <div className="px-4 pt-3 space-y-6">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="p-2 -ml-2 rounded-full text-slate-700 dark:text-white hover:bg-white/10"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          Personaliza tu inicio
        </h1>

        <div className="w-8" />
      </header>

      {/* Segmented Control (Accesos | Widgets | Monedas) */}
      <div className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-1 grid grid-cols-3">
        <button
          type="button"
          onClick={() => setTab('accesos')}
          className={`py-2.5 rounded-full text-xs font-bold transition ${
            tab === 'accesos'
              ? 'bg-slate-200 dark:bg-[#27272A] text-slate-900 dark:text-white'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          Accesos
        </button>
        <button
          type="button"
          onClick={() => setTab('widgets')}
          className={`py-2.5 rounded-full text-xs font-bold transition ${
            tab === 'widgets'
              ? 'bg-slate-200 dark:bg-[#27272A] text-slate-900 dark:text-white'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          Widgets
        </button>
        <button
          type="button"
          onClick={() => setTab('monedas')}
          className={`py-2.5 rounded-full text-xs font-bold transition ${
            tab === 'monedas'
              ? 'bg-slate-200 dark:bg-[#27272A] text-slate-900 dark:text-white'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          Monedas
        </button>
      </div>

      {tab === 'monedas' ? (
        <div className="pb-16">
          <BalancePillsEditor />
        </div>
      ) : tab === 'accesos' ? (
        <div className="space-y-6">
          {/* Mostrados */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-white">Mostrados</span>
              <span className="text-slate-400">{activeShortcuts.length}/3</span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Toca el botón rojo para quitar un acceso de la pantalla de inicio.
            </p>

            <div className="grid grid-cols-3 gap-4 pt-3">
              {activeShortcuts.map((id) => {
                const item = ALL_SHORTCUTS.find((s) => s.id === id);
                if (!item) return null;
                const Icon = item.icon;
                return (
                  <div key={id} className="flex flex-col items-center gap-2 relative">
                    <div className="relative">
                      <div className="w-16 h-16 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-800 dark:text-white">
                        <Icon className="w-6 h-6" />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeShortcut(id)}
                        className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[#EF4444] text-white flex items-center justify-center shadow"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="text-xs text-slate-600 dark:text-zinc-300 text-center">
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="flex items-center justify-center py-1 text-slate-500 dark:text-zinc-400">
            <ArrowUpDown className="w-4 h-4" />
          </div>

          {/* Ocultos */}
          <section className="space-y-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Ocultos</div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Máximo 3. Quita uno arriba para añadir otro.
            </p>

            <div className="grid grid-cols-4 gap-3 pt-3">
              {ALL_SHORTCUTS.filter((s) => !activeShortcuts.includes(s.id)).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={activeShortcuts.length >= 3}
                    onClick={() => addShortcut(item.id)}
                    className="flex flex-col items-center gap-2 disabled:opacity-45 group"
                  >
                    <div className="w-14 h-14 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-200 group-hover:border-[var(--acc-border)]">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] text-slate-600 dark:text-zinc-400 text-center leading-tight">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Mostrados */}
          <section className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 dark:text-white">Mostrados</span>
              <span className="text-slate-400">{activeWidgets.length}/6</span>
            </div>

            {activeWidgets.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-zinc-400 text-center py-4">
                No tienes widgets visibles. Toca uno abajo para mostrarlo.
              </p>
            ) : (
              <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
                {activeWidgets.map((id) => {
                  const w = ALL_WIDGETS.find((x) => x.id === id);
                  if (!w) return null;
                  const Icon = w.icon;
                  return (
                    <div
                      key={id}
                      className="px-4 py-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-700 dark:text-zinc-200">
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {w.label}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeWidget(id)}
                        className="w-7 h-7 rounded-full bg-[#EF4444] text-white flex items-center justify-center"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="flex items-center justify-center py-1 text-slate-500 dark:text-zinc-400">
            <ArrowUpDown className="w-4 h-4" />
          </div>

          {/* Ocultos (Screenshots 16 & 17) */}
          <section className="space-y-3">
            <div className="text-xs font-bold text-slate-900 dark:text-white">Ocultos</div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">Toca para mostrar</p>

            <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
              {ALL_WIDGETS.filter((w) => !activeWidgets.includes(w.id)).map((w) => {
                const Icon = w.icon;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => addWidget(w.id)}
                    className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-white/5 transition"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-700 dark:text-zinc-200">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {w.label}
                      </span>
                    </div>
                    <div className="w-7 h-7 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] flex items-center justify-center">
                      <Plus className="w-4 h-4" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export default function PersonalizarPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-xs text-slate-400">Cargando...</div>
      }
    >
      <PersonalizarContent />
    </Suspense>
  );
}
