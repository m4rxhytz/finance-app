'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Edit3,
  Lock,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { confirmDialog, showToast } from '@/components/DialogHost';
import type { SpotlightStep } from '@/components/SpotlightTour';
import { db, generateId } from '@/lib/db';
import { I18N, tr } from '@/lib/i18n';
import type { InventoryCategory, InventoryItem } from '@/types/finance';

const SpotlightTour = dynamic(
  () => import('@/components/SpotlightTour').then((m) => m.SpotlightTour),
  { ssr: false }
);

const CATEGORY_META: Array<{ id: InventoryCategory; es: string; en: string }> = [
  { id: 'pantry', es: 'Despensa', en: 'Pantry' },
  { id: 'fridge', es: 'Nevera', en: 'Fridge' },
  { id: 'cleaning', es: 'Limpieza', en: 'Cleaning' },
  { id: 'hygiene', es: 'Higiene', en: 'Hygiene' },
  { id: 'home', es: 'Hogar', en: 'Home' },
  { id: 'other', es: 'Otros', en: 'Other' },
];

const UNIT_OPTIONS = ['uds', 'kg', 'g', 'L', 'pq', 'cajas', 'botellas'];

export default function InventarioPage() {
  const { inventoryItems, isCloudAdmin, isBetaTester, settings } = useApp();
  const lang = settings.language === 'en' ? 'en' : 'es';
  const t = I18N[lang].inventory;
  const allowed = Boolean(isCloudAdmin || isBetaTester);

  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | InventoryCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'low' | 'out'>('all');
  const [helpOpen, setHelpOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('pantry');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('uds');
  const [minQuantity, setMinQuantity] = useState('1');
  const [location, setLocation] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const tourSteps: SpotlightStep[] = useMemo(
    () => [
      {
        target: 'inv-stats',
        title: tr(lang, 'Resumen de existencias', 'Stock summary'),
        description: tr(
          lang,
          'Mira de un vistazo cuántos productos tienes disponibles, cuáles están por acabarse y cuáles se agotaron.',
          'See at a glance how many items are in stock, running low, or out of stock.'
        ),
        padding: 6,
        radius: 20,
      },
      {
        target: 'inv-filters',
        title: tr(lang, 'Filtros por categoría', 'Category filters'),
        description: tr(
          lang,
          'Organiza tu casa entre Despensa, Nevera, Limpieza, Higiene, Hogar y Otros.',
          'Organize items across Pantry, Fridge, Cleaning, Hygiene, Home and Other.'
        ),
        padding: 6,
        radius: 18,
      },
      {
        target: 'inv-add',
        title: tr(lang, 'Agregar productos', 'Add items'),
        description: tr(
          lang,
          'Registra nuevos productos con su cantidad, unidad y aviso de stock mínimo.',
          'Add new products with quantity, unit, and low-stock threshold.'
        ),
        padding: 6,
        radius: 999,
      },
    ],
    [lang]
  );

  const stats = useMemo(() => {
    let ok = 0;
    let low = 0;
    let out = 0;
    for (const item of inventoryItems) {
      if (item.quantity <= 0) out++;
      else if (item.quantity <= item.minQuantity) low++;
      else ok++;
    }
    return { total: inventoryItems.length, ok, low, out };
  }, [inventoryItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventoryItems.filter((item) => {
      if (catFilter !== 'all' && item.category !== catFilter) return false;
      if (statusFilter === 'out' && item.quantity > 0) return false;
      if (statusFilter === 'low' && !(item.quantity > 0 && item.quantity <= item.minQuantity))
        return false;
      if (statusFilter === 'ok' && item.quantity <= item.minQuantity) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !(item.location || '').toLowerCase().includes(q) &&
        !(item.note || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [inventoryItems, search, catFilter, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCategory('pantry');
    setQuantity('1');
    setUnit('uds');
    setMinQuantity('1');
    setLocation('');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setName(item.name);
    setCategory(item.category);
    setQuantity(String(item.quantity));
    setUnit(item.unit || 'uds');
    setMinQuantity(String(item.minQuantity ?? 1));
    setLocation(item.location || '');
    setNote(item.note || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    const qty = Math.max(0, Number.parseFloat(quantity.replace(',', '.')) || 0);
    const minQty = Math.max(0, Number.parseFloat(minQuantity.replace(',', '.')) || 0);
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const payload: InventoryItem = {
        id: editing ? editing.id : generateId('inv'),
        name: cleanName,
        category,
        quantity: qty,
        unit: unit.trim() || 'uds',
        minQuantity: minQty,
        location: location.trim() || undefined,
        note: note.trim() || undefined,
        createdAt: editing ? editing.createdAt : now,
        updatedAt: now,
      };
      await db.inventoryItems.put(payload);
      setModalOpen(false);
      showToast(
        editing
          ? tr(lang, 'Producto actualizado', 'Item updated')
          : tr(lang, 'Producto agregado', 'Item added'),
        'success'
      );
    } finally {
      setSaving(false);
    }
  };

  const adjustQty = async (item: InventoryItem, delta: number) => {
    const next = Math.max(0, Number((item.quantity + delta).toFixed(2)));
    await db.inventoryItems.update(item.id, {
      quantity: next,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDelete = async (item: InventoryItem) => {
    const ok = await confirmDialog({
      title: tr(lang, '¿Eliminar producto?', 'Delete item?'),
      message: tr(
        lang,
        `Se eliminará "${item.name}" de tu inventario.`,
        `"${item.name}" will be removed from your inventory.`
      ),
      confirmText: tr(lang, 'Eliminar', 'Delete'),
      cancelText: tr(lang, 'Cancelar', 'Cancel'),
      tone: 'danger',
    });
    if (!ok) return;
    await db.inventoryItems.delete(item.id);
    showToast(tr(lang, 'Producto eliminado', 'Item deleted'), 'info');
  };

  if (!allowed) {
    return (
      <div className="px-4 pt-6 pb-24 space-y-4">
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-8 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-600 dark:text-zinc-300">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {tr(lang, 'Función en acceso anticipado', 'Early access feature')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
            {tr(
              lang,
              'El inventario del hogar está disponible por ahora para Betatesters. Si tienes un código, actívalo en Configuración → Programa Betatester.',
              'Home Inventory is currently available for Beta Testers. Activate your invite code in Settings → Beta Tester Program.'
            )}
          </p>
          <Link
            href="/ajustes"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
          >
            {tr(lang, 'Ir a Configuración', 'Go to Settings')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="px-4 pt-3 pb-28 space-y-5">
      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white truncate">
            {t.title}
          </h1>
          <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-extrabold shrink-0">
            Beta
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
            aria-label="Ayuda"
          >
            <span className="text-[16px] font-black leading-none select-none">?</span>
          </button>
          <button
            type="button"
            data-tour="inv-add"
            onClick={openCreate}
            className="px-3.5 py-2 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold inline-flex items-center gap-1.5 shadow-sm active:scale-95 transition"
          >
            <Plus className="w-4 h-4" />
            <span>{tr(lang, 'Agregar', 'Add')}</span>
          </button>
        </div>
      </header>

      {/* Summary Stats */}
      <div data-tour="inv-stats" className="grid grid-cols-4 gap-2">
        {[
          { id: 'all', label: t.total, value: stats.total, cls: 'text-slate-900 dark:text-white' },
          { id: 'ok', label: t.inStock, value: stats.ok, cls: 'text-emerald-600 dark:text-emerald-400' },
          { id: 'low', label: t.lowStock, value: stats.low, cls: 'text-amber-600 dark:text-amber-400' },
          { id: 'out', label: t.outOfStock, value: stats.out, cls: 'text-rose-600 dark:text-rose-400' },
        ].map((st) => {
          const active = statusFilter === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setStatusFilter(st.id as 'all' | 'ok' | 'low' | 'out')}
              className={`rounded-[18px] p-2.5 text-center border transition ${
                active
                  ? 'bg-[var(--acc-soft-bg)] border-[var(--acc-border)]'
                  : 'bg-white dark:bg-[#141416] border-slate-200/80 dark:border-white/5'
              }`}
            >
              <div className={`text-lg font-extrabold tabular-nums ${st.cls}`}>{st.value}</div>
              <div className="text-[10px] font-bold text-slate-500 dark:text-zinc-400 truncate">
                {st.label}
              </div>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 text-xs"
        />
      </div>

      {/* Category Filter Pills */}
      <div data-tour="inv-filters" className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setCatFilter('all')}
          className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 border transition ${
            catFilter === 'all'
              ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
              : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
          }`}
        >
          {tr(lang, 'Todas', 'All')}
        </button>
        {CATEGORY_META.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFilter(c.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 border transition ${
              catFilter === c.id
                ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
            }`}
          >
            {lang === 'en' ? c.en : c.es}
          </button>
        ))}
      </div>

      {/* Product List */}
      {filtered.length === 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center space-y-3">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-300">
            <Boxes className="w-6 h-6" />
          </div>
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {inventoryItems.length === 0
              ? t.emptyTitle
              : tr(lang, 'Sin coincidencias', 'No matching items')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {inventoryItems.length === 0
              ? t.emptyBody
              : tr(lang, 'Prueba cambiando los filtros o tu búsqueda.', 'Try adjusting your filters or search.')}
          </p>
          {inventoryItems.length === 0 && (
            <button
              type="button"
              onClick={openCreate}
              className="px-5 py-2.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addItem}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const isOut = item.quantity <= 0;
            const isLow = !isOut && item.quantity <= item.minQuantity;
            const catMeta = CATEGORY_META.find((c) => c.id === item.category);
            return (
              <div
                key={item.id}
                className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/5 p-3.5 space-y-2.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        isOut
                          ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : isLow
                          ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400'
                          : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {isOut ? (
                        <AlertTriangle className="w-5 h-5" />
                      ) : isLow ? (
                        <Package className="w-5 h-5" />
                      ) : (
                        <CheckCircle2 className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {item.name}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                        <span>{catMeta ? (lang === 'en' ? catMeta.en : catMeta.es) : item.category}</span>
                        {item.location && <span>· {item.location}</span>}
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold ${
                            isOut
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : isLow
                              ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {isOut ? t.outOfStock : isLow ? t.lowStock : t.inStock}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label="Editar"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      aria-label="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/5">
                  <div className="text-[11px] text-slate-400 truncate">
                    {item.note || `${tr(lang, 'Mínimo', 'Min')}: ${item.minQuantity} ${item.unit}`}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => adjustQty(item, -1)}
                      className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-slate-700 dark:text-zinc-200 active:scale-90 transition"
                      aria-label="Restar"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="min-w-[54px] text-center text-xs font-extrabold text-slate-900 dark:text-white tabular-nums">
                      {item.quantity} {item.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustQty(item, 1)}
                      className="w-8 h-8 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] flex items-center justify-center active:scale-90 transition"
                      aria-label="Sumar"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-3.5 max-h-[85vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-white/15 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold">
                {editing ? tr(lang, 'Editar producto', 'Edit item') : t.addItem}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                {tr(lang, 'Nombre del producto', 'Item name')}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr(lang, 'Ej. Arroz, Café, Jabón...', 'e.g. Rice, Coffee, Soap...')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                {tr(lang, 'Categoría', 'Category')}
              </label>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_META.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border ${
                      category === c.id
                        ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                        : 'bg-slate-50 dark:bg-[#1D1D20] border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    {lang === 'en' ? c.en : c.es}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                  {tr(lang, 'Cantidad', 'Quantity')}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                  {tr(lang, 'Unidad', 'Unit')}
                </label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-2 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-xs font-bold"
                >
                  {UNIT_OPTIONS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                  {tr(lang, 'Mínimo', 'Min')}
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={minQuantity}
                  onChange={(e) => setMinQuantity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm font-bold tabular-nums"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                {tr(lang, 'Ubicación (opcional)', 'Location (optional)')}
              </label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder={tr(lang, 'Ej. Alacena, Nevera, Baño', 'e.g. Pantry, Fridge, Bathroom')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                {tr(lang, 'Nota (opcional)', 'Note (optional)')}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={tr(lang, 'Marca, fecha de vencimiento...', 'Brand, expiration date...')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold disabled:opacity-50"
            >
              {saving
                ? tr(lang, 'Guardando...', 'Saving...')
                : editing
                ? tr(lang, 'Guardar cambios', 'Save changes')
                : t.addItem}
            </button>
          </form>
        </div>
      )}

      {helpOpen && (
        <SpotlightTour open={helpOpen} onClose={() => setHelpOpen(false)} steps={tourSteps} />
      )}
    </div>
  );
}
