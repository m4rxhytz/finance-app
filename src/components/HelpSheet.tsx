'use client';

import { HelpCircle, X } from 'lucide-react';

export interface HelpItem {
  heading: string;
  text: string;
}

export function HelpSheet({
  open,
  onClose,
  title,
  items,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  items: HelpItem[];
}) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fin-sheet-in w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white border border-slate-200/80 px-5 pt-3 space-y-4 max-h-[82vh] overflow-y-auto shadow-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center">
              <HelpCircle className="w-4 h-4" />
            </span>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-500 dark:text-zinc-300"
            aria-label="Cerrar ayuda"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          {items.map((item) => (
            <div
              key={item.heading}
              className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200/70 dark:border-white/5 p-3.5 space-y-1"
            >
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {item.heading}
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                {item.text}
              </p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold"
        >
          Entendido
        </button>
      </div>
    </div>
  );
}
