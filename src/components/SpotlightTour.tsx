'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';

export interface SpotlightStep {
  target: string;
  title: string;
  description: string;
  padding?: number;
  radius?: number;
}

interface AnimState {
  initialized: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
  cardX: number;
  cardY: number;
  arrowX: number;
}

function buildCutoutPath(
  vw: number,
  vh: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): string {
  const cr = Math.max(0, Math.min(r, w / 2, h / 2));
  const x2 = x + w;
  const y2 = y + h;
  return (
    `M0 0H${vw}V${vh}H0Z ` +
    `M${x + cr} ${y}` +
    `H${x2 - cr}` +
    `A${cr} ${cr} 0 0 1 ${x2} ${y + cr}` +
    `V${y2 - cr}` +
    `A${cr} ${cr} 0 0 1 ${x2 - cr} ${y2}` +
    `H${x + cr}` +
    `A${cr} ${cr} 0 0 1 ${x} ${y2 - cr}` +
    `V${y + cr}` +
    `A${cr} ${cr} 0 0 1 ${x + cr} ${y}Z`
  );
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
  const [visible, setVisible] = useState(false);

  const backdropPathRef = useRef<SVGPathElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const arrowRef = useRef<HTMLSpanElement | null>(null);
  const closingRef = useRef(false);
  const placeBelowRef = useRef(true);
  const settleFramesRef = useRef(0);
  const rafRef = useRef(0);
  const lastTsRef = useRef(0);
  const currentRef = useRef<SpotlightStep | null>(null);

  const animRef = useRef<AnimState>({
    initialized: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    r: 18,
    cardX: 12,
    cardY: 120,
    arrowX: 48,
  });

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setVisible(false);
    window.setTimeout(() => {
      closingRef.current = false;
      onClose();
    }, 160);
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      animRef.current.initialized = false;
      return;
    }
    closingRef.current = false;
    const available = steps.filter(
      (s) =>
        typeof document !== 'undefined' &&
        Boolean(document.querySelector(`[data-tour="${s.target}"]`))
    );
    setActiveSteps(available);
    setIndex(0);
    animRef.current.initialized = false;
    const raf = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(raf);
  }, [open, steps]);

  const current = useMemo(() => activeSteps[index] ?? null, [activeSteps, index]);
  currentRef.current = current;

  const applyDom = useCallback((vw: number, vh: number, placeBelow: boolean) => {
    const a = animRef.current;
    if (svgRef.current) {
      svgRef.current.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    }
    if (backdropPathRef.current) {
      backdropPathRef.current.setAttribute(
        'd',
        buildCutoutPath(vw, vh, a.x, a.y, a.w, a.h, a.r)
      );
    }
    if (ringRef.current) {
      ringRef.current.style.transform = `translate3d(${a.x.toFixed(2)}px, ${a.y.toFixed(2)}px, 0)`;
      ringRef.current.style.width = `${a.w.toFixed(2)}px`;
      ringRef.current.style.height = `${a.h.toFixed(2)}px`;
      ringRef.current.style.borderRadius = `${a.r.toFixed(1)}px`;
    }
    if (cardRef.current) {
      cardRef.current.style.transform = `translate3d(${a.cardX.toFixed(2)}px, ${a.cardY.toFixed(2)}px, 0)`;
    }
    if (arrowRef.current) {
      arrowRef.current.style.transform = `translate3d(${(a.arrowX - 6).toFixed(2)}px, 0, 0) rotate(45deg)`;
      if (placeBelow) {
        arrowRef.current.style.top = '-7px';
        arrowRef.current.style.bottom = 'auto';
        arrowRef.current.style.borderTopWidth = '1px';
        arrowRef.current.style.borderLeftWidth = '1px';
        arrowRef.current.style.borderBottomWidth = '0px';
        arrowRef.current.style.borderRightWidth = '0px';
      } else {
        arrowRef.current.style.top = 'auto';
        arrowRef.current.style.bottom = '-7px';
        arrowRef.current.style.borderTopWidth = '0px';
        arrowRef.current.style.borderLeftWidth = '0px';
        arrowRef.current.style.borderBottomWidth = '1px';
        arrowRef.current.style.borderRightWidth = '1px';
      }
    }
  }, []);

  const tick = useCallback(
    (now: number) => {
      const step = currentRef.current;
      if (!step || typeof document === 'undefined') {
        rafRef.current = 0;
        return;
      }
      const el = document.querySelector(`[data-tour="${step.target}"]`) as HTMLElement | null;
      if (!el) {
        rafRef.current = 0;
        return;
      }

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const raw = el.getBoundingClientRect();
      const pad = step.padding ?? 8;
      const targetR = step.radius ?? 18;

      const tLeft = Math.max(4, raw.left - pad);
      const tTop = Math.max(4, raw.top - pad);
      const tRight = Math.min(vw - 4, raw.left + raw.width + pad);
      const tBottom = Math.min(vh - 4, raw.top + raw.height + pad);
      const tW = Math.max(24, tRight - tLeft);
      const tH = Math.max(24, tBottom - tTop);

      const cardW = Math.min(320, vw - 24);
      const cardH = cardRef.current?.offsetHeight || 176;
      const spotCenterX = tLeft + tW / 2;
      const tCardX = Math.min(vw - cardW - 12, Math.max(12, spotCenterX - cardW / 2));

      const spaceBelow = vh - tBottom - 14;
      const spaceAbove = tTop - 14;
      const placeBelow = spaceBelow >= cardH + 10 || spaceBelow >= spaceAbove;
      placeBelowRef.current = placeBelow;

      const tCardY = placeBelow
        ? Math.min(vh - cardH - 12, tBottom + 14)
        : Math.max(12, tTop - cardH - 14);
      const tArrowX = Math.min(cardW - 26, Math.max(18, spotCenterX - tCardX));

      const a = animRef.current;
      if (!a.initialized) {
        a.initialized = true;
        a.x = tLeft;
        a.y = tTop;
        a.w = tW;
        a.h = tH;
        a.r = targetR;
        a.cardX = tCardX;
        a.cardY = tCardY;
        a.arrowX = tArrowX;
        applyDom(vw, vh, placeBelow);
        settleFramesRef.current = 8;
        rafRef.current = 0;
        return;
      }

      const dt = lastTsRef.current ? Math.min(0.05, Math.max(0.001, (now - lastTsRef.current) / 1000)) : 1 / 60;
      lastTsRef.current = now;
      const alpha = 1 - Math.exp(-18 * dt);

      const lerp = (curr: number, target: number) => curr + (target - curr) * alpha;
      a.x = lerp(a.x, tLeft);
      a.y = lerp(a.y, tTop);
      a.w = lerp(a.w, tW);
      a.h = lerp(a.h, tH);
      a.r = lerp(a.r, targetR);
      a.cardX = lerp(a.cardX, tCardX);
      a.cardY = lerp(a.cardY, tCardY);
      a.arrowX = lerp(a.arrowX, tArrowX);

      applyDom(vw, vh, placeBelow);

      const maxDiff = Math.max(
        Math.abs(tLeft - a.x),
        Math.abs(tTop - a.y),
        Math.abs(tW - a.w),
        Math.abs(tH - a.h),
        Math.abs(tCardX - a.cardX),
        Math.abs(tCardY - a.cardY),
        Math.abs(tArrowX - a.arrowX)
      );

      if (maxDiff < 0.35) {
        settleFramesRef.current += 1;
      } else {
        settleFramesRef.current = 0;
      }

      if (settleFramesRef.current >= 8) {
        a.x = tLeft;
        a.y = tTop;
        a.w = tW;
        a.h = tH;
        a.r = targetR;
        a.cardX = tCardX;
        a.cardY = tCardY;
        a.arrowX = tArrowX;
        applyDom(vw, vh, placeBelow);
        rafRef.current = 0;
        lastTsRef.current = 0;
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    },
    [applyDom]
  );

  const wakeLoop = useCallback(() => {
    settleFramesRef.current = 0;
    if (!rafRef.current) {
      lastTsRef.current = 0;
      rafRef.current = window.requestAnimationFrame(tick);
    }
  }, [tick]);

  useEffect(() => {
    if (!open || !current || typeof document === 'undefined') return;
    const el = document.querySelector(`[data-tour="${current.target}"]`) as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (r.top < 72 || r.bottom > vh - 210) {
        try {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        } catch {
          // ignore older WebView scroll options
        }
      }
    }

    wakeLoop();

    const onScrollOrResize = () => wakeLoop();
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    window.addEventListener('scroll', onScrollOrResize, { passive: true, capture: true });

    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, [open, current, wakeLoop]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handleClose]);

  if (!open || !current || activeSteps.length === 0) return null;

  const isFirst = index === 0;
  const isLast = index === activeSteps.length - 1;
  const cardW =
    typeof window !== 'undefined' ? Math.min(320, window.innerWidth - 24) : 320;

  return (
    <div
      className={`fixed inset-0 z-[70] transition-opacity duration-200 ease-out ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Interaction shield */}
      <div
        className="fixed inset-0"
        onClick={(e) => e.stopPropagation()}
        aria-hidden="true"
      />

      {/* GPU-friendly SVG evenodd darkened backdrop with smooth rounded cutout */}
      <svg
        ref={svgRef}
        className="fixed inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
        style={{ willChange: 'contents' }}
      >
        <path
          ref={backdropPathRef}
          fill="rgba(15, 23, 42, 0.74)"
          fillRule="evenodd"
        />
      </svg>

      {/* Lightweight emerald highlight ring moved via translate3d */}
      <div
        ref={ringRef}
        aria-hidden="true"
        className="fixed top-0 left-0 pointer-events-none"
        style={{
          border: '2px solid #52A675',
          boxShadow: '0 0 0 4px rgba(82, 166, 117, 0.28)',
          willChange: 'transform, width, height',
        }}
      />

      {/* Floating explanation card moved strictly via translate3d */}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-label={current.title}
        className="fixed top-0 left-0 bg-white dark:bg-[#18181B] rounded-[22px] border border-slate-200 dark:border-white/15 shadow-2xl p-4"
        style={{
          width: `${cardW}px`,
          willChange: 'transform',
        }}
      >
        {/* Directional arrow moved strictly via translate3d */}
        <span
          ref={arrowRef}
          aria-hidden="true"
          className="w-3 h-3 bg-white dark:bg-[#18181B] border-slate-200 dark:border-white/15 absolute left-0"
          style={{
            top: '-7px',
            borderTopWidth: '1px',
            borderLeftWidth: '1px',
            willChange: 'transform',
          }}
        />

        <div key={current.target} className="space-y-3 fin-fade-in">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[10px] font-extrabold tabular-nums">
                {index + 1} / {activeSteps.length}
              </span>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-snug">
                {current.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-200 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
              aria-label="Cerrar guía"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">{current.description}</p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="text-[11px] font-bold text-slate-400 dark:text-zinc-400 hover:text-slate-600 dark:hover:text-zinc-200 px-1 py-1"
            >
              Omitir
            </button>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  className="px-3 py-1.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition-transform"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isLast) {
                    handleClose();
                  } else {
                    setIndex((i) => Math.min(activeSteps.length - 1, i + 1));
                  }
                }}
                className="px-3.5 py-1.5 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold inline-flex items-center gap-1 active:scale-95 transition-transform"
              >
                <span>{isLast ? 'Entendido' : 'Siguiente'}</span>
                {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
