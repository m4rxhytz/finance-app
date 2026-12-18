'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Info,
  Trash2,
  XCircle,
} from 'lucide-react';

/* =========================================================================
 * Diálogos de confirmación y avisos (toasts) con el estilo de la app.
 * API imperativa: se puede llamar desde cualquier handler sin hooks.
 *   const ok = await confirmDialog({ title, message, tone: 'danger' });
 *   showToast('Respaldo descargado', 'success');
 * ========================================================================= */

export type DialogTone = 'danger' | 'warning' | 'info' | 'success';
export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  tone?: DialogTone;
  /** Si es false, solo muestra el botón de aceptar (alerta informativa). */
  showCancel?: boolean;
}

interface DialogState extends ConfirmOptions {
  id: number;
  resolve: (v: boolean) => void;
}

interface ToastState {
  id: number;
  message: string;
  type: ToastType;
  leaving?: boolean;
}

interface Store {
  dialog: DialogState | null;
  toasts: ToastState[];
}

let store: Store = { dialog: null, toasts: [] };
const listeners = new Set<() => void>();
let seq = 0;

function emit(next: Partial<Store>) {
  store = { ...store, ...next };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

const EMPTY: Store = { dialog: null, toasts: [] };

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    // Si había otro diálogo abierto, se cancela
    store.dialog?.resolve(false);
    emit({ dialog: { ...opts, id: ++seq, resolve } });
  });
}

export function alertDialog(opts: Omit<ConfirmOptions, 'showCancel'>): Promise<boolean> {
  return confirmDialog({ confirmText: 'Entendido', ...opts, showCancel: false });
}

export function closeActiveDialog(): boolean {
  const active = store.dialog;
  if (!active) return false;
  emit({ dialog: null });
  active.resolve(false);
  return true;
}

export function showToast(message: string, type: ToastType = 'success', durationMs = 2600) {
  const id = ++seq;
  emit({ toasts: [...store.toasts.slice(-2), { id, message, type }] });
  setTimeout(() => {
    emit({ toasts: store.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)) });
    setTimeout(() => emit({ toasts: store.toasts.filter((t) => t.id !== id) }), 220);
  }, durationMs);
}

const TONE_META: Record<
  DialogTone,
  { icon: typeof Info; ring: string; btn: string }
> = {
  danger: {
    icon: Trash2,
    ring: 'bg-[#FDECEC] text-[#DC2626] dark:bg-[#3A1515] dark:text-[#F87171]',
    btn: 'bg-[#DC2626] text-white active:bg-[#B91C1C]',
  },
  warning: {
    icon: AlertTriangle,
    ring: 'bg-[#FFF4E0] text-[#D97706] dark:bg-[#33240F] dark:text-[#FBBF24]',
    btn: 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]',
  },
  info: {
    icon: HelpCircle,
    ring: 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]',
    btn: 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]',
  },
  success: {
    icon: CheckCircle2,
    ring: 'bg-[#E7F8ED] text-[#15803D] dark:bg-[#152B1E] dark:text-[#4ADE80]',
    btn: 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]',
  },
};

const TOAST_META: Record<ToastType, { icon: typeof Info; cls: string }> = {
  success: { icon: CheckCircle2, cls: 'text-[#16A34A] dark:text-[#4ADE80]' },
  error: { icon: XCircle, cls: 'text-[#DC2626] dark:text-[#F87171]' },
  warning: { icon: AlertTriangle, cls: 'text-[#D97706] dark:text-[#FBBF24]' },
  info: { icon: Info, cls: 'text-[#2563EB] dark:text-[#60A5FA]' },
};

export function DialogHost() {
  const { dialog, toasts } = useSyncExternalStore(subscribe, () => store, () => EMPTY);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    setClosing(false);
  }, [dialog?.id]);

  const close = (value: boolean) => {
    if (!dialog || closing) return;
    setClosing(true);
    const d = dialog;
    setTimeout(() => {
      d.resolve(value);
      if (store.dialog?.id === d.id) emit({ dialog: null });
    }, 180);
  };

  const tone = dialog?.tone || 'info';
  const meta = TONE_META[tone];
  const ToneIcon = meta.icon;
  const showCancel = dialog?.showCancel !== false;

  return (
    <>
      {/* Toasts */}
      <div
        className="fixed inset-x-0 z-[120] flex flex-col items-center gap-2 px-4 pointer-events-none"
        style={{ top: 'calc(env(safe-area-inset-top, 0px) + 14px)' }}
        aria-live="polite"
      >
        {toasts.map((t) => {
          const tm = TOAST_META[t.type];
          const TIcon = tm.icon;
          return (
            <div
              key={t.id}
              role="status"
              className={`${t.leaving ? 'fin-toast-out' : 'fin-toast-in'} pointer-events-auto max-w-sm w-full flex items-center gap-3 pl-3 pr-4 py-3 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/10 shadow-[0_12px_32px_-8px_rgba(0,0,0,0.28)]`}
            >
              <TIcon className={`w-5 h-5 shrink-0 ${tm.cls}`} />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug">
                {t.message}
              </p>
            </div>
          );
        })}
      </div>

      {/* Diálogo */}
      {dialog && (
        <div
          className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="fin-dialog-title"
        >
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => close(false)}
            className={`absolute inset-0 bg-black/45 backdrop-blur-[2px] ${closing ? 'fin-fade-out' : 'fin-fade-in'}`}
          />
          <div
            className={`${closing ? 'fin-sheet-out' : 'fin-sheet-in'} relative w-full sm:max-w-sm mx-0 sm:mx-4 bg-white dark:bg-[#141416] rounded-t-[28px] sm:rounded-[28px] px-6 pt-3 sm:pt-6 shadow-2xl border-t sm:border border-slate-200/70 dark:border-white/10`}
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="sm:hidden mx-auto mb-5 h-1.5 w-11 rounded-full bg-slate-200 dark:bg-white/15" />
            <div className="flex flex-col items-center text-center">
              <div className={`w-16 h-16 rounded-[22px] flex items-center justify-center mb-4 ${meta.ring}`}>
                <ToneIcon className="w-7 h-7" strokeWidth={2.2} />
              </div>
              <h2
                id="fin-dialog-title"
                className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white"
              >
                {dialog.title}
              </h2>
              {dialog.message && (
                <p className="mt-2 text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  {dialog.message}
                </p>
              )}
            </div>
            <div className={`mt-6 grid gap-2.5 ${showCancel ? 'grid-cols-2' : 'grid-cols-1'}`}>
              {showCancel && (
                <button
                  type="button"
                  onClick={() => close(false)}
                  className="h-12 rounded-2xl bg-slate-100 dark:bg-white/[0.07] text-sm font-bold text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-transform"
                >
                  {dialog.cancelText || 'Cancelar'}
                </button>
              )}
              <button
                type="button"
                autoFocus
                onClick={() => close(true)}
                className={`h-12 rounded-2xl text-sm font-bold active:scale-[0.98] transition-transform ${meta.btn}`}
              >
                {dialog.confirmText || 'Aceptar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
