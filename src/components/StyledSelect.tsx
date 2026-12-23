'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, X } from 'lucide-react';

export interface StyledSelectOption {
  value: string;
  label: string;
  subtitle?: string;
  group?: string;
  icon?: ReactNode;
}

export function StyledSelect({
  value,
  onChange,
  options,
  title,
  placeholder = 'Seleccionar...',
  triggerClassName = '',
  compact = false,
}: {
  value: string;
  onChange: (value: string) => void;
  options: StyledSelectOption[];
  title: string;
  placeholder?: string;
  triggerClassName?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  const selected = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  const grouped = useMemo(() => {
    const sections: Array<{ group: string; items: StyledSelectOption[] }> = [];
    for (const opt of options) {
      const g = opt.group || '';
      const existing = sections.find((s) => s.group === g);
      if (existing) {
        existing.items.push(opt);
      } else {
        sections.push({ group: g, items: [opt] });
      }
    }
    return sections;
  }, [options]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex items-center justify-between gap-2 text-left transition active:scale-[0.99] ${
          compact
            ? 'px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-zinc-100'
            : 'w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-zinc-100'
        } ${triggerClassName}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selected?.icon && <span className="shrink-0 flex items-center">{selected.icon}</span>}
          <span className={`truncate ${selected ? '' : 'text-slate-400 font-normal'}`}>
            {selected?.label || placeholder}
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-[2px] fin-fade-in p-0 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="fin-sheet-in w-full sm:max-w-md bg-white dark:bg-[#141416] border border-slate-200/80 dark:border-white/10 rounded-t-[28px] sm:rounded-[28px] max-h-[80vh] flex flex-col shadow-2xl overflow-hidden"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)' }}
            >
              <div className="px-5 pt-3 pb-3 border-b border-slate-100 dark:border-white/10 shrink-0 space-y-2.5">
                <div className="w-10 h-1.5 rounded-full bg-slate-200 dark:bg-white/15 mx-auto sm:hidden" />
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">{title}</h3>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-200 flex items-center justify-center shrink-0"
                    aria-label="Cerrar"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto px-4 py-3 space-y-4">
                {grouped.map((sec) => (
                  <div key={sec.group || '__default__'} className="space-y-1.5">
                    {sec.group && (
                      <div className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {sec.group}
                      </div>
                    )}
                    <div className="rounded-2xl bg-slate-50/70 dark:bg-[#1A1A1E] border border-slate-200/70 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
                      {sec.items.map((opt) => {
                        const active = opt.value === value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => {
                              onChange(opt.value);
                              setOpen(false);
                            }}
                            className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left transition ${
                              active
                                ? 'bg-white dark:bg-[#222227]'
                                : 'hover:bg-white/80 dark:hover:bg-white/5'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {opt.icon && (
                                <span className="shrink-0 flex items-center">{opt.icon}</span>
                              )}
                              <div className="min-w-0">
                                <div
                                  className={`text-xs truncate ${
                                    active
                                      ? 'font-extrabold text-slate-900 dark:text-white'
                                      : 'font-semibold text-slate-800 dark:text-zinc-200'
                                  }`}
                                >
                                  {opt.label}
                                </div>
                                {opt.subtitle && (
                                  <div className="text-[11px] text-slate-400 truncate mt-0.5">
                                    {opt.subtitle}
                                  </div>
                                )}
                              </div>
                            </div>

                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition ${
                                active
                                  ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] border-transparent'
                                  : 'border-slate-300 dark:border-white/25 bg-white dark:bg-transparent'
                              }`}
                            >
                              {active && <Check className="w-3 h-3 stroke-[2.5]" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
