'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, Plus, Trash2 } from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from '@/components/CategoryIcon';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId } from '@/lib/db';
import { ACCOUNT_COLORS } from '@/lib/presets';
import type { Category } from '@/types/finance';

const CATEGORIAS_HELP_ITEMS = [
  {
    heading: 'Categorías y subcategorías',
    text: 'Cada tarjeta agrupa una categoría principal junto con sus subcategorías (por ejemplo Alimentación → Mercado, Delivery, Café).',
  },
  {
    heading: 'Personalización ilimitada',
    text: 'Usa "+ Añadir subcategoría" dentro de cualquier grupo o el botón + para crear una nueva categoría principal o subcategoría.',
  },
];

export default function CategoriasPage() {
  const router = useRouter();
  const { categories } = useApp();

  const [tab, setTab] = useState<'expense' | 'income'>('expense');
  const [modalOpen, setModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('Utensils');
  const [color, setColor] = useState('#F97316');
  const [parentId, setParentId] = useState('');

  const grouped = useMemo(() => {
    const ofType = categories.filter((c) => c.type === tab);
    const parents = ofType.filter((c) => !c.parentId);
    const orphans = ofType.filter(
      (c) => c.parentId && !parents.some((p) => p.id === c.parentId)
    );
    return [...parents, ...orphans].map((parent) => ({
      parent,
      children: ofType.filter((c) => c.parentId === parent.id),
    }));
  }, [categories, tab]);

  const openNewModal = (targetParent?: Category) => {
    setName('');
    if (targetParent) {
      setParentId(targetParent.id);
      setColor(targetParent.color);
      setEmoji(targetParent.emoji);
    } else {
      setParentId('');
      setColor(tab === 'income' ? '#10B981' : '#F97316');
      setEmoji(tab === 'income' ? 'Briefcase' : 'Utensils');
    }
    setModalOpen(true);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await db.categories.put({
      id: generateId('cat'),
      name: name.trim(),
      emoji: emoji.trim() || 'Tag',
      type: tab,
      color,
      parentId: parentId || undefined,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setParentId('');
    setModalOpen(false);
  };

  const deleteCategoryAndChildren = async (cat: Category) => {
    const childIds = categories
      .filter((c) => c.parentId === cat.id)
      .map((c) => c.id);
    await db.categories.bulkDelete([cat.id, ...childIds]);
  };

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
        <h1 className="text-lg font-bold">Categorías</h1>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </button>
      </header>

      <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2">
        <button
          type="button"
          onClick={() => setTab('expense')}
          className={`py-2 rounded-full text-xs font-bold transition ${
            tab === 'expense'
              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          ⌄ Egresos
        </button>
        <button
          type="button"
          onClick={() => setTab('income')}
          className={`py-2 rounded-full text-xs font-bold transition ${
            tab === 'income'
              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          ⌃ Ingresos
        </button>
      </div>

      {/* Grouped Parent + Subcategory Cards matching 25_categorias.png */}
      <div className="space-y-4">
        {grouped.map(({ parent, children }) => (
          <div
            key={parent.id}
            className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden"
          >
            {/* Parent Row */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: parent.color }}
                >
                  <CategoryIcon icon={parent.emoji} className="w-5 h-5" />
                </span>
                <span className="text-sm font-bold">{parent.name}</span>
              </div>
              <button
                type="button"
                onClick={() => deleteCategoryAndChildren(parent)}
                className="p-2 text-slate-300 dark:text-zinc-600 hover:text-rose-500"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Subcategories */}
            {children.map((sub) => (
              <div
                key={sub.id}
                className="px-4 py-3 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3.5">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: sub.color }}
                  >
                    <CategoryIcon icon={sub.emoji} className="w-4 h-4" />
                  </span>
                  <span className="text-sm font-medium text-slate-700 dark:text-zinc-200">
                    {sub.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await confirmDialog({
                      title: '¿Eliminar categoría?',
                      message: `Se eliminará "${sub.name}".`,
                      confirmText: 'Eliminar',
                      cancelText: 'Cancelar',
                      tone: 'danger',
                    });
                    if (!ok) return;
                    await db.categories.delete(sub.id);
                    showToast('Categoría eliminada', 'info');
                  }}
                  className="p-1.5 text-slate-300 dark:text-zinc-600 hover:text-rose-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {/* + Añadir subcategoría */}
            <button
              type="button"
              onClick={() => openNewModal(parent)}
              className="w-full px-4 py-3 flex items-center gap-3.5 text-left text-slate-500 dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-white/5"
            >
              <span className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-center">
                <Plus className="w-4 h-4" />
              </span>
              <span className="text-sm font-medium">Añadir subcategoría</span>
            </button>
          </div>
        ))}
      </div>

      {/* Floating + FAB */}
      <button
        type="button"
        onClick={() => openNewModal()}
        className="fixed right-5 bottom-6 z-30 w-14 h-14 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-xl flex items-center justify-center"
        aria-label="Nueva categoría"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Nueva categoría / subcategoría Modal */}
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
            <h2 className="text-base font-bold">
              {parentId ? 'Nueva subcategoría' : 'Nueva categoría'}
            </h2>
            <div className="w-10" />
          </header>

          <form
            onSubmit={handleAdd}
            className="flex-1 flex flex-col justify-between px-4 pb-6 overflow-y-auto"
          >
            <div className="space-y-5 pt-2">
              <div className="rounded-full bg-slate-200 dark:bg-[#141416] p-1 grid grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setTab('expense');
                    setParentId('');
                  }}
                  className={`py-2 rounded-full text-xs font-bold ${
                    tab === 'expense'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Egreso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('income');
                    setParentId('');
                  }}
                  className={`py-2 rounded-full text-xs font-bold ${
                    tab === 'income'
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Ingreso
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 px-1 mb-1.5">
                  PERTENECE A (OPCIONAL)
                </label>
                <StyledSelect
                  value={parentId}
                  onChange={setParentId}
                  title="Categoría principal"
                  triggerClassName="px-4 py-3 rounded-2xl bg-white dark:bg-[#141416] text-sm font-medium"
                  options={[
                    { value: '', label: 'Categoría principal (sin padre)' },
                    ...grouped.map(({ parent }) => ({
                      value: parent.id,
                      label: parent.name,
                    })),
                  ]}
                />
              </div>

              <div className="rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 px-3 py-2.5 flex items-center gap-3">
                <span
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0"
                  style={{ backgroundColor: color }}
                >
                  <CategoryIcon icon={emoji} className="w-5 h-5" />
                </span>
                <span className="text-sm font-medium">Nombre</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Supermercado"
                  className="flex-1 bg-transparent text-right text-sm focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase text-slate-400 px-1">
                  COLOR
                </span>
                <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-3 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
                  {ACCOUNT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center ${
                        color === c ? 'ring-2 ring-slate-900 dark:ring-white' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    >
                      {color === c && <Check className="w-4 h-4 text-white" />}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-bold uppercase text-slate-400 px-1">
                  ICONO
                </span>
                <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-3 grid grid-cols-6 gap-2">
                  {CATEGORY_ICON_OPTIONS.map((iconKey) => (
                    <button
                      key={iconKey}
                      type="button"
                      onClick={() => setEmoji(iconKey)}
                      className={`h-11 rounded-xl flex items-center justify-center transition ${
                        emoji === iconKey
                          ? 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] ring-2 ring-[var(--acc-border)]'
                          : 'bg-slate-100 dark:bg-[#1D1D20] text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      <CategoryIcon icon={iconKey} className="w-5 h-5" />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!name.trim()}
              className="mt-6 w-full py-3.5 rounded-full bg-[var(--acc-primary)] disabled:opacity-45 text-[var(--acc-on-primary)] font-bold text-sm flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>{parentId ? 'Crear subcategoría' : 'Crear categoría'}</span>
            </button>
          </form>
        </div>
      )}

      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ayuda de Categorías"
        items={CATEGORIAS_HELP_ITEMS}
      />
    </div>
  );
}
