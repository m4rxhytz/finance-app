'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronLeft,
  Plus,
  Receipt,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId, getCurrentMonthKey } from '@/lib/db';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency } from '@/lib/rates';
import type { Currency } from '@/types/finance';

const QUICK_STAPLES = [
  'Harina PAN',
  'Arroz',
  'Café molido',
  'Pollo',
  'Queso blanco',
  'Huevos',
  'Aceite',
  'Pasta',
];

const LISTAS_HELP_ITEMS = [
  {
    heading: 'Productos con cantidad y conversión automática',
    text: 'Agrega cada artículo con su cantidad y precio estimado en USD o Bolívares para ver el total real de tu mercado.',
  },
  {
    heading: 'Registrar compra en un toque',
    text: 'Marca los productos que vas echando al carrito y toca "Registrar compra" para anotar el gasto completo en tus movimientos.',
  },
];

export default function ListasPage() {
  const router = useRouter();
  const { shoppingItems, transactions, categories, rates, openQuickEntry } = useApp();

  const [tab, setTab] = useState<'activas' | 'completadas'>('activas');
  const [modalOpen, setModalOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<Currency>('USD');
  const [note, setNote] = useState('');
  const [baseMonth, setBaseMonth] = useState('');

  useEffect(() => {
    setBaseMonth(getCurrentMonthKey());
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const est = Number.parseFloat(price.replace(',', '.')) || 0;
    await db.shoppingItems.put({
      id: generateId('shop'),
      name: name.trim(),
      quantity: String(qty),
      estimatedPrice: est,
      currency,
      note: note.trim() || undefined,
      checked: false,
      createdAt: new Date().toISOString(),
    });
    setName('');
    setQty(1);
    setPrice('');
    setNote('');
    setModalOpen(false);
  };

  // EGRESOS DE MERCADO last 6 months (29_lista_compras.png)
  const marketBars = useMemo(() => {
    if (!baseMonth) return [];
    const catIds = new Set(
      categories
        .filter((c) => {
          const n = c.name.toLowerCase();
          return n.includes('mercado') || n.includes('comida') || n.includes('alimentaci');
        })
        .map((c) => c.id)
    );
    const months = [-5, -4, -3, -2, -1, 0].map((d) => shiftMonthKey(baseMonth, d));
    return months.map((mk) => {
      let sum = 0;
      for (const tx of transactions) {
        if (tx.type !== 'expense' || !tx.date.startsWith(mk)) continue;
        if (tx.categoryId && catIds.has(tx.categoryId)) {
          sum += convertAmount(tx.amount, tx.currency, 'USD', rates, 'bcv');
        }
      }
      return { mk, label: formatMonthLabel(mk).slice(0, 3), sum };
    });
  }, [baseMonth, transactions, categories, rates]);

  const maxMarket = Math.max(1, ...marketBars.map((b) => b.sum));

  const totals = useMemo(() => {
    let usd = 0;
    let ves = 0;
    let checkedUsd = 0;
    for (const item of shoppingItems) {
      const q = Math.max(1, Number.parseFloat(item.quantity) || 1);
      const sub = item.estimatedPrice * q;
      const subUsd = convertAmount(sub, item.currency, 'USD', rates, 'bcv');
      const subVes = convertAmount(sub, item.currency, 'VES', rates, 'bcv');
      usd += subUsd;
      ves += subVes;
      if (item.checked) checkedUsd += subUsd;
    }
    return { usd, ves, checkedUsd };
  }, [shoppingItems, rates]);

  const visibleItems = shoppingItems.filter((i) =>
    tab === 'activas' ? !i.checked : i.checked
  );

  const previewUnit = Number.parseFloat(price.replace(',', '.')) || 0;
  const previewSub = previewUnit * qty;
  const previewUsd = convertAmount(previewSub, currency, 'USD', rates, 'bcv');
  const previewVes = convertAmount(previewSub, currency, 'VES', rates, 'bcv');

  const checkedCount = shoppingItems.filter((i) => i.checked).length;

  const handleLogCheckedPurchase = () => {
    if (totals.checkedUsd <= 0) return;
    const names = shoppingItems
      .filter((i) => i.checked)
      .map((i) => i.name)
      .slice(0, 3)
      .join(', ');
    openQuickEntry({
      tab: 'manual',
      type: 'expense',
      amount: Number(totals.checkedUsd.toFixed(2)),
      currency: 'USD',
      note: `Compra mercado (${names})`,
    });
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
        <h1 className="text-lg font-bold">Lista de compras</h1>
        <button
          type="button"
          onClick={() => setHelpOpen(true)}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
          aria-label="Ayuda"
        >
          <span className="text-[16px] font-black leading-none select-none">?</span>
        </button>
      </header>

      {/* Activas | Completadas */}
      <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2">
        <button
          type="button"
          onClick={() => setTab('activas')}
          className={`py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
            tab === 'activas'
              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          <ShoppingCart className="w-3.5 h-3.5" />
          Activas
        </button>
        <button
          type="button"
          onClick={() => setTab('completadas')}
          className={`py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
            tab === 'completadas'
              ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-zinc-400'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          Completadas
        </button>
      </div>

      {/* EGRESOS DE MERCADO 6-month chart */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            EGRESOS DE MERCADO
          </span>
          <span className="text-[11px] font-bold text-[var(--acc-text)] tabular-nums">
            Total lista: {formatCurrency(totals.usd, 'USD')} · {formatCurrency(totals.ves, 'VES')}
          </span>
        </div>

        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4">
          <div className="grid grid-cols-6 gap-2.5 h-28 items-end">
            {marketBars.map((b) => (
              <div key={b.mk} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="w-full flex-1 rounded-xl bg-slate-100 dark:bg-[#242428] flex items-end overflow-hidden">
                  <div
                    className="w-full bg-[var(--acc-primary)] dark:bg-[var(--acc-primary)] rounded-xl transition-all"
                    style={{
                      height: b.sum > 0 ? `${Math.max(12, Math.round((b.sum / maxMarket) * 100))}%` : '0%',
                    }}
                  />
                </div>
                <span className="text-[11px] text-slate-400">{b.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {checkedCount > 0 && totals.checkedUsd > 0 && (
        <button
          type="button"
          onClick={handleLogCheckedPurchase}
          className="w-full py-3 rounded-2xl bg-[var(--acc-soft-bg)] border border-[var(--acc-border)] text-[var(--acc-text)] text-xs font-bold flex items-center justify-center gap-2"
        >
          <Receipt className="w-4 h-4" />
          <span>
            Registrar compra marcada ({formatCurrency(totals.checkedUsd, 'USD')})
          </span>
        </button>
      )}

      {/* Items List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 px-6 py-10 text-center flex flex-col items-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-400">
            <ShoppingCart className="w-5 h-5" />
          </div>
          <div className="text-base font-bold">
            {tab === 'activas' ? 'Sin listas activas' : 'Sin compras completadas'}
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Toca + para añadir productos ilimitados con cálculo automático en USD y Bs.
          </p>
        </div>
      ) : (
        <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5">
          {visibleItems.map((item) => {
            const q = Math.max(1, Number.parseFloat(item.quantity) || 1);
            const sub = item.estimatedPrice * q;
            return (
              <div
                key={item.id}
                className={`px-4 py-3.5 flex items-center justify-between gap-3 ${
                  item.checked ? 'opacity-60' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    db.shoppingItems.update(item.id, { checked: !item.checked })
                  }
                  className="flex items-center gap-3 min-w-0 flex-1 text-left"
                >
                  <span
                    className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                      item.checked
                        ? 'bg-[var(--acc-primary)] border-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                        : 'border-slate-300 dark:border-white/25'
                    }`}
                  >
                    {item.checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-sm font-semibold truncate ${
                        item.checked ? 'line-through' : ''
                      }`}
                    >
                      {q > 1 ? `x${q} · ` : ''}
                      {item.name}
                    </div>
                    {item.note && (
                      <div className="text-[11px] text-slate-400 truncate">
                        {item.note}
                      </div>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-bold tabular-nums">
                    {formatCurrency(sub, item.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await db.shoppingItems.delete(item.id);
                      showToast('Producto eliminado', 'info', 1800);
                    }}
                    className="p-1.5 text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="fixed right-5 bottom-6 z-30 w-14 h-14 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] shadow-xl flex items-center justify-center"
      >
        <Plus className="w-7 h-7" />
      </button>

      {/* Intuitive Añadir producto Modal */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md bg-white border border-slate-200/80 rounded-t-[28px] sm:rounded-[28px] px-5 pt-3 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Añadir producto a la lista</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="text-[11px] font-bold uppercase text-slate-400">
                Sugerencias rápidas
              </span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_STAPLES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setName(st)}
                    className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#1D1D20] text-xs font-medium text-slate-700 dark:text-zinc-200"
                  >
                    + {st}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleAdd} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                  Nombre del producto
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Harina PAN, Café, Pollo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 px-3.5 py-2">
                <span className="text-xs font-semibold">Cantidad</span>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="w-8 h-8 rounded-full bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 font-bold"
                  >
                    -
                  </button>
                  <span className="w-6 text-center text-sm font-extrabold tabular-nums">
                    {qty}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => q + 1)}
                    className="w-8 h-8 rounded-full bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 font-bold"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Precio unitario estimado
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="Ej. 2.50"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                    Moneda
                  </label>
                  <StyledSelect
                    compact
                    title="Moneda"
                    value={currency}
                    onChange={(v) => setCurrency(v as Currency)}
                    triggerClassName="w-full py-2.5 px-3 rounded-xl font-bold"
                    options={[
                      { value: 'USD', label: 'USD' },
                      { value: 'VES', label: 'VES' },
                      { value: 'USDT', label: 'USDT' },
                    ]}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-400 mb-1">
                  Nota opcional (marca o detalle)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ej. Presentación 1 kg o supermercado"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200 dark:border-white/10 text-xs"
                />
              </div>

              {previewSub > 0 && (
                <div className="rounded-xl bg-[var(--acc-soft-bg)] px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[var(--acc-text)]">
                  <span>Subtotal estimado ({qty} u.)</span>
                  <span className="tabular-nums">
                    {formatCurrency(previewUsd, 'USD')} · {formatCurrency(previewVes, 'VES')}
                  </span>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold"
              >
                Agregar a la lista
              </button>
            </form>
          </div>
        </div>
      )}

      <HelpSheet
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Ayuda de Lista de compras"
        items={LISTAS_HELP_ITEMS}
      />
    </div>
  );
}
