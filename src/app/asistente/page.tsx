'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Mic,
  Plus,
  Send,
  Sparkles,
  TrendingUp,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { getCurrentMonthKey } from '@/lib/db';
import { shiftMonthKey } from '@/lib/date-utils';
import { convertAmount, formatCurrency } from '@/lib/rates';

interface ChatMsg {
  role: 'user' | 'assistant';
  text: string;
}

export default function AsistentePage() {
  const router = useRouter();
  const { accounts, categories, transactions, balances, rates, settings, openQuickEntry } =
    useApp();

  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');

  const answerLocally = (prompt: string): string => {
    const p = prompt.toLowerCase();
    const curMonth = getCurrentMonthKey();
    const prevMonth = shiftMonthKey(curMonth, -1);
    const disp = settings.displayCurrency;
    const pref = settings.ratePreference;

    let monthExp = 0;
    let monthInc = 0;
    let prevExp = 0;
    const catTotals = new Map<string, number>();

    for (const tx of transactions) {
      const v = convertAmount(tx.amount, tx.currency, disp, rates, pref);
      if (tx.date.startsWith(curMonth)) {
        if (tx.type === 'expense') {
          monthExp += v;
          const cid = tx.categoryId || 'cat-exp-otros';
          catTotals.set(cid, (catTotals.get(cid) ?? 0) + v);
        } else if (tx.type === 'income') {
          monthInc += v;
        }
      } else if (tx.date.startsWith(prevMonth) && tx.type === 'expense') {
        prevExp += v;
      }
    }

    if (p.includes('balance') || p.includes('patrimonio') || p.includes('usd')) {
      const totalUsd = accounts.reduce(
        (s, a) => s + convertAmount(balances[a.id] ?? 0, a.currency, 'USD', rates, pref),
        0
      );
      const totalVes = convertAmount(totalUsd, 'USD', 'VES', rates, pref);
      return `Tu balance total consolidado es ${formatCurrency(totalUsd, 'USD')} (aprox. ${formatCurrency(totalVes, 'VES')} a tasa ${pref.toUpperCase()}) repartido en ${accounts.length} cuentas.`;
    }

    if (p.includes('categor') || p.includes('top')) {
      const catMap = new Map(categories.map((c) => [c.id, c]));
      const top = [...catTotals.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);
      if (top.length === 0) {
        return 'Todavía no tienes egresos registrados este mes para armar el top de categorías.';
      }
      return (
        'Tus principales categorías de egreso este mes:\n' +
        top
          .map(
            ([id, val], idx) =>
              `${idx + 1}. ${catMap.get(id)?.name || 'Otros'}: ${formatCurrency(val, disp)}`
          )
          .join('\n')
      );
    }

    if (p.includes('comparar') || p.includes('anterior')) {
      const diff = monthExp - prevExp;
      return `Este mes llevas ${formatCurrency(monthExp, disp)} en egresos e ${formatCurrency(
        monthInc,
        disp
      )} en ingresos. El mes anterior gastaste ${formatCurrency(prevExp, disp)} (${
        diff <= 0
          ? `${formatCurrency(Math.abs(diff), disp)} menos`
          : `${formatCurrency(diff, disp)} más`
      }).`;
    }

    return `Este mes llevas ${formatCurrency(monthExp, disp)} en egresos y ${formatCurrency(
      monthInc,
      disp
    )} en ingresos. Tu balance neto del mes es ${formatCurrency(monthInc - monthExp, disp)}.`;
  };

  const handleAsk = (question?: string) => {
    const q = (question ?? input).trim();
    if (!q) return;
    const reply = answerLocally(q);
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: q },
      { role: 'assistant', text: reply },
    ]);
    if (!question) setInput('');
  };

  const prompts = [
    { label: 'Cuánto gasté este mes', icon: Calendar },
    { label: 'Top 5 categorías de egreso', icon: Trophy },
    { label: 'Mi balance total en USD', icon: Wallet },
    { label: 'Comparar este mes vs el anterior', icon: TrendingUp },
  ];

  return (
    <div className="min-h-[100dvh] flex flex-col justify-between px-4 pt-3 pb-6">
      {/* Header matching 08_asistente_ia.png (NO Rialito logo/parrot) */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--acc-primary)]" />
          <span className="text-base font-bold">Asistente</span>
        </div>

        <button
          type="button"
          onClick={() => router.back()}
          className="w-9 h-9 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </header>

      {/* Center Content or Chat */}
      <div className="flex-1 overflow-y-auto py-6 flex flex-col justify-center">
        {messages.length === 0 ? (
          <div className="flex flex-col items-center text-center space-y-5">
            <div className="w-20 h-20 rounded-3xl bg-[var(--acc-soft-bg)] border border-[var(--acc-border)] flex items-center justify-center text-[var(--acc-text)]">
              <Sparkles className="w-10 h-10" />
            </div>

            <div>
              <h1 className="text-2xl font-extrabold">Hola, ¿cómo te ayudo?</h1>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                Consulta tus finanzas al instante, 100% gratis y offline.
              </p>
            </div>

            <div className="flex flex-col items-center gap-2.5 w-full">
              {prompts.map((p) => {
                const Icon = p.icon;
                return (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => handleAsk(p.label)}
                    className="inline-flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-semibold hover:border-[var(--acc-border)] transition"
                  >
                    <Icon className="w-4 h-4 text-[var(--acc-text)]" />
                    <span>{p.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-line ${
                  m.role === 'user'
                    ? 'ml-auto bg-[var(--acc-primary)] text-[var(--acc-on-primary)] font-semibold'
                    : 'bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10'
                }`}
              >
                {m.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom Input Bar matching 08_asistente_ia.png */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleAsk();
        }}
        className="rounded-[26px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-3 space-y-2 shadow-sm"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pregúntame sobre tus finanzas..."
          className="w-full px-2 py-1 bg-transparent text-sm focus:outline-none"
        />
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => openQuickEntry({ tab: 'manual', type: 'expense' })}
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
            title="Nuevo movimiento"
          >
            <Plus className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => openQuickEntry({ tab: 'voice' })}
              className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
              title="Dictar movimiento"
            >
              <Mic className="w-4 h-4" />
            </button>
            {input.trim() && (
              <button
                type="submit"
                className="w-9 h-9 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] flex items-center justify-center"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
