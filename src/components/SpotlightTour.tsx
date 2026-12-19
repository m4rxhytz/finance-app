'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface SpotlightStep {
  target: string;
  title: string;
  description: string;
  padding?: number;
  radius?: number;
}

interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
  vw: number;
  vh: number;
}

export function SpotlightTour({
  open,
  onClose,
  steps,
}: {
  open: boolean;
  onClose: () => void;
  steps: SpotlightStep[];
}) {
  const [activeSteps, setActiveSteps] = useState<SpotlightStep[]>([]);
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<BoxRect | null>(null);

  useEffect(() => {
    if (!open) {
      setRect(null);
      return;
    }
    const available = steps.filter(
      (s) => typeof document !== 'undefined' && document.querySelector(`[data-tour="${s.target}"]`)
    );
    setActiveSteps(available);
    setIndex(0);
  }, [open, steps]);

  const current = useMemo(() => activeSteps[index] ?? null, [activeSteps, index]);

  const measure = useCallback(() => {
    if (!open || !current || typeof document === 'undefined') return;
    const el = document.querySelector(`[data-tour="${current.target}"]`) as HTMLElement | null;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setRect({
      left: r.left,
      top: r.top,
      width: r.width,
      height: r.height,
      vw: window.innerWidth,
      vh: window.innerHeight,
    });
  }, [open, current]);

  useEffect(() => {
    if (!open || !current || typeof document === 'undefined') return;
    const el = document.querySelector(`[data-tour="${current.target}"]`) as HTMLElement | null;
    if (el) {
      try {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      } catch {
        // ignore older WebView scroll options
      }
    }
    measure();
    const t1 = window.setTimeout(measure, 160);
    const t2 = window.setTimeout(measure, 360);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, current, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !current || activeSteps.length === 0) return null;

  const pad = current.padding ?? 8;
  const radius = current.radius ?? 18;

  const spotLeft = rect ? Math.max(4, rect.left - pad) : 0;
  const spotTop = rect ? Math.max(4, rect.top - pad) : 0;
  const spotRight = rect ? Math.min(rect.vw - 4, rect.left + rect.width + pad) : 0;
  const spotBottom = rect ? Math.min(rect.vh - 4, rect.top + rect.height + pad) : 0;
  const spotWidth = Math.max(24, spotRight - spotLeft);
  const spotHeight = Math.max(24, spotBottom - spotTop);

  // Smart explanation card placement (below if space, else above, clamped to viewport)
  const vw = rect?.vw ?? (typeof window !== 'undefined' ? window.innerWidth : 360);
  const vh = rect?.vh ?? (typeof window !== 'undefined' ? window.innerHeight : 760);
  const cardW = Math.min(320, vw - 24);
  const cardEstH = 178;
  const spotCenterX = rect ? spotLeft + spotWidth / 2 : vw / 2;
  const cardLeft = Math.min(vw - cardW - 12, Math.max(12, spotCenterX - cardW / 2));

  const placeBelow = !rect || spotBottom + 14 + cardEstH <= vh - 12 || spotTop < cardEstH + 24;
  const cardTop = rect
    ? placeBelow
      ? Math.min(vh - cardEstH - 12, spotBottom + 14)
      : Math.max(12, spotTop - cardEstH - 14)
    : Math.max(12, (vh - cardEstH) / 2);

  const arrowLeft = Math.min(cardW - 26, Math.max(18, spotCenterX - cardLeft));
  const isFirst = index === 0;
  const isLast = index === activeSteps.length - 1;

  return (
    <>
      {/* Interaction shield */}
      <div
        className="fixed inset-0 z-[70]"
        onClick={(e) => e.stopPropagation()}
        aria-hidden="true"
      />

      {/* Glowing spotlight cutout with darkened backdrop */}
      {rect && (
        <div
          className="fixed z-[71] pointer-events-none"
          style={{
            left: `${spotLeft}px`,
            top: `${spotTop}px`,
            width: `${spotWidth}px`,
            height: `${spotHeight}px`,
            borderRadius: `${radius}px`,
            border: '2px solid #52A675',
            boxShadow:
              '0 0 0 9999px rgba(15, 23, 42, 0.76), 0 0 0 5px rgba(82, 166, 117, 0.28)',
            transition: 'all 280ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        />
      )}

      {/* Floating explanation card */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={current.title}
        className="fixed z-[72] bg-white rounded-[22px] border border-slate-200 shadow-2xl p-4 space-y-3"
        style={{
          left: `${cardLeft}px`,
          top: `${cardTop}px`,
          width: `${cardW}px`,
          transition: 'all 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Subtle directional arrow */}
        {rect && (
          <span
            aria-hidden="true"
            className="w-3 h-3 bg-white border-slate-200 rotate-45 absolute"
            style={
              placeBelow
                ? {
                    left: `${arrowLeft - 6}px`,
                    top: '-7px',
                    borderTopWidth: '1px',
                    borderLeftWidth: '1px',
                  }
                : {
                    left: `${arrowLeft - 6}px`,
                    bottom: '-7px',
                    borderBottomWidth: '1px',
                    borderRightWidth: '1px',
                  }
            }
          />
        )}

        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold tabular-nums">
              {index + 1} / {activeSteps.length}
            </span>
            <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
              {current.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0"
            aria-label="Cerrar guía"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">{current.description}</p>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-bold text-slate-400 hover:text-slate-600 px-1 py-1"
          >
            Omitir
          </button>

          <div className="flex items-center gap-1.5">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setIndex((i) => Math.min(activeSteps.length - 1, i + 1));
                }
              }}
              className="px-3.5 py-1.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold inline-flex items-center gap-1"
            >
              <span>{isLast ? 'Entendido' : 'Siguiente'}</span>
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
