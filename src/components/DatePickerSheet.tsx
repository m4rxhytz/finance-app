'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Clock, X } from 'lucide-react';
import { formatMonthLabel, shiftMonthKey } from '@/lib/date-utils';
import {
  getCurrentMonthKey,
  getCurrentTimeHHMM,
  getTodayIsoDate,
  isFutureDateTime,
} from '@/lib/db';

function offsetIsoDate(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseHHMMTo12h(hhmm: string): { h12: number; min: number; ampm: 'AM' | 'PM' } {
  const [hStr, mStr] = (hhmm || getCurrentTimeHHMM()).split(':');
  const h24 = Math.min(23, Math.max(0, Number.parseInt(hStr, 10) || 0));
  const min = Math.min(59, Math.max(0, Number.parseInt(mStr, 10) || 0));
  const ampm: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { h12, min, ampm };
}

function to24hHHMM(h12: number, min: number, ampm: 'AM' | 'PM'): string {
  let h24 = h12 % 12;
  if (ampm === 'PM') h24 += 12;
  return `${String(h24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

function formatDateReadable(iso: string): string {
  const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return new Date(y, m - 1, d).toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function DatePickerSheet({
  open,
  value,
  title = 'Seleccionar fecha',
  allowClear = false,
  showTime = false,
  timeValue,
  onSelect,
  onSelectDateTime,
  onClose,
}: {
  open: boolean;
  value: string;
  title?: string;
  allowClear?: boolean;
  showTime?: boolean;
  timeValue?: string;
  onSelect: (isoDate: string) => void;
  onSelectDateTime?: (isoDate: string, hhmm: string) => void;
  onClose: () => void;
}) {
  const [monthKey, setMonthKey] = useState('');
  const [todayIso, setTodayIso] = useState('');
  const [draftDate, setDraftDate] = useState('');
  const [draftH12, setDraftH12] = useState(12);
  const [draftMin, setDraftMin] = useState(0);
  const [draftAmPm, setDraftAmPm] = useState<'AM' | 'PM'>('PM');

  useEffect(() => {
    if (!open) return;
    const today = getTodayIsoDate();
    setTodayIso(today);
    const initDate = value || today;
    setDraftDate(initDate);
    setMonthKey(initDate.length >= 7 ? initDate.slice(0, 7) : getCurrentMonthKey());
    if (showTime) {
      const parsed = parseHHMMTo12h(timeValue || getCurrentTimeHHMM());
      setDraftH12(parsed.h12);
      setDraftMin(parsed.min);
      setDraftAmPm(parsed.ampm);
    }
  }, [open, value, showTime, timeValue]);

  const calendarDays = useMemo(() => {
    if (!monthKey) return [];
    const [yStr, mStr] = monthKey.split('-');
    const y = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10) - 1;
    const firstDay = new Date(y, m, 1);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;
    const cells: Array<number | null> = Array(startOffset).fill(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [monthKey]);

  if (!open) return null;

  const activeDate = showTime ? draftDate : value;
  const draftTime24 = to24hHHMM(draftH12, draftMin, draftAmPm);
  const willSchedule = showTime && Boolean(draftDate) && isFutureDateTime(draftDate, draftTime24);
  const readableTime = `${String(draftH12).padStart(2, '0')}:${String(draftMin).padStart(2, '0')} ${draftAmPm === 'PM' ? 'p. m.' : 'a. m.'}`;

  const quickChips = showTime
    ? [
        { label: 'Hoy', iso: offsetIsoDate(0) },
        { label: 'Mañana', iso: offsetIsoDate(1) },
        { label: 'Ayer', iso: offsetIsoDate(-1) },
      ]
    : [
        { label: 'Hoy', iso: offsetIsoDate(0) },
        { label: 'Ayer', iso: offsetIsoDate(-1) },
        { label: 'Hace 2 días', iso: offsetIsoDate(-2) },
      ];

  const handlePickDate = (iso: string) => {
    if (showTime) {
      setDraftDate(iso);
      if (iso && iso.length >= 7) setMonthKey(iso.slice(0, 7));
    } else {
      onSelect(iso);
      onClose();
    }
  };

  const handleConfirm = () => {
    const finalDate = draftDate || getTodayIsoDate();
    onSelect(finalDate);
    onSelectDateTime?.(finalDate, draftTime24);
    onClose();
  };

  const setNow = () => {
    const now = parseHHMMTo12h(getCurrentTimeHHMM());
    setDraftH12(now.h12);
    setDraftMin(now.min);
    setDraftAmPm(now.ampm);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fin-sheet-in w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-[28px] sm:rounded-[28px] bg-white border border-slate-200/80 px-5 pt-3 space-y-4 shadow-2xl"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--acc-text)]" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center text-slate-500 dark:text-zinc-300"
            aria-label="Cerrar calendario"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Chips */}
        <div className="flex items-center gap-2 flex-wrap">
          {quickChips.map((chip) => {
            const active = activeDate === chip.iso;
            return (
              <button
                key={chip.label}
                type="button"
                onClick={() => handlePickDate(chip.iso)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                  active
                    ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                    : 'bg-slate-100 dark:bg-[#1D1D20] text-slate-700 dark:text-zinc-200'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
          {allowClear && (
            <button
              type="button"
              onClick={() => handlePickDate('')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                !activeDate
                  ? 'bg-slate-800 text-white dark:bg-white dark:text-slate-900'
                  : 'bg-slate-100 dark:bg-[#1D1D20] text-slate-500 dark:text-zinc-400'
              }`}
            >
              Sin fecha
            </button>
          )}
        </div>

        {/* Month Navigation */}
        <div className="rounded-full bg-slate-100 dark:bg-[#1D1D20] px-3 py-2 flex items-center justify-between">
          <button
            type="button"
            onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, -1))}
            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-bold text-slate-900 dark:text-white">
            {monthKey ? formatMonthLabel(monthKey) : '...'}
          </span>
          <button
            type="button"
            onClick={() => monthKey && setMonthKey(shiftMonthKey(monthKey, 1))}
            className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="space-y-2">
          <div className="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
            {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
            {calendarDays.map((day, idx) => {
              if (!day) return <div key={`empty-${idx}`} />;
              const iso = `${monthKey}-${String(day).padStart(2, '0')}`;
              const isSelected = activeDate === iso;
              const isToday = iso === todayIso;
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => handlePickDate(iso)}
                  className={`h-10 rounded-xl flex items-center justify-center font-semibold transition ${
                    isSelected
                      ? 'bg-[var(--acc-primary)] text-[var(--acc-on-primary)] font-bold shadow-sm'
                      : isToday
                      ? 'border border-[var(--acc-border)] text-[var(--acc-text)] bg-[var(--acc-soft-bg)]'
                      : 'bg-slate-50 dark:bg-[#1A1A1D] text-slate-800 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-[#26262B]'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Time Selector */}
        {showTime && (
          <div className="space-y-3 pt-1">
            <div className="rounded-2xl bg-slate-50 dark:bg-[#1A1A1D] border border-slate-200/80 dark:border-white/10 px-3.5 py-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-[var(--acc-text)] shrink-0" />
                <span className="text-xs font-bold text-slate-700 dark:text-zinc-200 truncate">
                  Hora
                </span>
                <button
                  type="button"
                  onClick={setNow}
                  className="px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-[10px] font-semibold text-slate-600 dark:text-zinc-300"
                >
                  Ahora
                </button>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  value={draftH12}
                  onChange={(e) => setDraftH12(Number.parseInt(e.target.value, 10))}
                  aria-label="Hora"
                  className="px-2 py-1.5 rounded-xl bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}
                    </option>
                  ))}
                </select>
                <span className="text-sm font-bold text-slate-400">:</span>
                <select
                  value={draftMin}
                  onChange={(e) => setDraftMin(Number.parseInt(e.target.value, 10))}
                  aria-label="Minutos"
                  className="px-2 py-1.5 rounded-xl bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 text-sm font-bold text-slate-900 dark:text-white tabular-nums"
                >
                  {Array.from({ length: 60 }, (_, i) => i).map((m) => (
                    <option key={m} value={m}>
                      {String(m).padStart(2, '0')}
                    </option>
                  ))}
                </select>

                <div className="inline-flex rounded-xl bg-slate-200/80 dark:bg-[#131315] p-0.5 border border-transparent dark:border-white/10">
                  {(['AM', 'PM'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setDraftAmPm(p)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold transition ${
                        draftAmPm === p
                          ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {willSchedule && (
              <div className="rounded-2xl bg-[var(--acc-soft-bg)] border border-[var(--acc-border)] px-3.5 py-2.5 flex items-start gap-2.5 text-left">
                <Clock className="w-4 h-4 text-[var(--acc-text)] shrink-0 mt-0.5" />
                <p className="text-[11px] leading-relaxed font-semibold text-[var(--acc-soft-text)]">
                  Fecha futura: se descontará automáticamente el {formatDateReadable(draftDate)} a las{' '}
                  {readableTime} (no afectará tu balance ni egresos hasta entonces).
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleConfirm}
              className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold active:scale-[0.98] transition-transform"
            >
              Confirmar fecha y hora
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
