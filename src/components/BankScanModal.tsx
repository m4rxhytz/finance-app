'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  Loader2,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BankAvatar, resolveBankLogoId } from '@/components/BankLogo';
import { showToast } from '@/components/DialogHost';
import { scanFinanceApps, type DetectedBankApp } from '@/lib/app-scanner';
import { db, generateId } from '@/lib/db';
import { ACCOUNT_PRESETS, type AccountPreset } from '@/lib/presets';
import type { Account, Currency } from '@/types/finance';

type Phase = 'consent' | 'scanning' | 'results';

interface CandidateRow {
  key: string;
  preset: AccountPreset;
  selected: boolean;
  currency: Currency;
  balanceStr: string;
  alreadyExists: boolean;
  fromScan: boolean;
}

const POPULAR_LOGO_IDS = [
  'banesco',
  'bdv',
  'mercantil',
  'provincial',
  'bnc',
  'bancamiga',
  'binance',
  'zinli',
  'wally',
  'paypal',
  'zelle',
  'eldorado',
];

function makeKey(p: AccountPreset): string {
  return p.logoId || p.name.toLowerCase();
}

export function BankScanModal() {
  const { accounts, bankScanOpen, closeBankScan, updateSettings } = useApp();

  const [phase, setPhase] = useState<Phase>('consent');
  const [totalScanned, setTotalScanned] = useState(0);
  const [rows, setRows] = useState<CandidateRow[]>([]);
  const [showManualCatalog, setShowManualCatalog] = useState(false);
  const [catalogQuery, setCatalogQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!bankScanOpen) return;
    setPhase('consent');
    setTotalScanned(0);
    setRows([]);
    setShowManualCatalog(false);
    setCatalogQuery('');
    setSaving(false);
  }, [bankScanOpen]);

  const existingLogoIds = useMemo(() => {
    const set = new Set<string>();
    for (const acc of accounts) {
      const lid = resolveBankLogoId(acc.name, acc.institution);
      if (lid) set.add(lid);
    }
    return set;
  }, [accounts]);

  const catalogFiltered = useMemo(() => {
    const existingKeys = new Set(rows.map((r) => r.key));
    const q = catalogQuery.trim().toLowerCase();
    const list = ACCOUNT_PRESETS.filter((p) => {
      if (existingKeys.has(makeKey(p))) return false;
      if (!q) return POPULAR_LOGO_IDS.includes(p.logoId || '');
      return (
        p.name.toLowerCase().includes(q) ||
        p.institution.toLowerCase().includes(q)
      );
    });
    return q ? list.slice(0, 12) : list;
  }, [rows, catalogQuery]);

  if (!bankScanOpen) return null;

  const markPromptedAndClose = async () => {
    await updateSettings({ bankScanPrompted: true });
    closeBankScan();
  };

  const handleStartScan = async () => {
    setPhase('scanning');
    try {
      const res = await scanFinanceApps();
      setTotalScanned(res.totalScanned);
      const detectedRows: CandidateRow[] = res.detected.map((d: DetectedBankApp) => {
        const key = makeKey(d.preset);
        const alreadyExists = d.preset.logoId ? existingLogoIds.has(d.preset.logoId) : false;
        return {
          key,
          preset: d.preset,
          selected: !alreadyExists,
          currency: d.preset.currency,
          balanceStr: '',
          alreadyExists,
          fromScan: true,
        };
      });
      setRows(detectedRows);
      setShowManualCatalog(detectedRows.length === 0);
      setPhase('results');
    } catch {
      setRows([]);
      setShowManualCatalog(true);
      setPhase('results');
      showToast('No se pudo leer la lista de apps. Puedes elegir tus bancos abajo.', 'warning', 3200);
    }
  };

  const toggleRow = (key: string) => {
    setRows((prev) =>
      prev.map((r) => (r.key === key && !r.alreadyExists ? { ...r, selected: !r.selected } : r))
    );
  };

  const updateRowCurrency = (key: string, currency: Currency) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, currency } : r)));
  };

  const updateRowBalance = (key: string, balanceStr: string) => {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, balanceStr } : r)));
  };

  const addManualPreset = (preset: AccountPreset) => {
    const key = makeKey(preset);
    if (rows.some((r) => r.key === key)) return;
    const alreadyExists = preset.logoId ? existingLogoIds.has(preset.logoId) : false;
    setRows((prev) => [
      ...prev,
      {
        key,
        preset,
        selected: !alreadyExists,
        currency: preset.currency,
        balanceStr: '',
        alreadyExists,
        fromScan: false,
      },
    ]);
  };

  const selectedNewRows = rows.filter((r) => r.selected && !r.alreadyExists);

  const handleCreateSelected = async () => {
    if (selectedNewRows.length === 0) {
      await markPromptedAndClose();
      return;
    }
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const toInsert: Account[] = selectedNewRows.map((r, idx) => {
        const parsed = Number.parseFloat(r.balanceStr.replace(',', '.'));
        const bal = Number.isFinite(parsed) ? parsed : 0;
        const ts = new Date(Date.now() + idx).toISOString();
        return {
          id: generateId('acc'),
          name: r.preset.name,
          institution: r.preset.institution,
          group: r.preset.group,
          currency: r.currency,
          initialBalance: bal,
          color: r.preset.color,
          icon: r.preset.icon,
          createdAt: ts || nowIso,
        };
      });
      await db.accounts.bulkPut(toInsert);
      await updateSettings({ bankScanPrompted: true });
      showToast(
        toInsert.length === 1
          ? `Se creó la cuenta ${toInsert[0].name}`
          : `Se crearon ${toInsert.length} cuentas`,
        'success',
        3200
      );
      closeBankScan();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      onClick={() => {
        if (phase === 'consent') markPromptedAndClose();
      }}
      className="fixed inset-0 z-[60] bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="fin-sheet-in w-full sm:max-w-md max-h-[90vh] flex flex-col bg-white rounded-t-[28px] sm:rounded-[28px] border-t sm:border border-slate-200/80 shadow-2xl overflow-hidden"
      >
        {/* Consent Phase */}
        {phase === 'consent' && (
          <div
            className="p-6 space-y-5 text-center"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)' }}
          >
            <div className="mx-auto w-16 h-16 rounded-[22px] bg-[var(--acc-soft-bg)] flex items-center justify-center relative">
              <Smartphone className="w-7 h-7 text-[var(--acc-text)]" />
              <span className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-[var(--acc-primary)] flex items-center justify-center shadow-sm">
                <Sparkles className="w-3.5 h-3.5 text-[var(--acc-on-primary)]" />
              </span>
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                ¿Analizamos tus apps financieras?
              </h2>
              <p className="text-sm leading-relaxed text-slate-500 dark:text-zinc-400">
                Podemos revisar qué apps de bancos, billeteras o cripto tienes instaladas para
                crearte tus cuentas automáticamente con su logo oficial.
              </p>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200/70 dark:border-white/5 px-4 py-3 flex items-start gap-2.5 text-left">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] dark:text-[var(--acc-text)] shrink-0 mt-0.5" />
              <p className="text-[11px] leading-relaxed text-slate-600 dark:text-zinc-300">
                Tu privacidad es total: <strong>no accedemos a contraseñas ni saldos</strong>. Tú
                ingresas el balance inicial de cada cuenta que elijas agregar.
              </p>
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleStartScan}
                className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Sparkles className="w-4 h-4" />
                <span>Analizar aplicaciones</span>
              </button>
              <button
                type="button"
                onClick={markPromptedAndClose}
                className="w-full h-11 rounded-2xl bg-slate-100 dark:bg-white/[0.07] text-sm font-semibold text-slate-600 dark:text-zinc-300 active:scale-[0.98] transition-transform"
              >
                Ahora no
              </button>
            </div>
          </div>
        )}

        {/* Scanning Phase */}
        {phase === 'scanning' && (
          <div className="p-10 flex flex-col items-center text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[var(--acc-soft-bg)] flex items-center justify-center">
              <Loader2 className="w-7 h-7 text-[var(--acc-text)] animate-spin" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Buscando apps de bancos y billeteras...
              </h2>
              <p className="text-xs text-slate-400">
                Esto solo toma un segundo.
              </p>
            </div>
          </div>
        )}

        {/* Results Phase */}
        {phase === 'results' && (
          <>
            <div className="px-5 pt-4 pb-3 border-b border-slate-100 dark:border-white/5 flex items-start justify-between gap-3 shrink-0">
              <div>
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {rows.some((r) => r.fromScan)
                    ? `Encontramos ${rows.filter((r) => r.fromScan).length} ${
                        rows.filter((r) => r.fromScan).length === 1 ? 'app financiera' : 'apps financieras'
                      }`
                    : 'Configura tus cuentas rápido'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {rows.some((r) => r.fromScan)
                    ? 'Escribe el saldo inicial de cada cuenta que quieras agregar.'
                    : totalScanned > 0
                    ? `Revisamos ${totalScanned} apps y no encontramos bancos. Agrégalos abajo.`
                    : 'Selecciona tus bancos y escribe el saldo inicial de cada uno.'}
                </p>
              </div>
              <button
                type="button"
                onClick={markPromptedAndClose}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
              {rows.length > 0 && (
                <div className="space-y-2.5">
                  {rows.map((r) => {
                    const isNational = r.preset.group === 'national';
                    const currSym = r.currency === 'VES' ? 'Bs.' : r.currency === 'EUR' ? '€' : '$';
                    return (
                      <div
                        key={r.key}
                        className={`rounded-2xl border p-3 space-y-2.5 transition ${
                          r.alreadyExists
                            ? 'bg-slate-50/70 dark:bg-[#1A1A1D]/50 border-slate-200/70 dark:border-white/5 opacity-75'
                            : r.selected
                            ? 'bg-white dark:bg-[#1A1A1E] border-[var(--acc-border)]'
                            : 'bg-slate-50/60 dark:bg-[#18181B] border-slate-200/70 dark:border-white/5'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            onClick={() => toggleRow(r.key)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition ${
                                r.alreadyExists
                                  ? 'bg-slate-200 dark:bg-white/10 border-transparent text-slate-500'
                                  : r.selected
                                  ? 'bg-[var(--acc-primary)] border-transparent text-[var(--acc-on-primary)]'
                                  : 'border-slate-300 dark:border-white/25'
                              }`}
                            >
                              {(r.selected || r.alreadyExists) && <Check className="w-3.5 h-3.5" />}
                            </span>
                            <BankAvatar
                              name={r.preset.name}
                              institution={r.preset.institution}
                              logoId={r.preset.logoId}
                              icon={r.preset.icon}
                              color={r.preset.color}
                              group={r.preset.group}
                              currency={r.currency}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                                {r.preset.name}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {r.alreadyExists
                                  ? 'Ya agregada en tus cuentas'
                                  : r.fromScan
                                  ? 'Detectada en tu teléfono'
                                  : r.currency}
                              </div>
                            </div>
                          </button>

                          {!r.alreadyExists && isNational && (
                            <div className="inline-flex rounded-full bg-slate-100 dark:bg-[#131315] p-0.5 shrink-0">
                              {(['VES', 'USD'] as Currency[]).map((c) => (
                                <button
                                  key={c}
                                  type="button"
                                  onClick={() => updateRowCurrency(r.key, c)}
                                  className={`px-2 py-1 rounded-full text-[10px] font-bold transition ${
                                    r.currency === c
                                      ? 'bg-white dark:bg-[#2A2A2E] text-slate-900 dark:text-white shadow-sm'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {c === 'VES' ? 'Bs' : '$'}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {!r.alreadyExists && r.selected && (
                          <div className="flex items-center gap-2 pl-8">
                            <span className="text-xs font-semibold text-slate-400 shrink-0">
                              Saldo inicial
                            </span>
                            <div className="flex-1 flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#131315] border border-slate-200 dark:border-white/10">
                              <span className="text-xs font-bold text-slate-400">{currSym}</span>
                              <input
                                type="number"
                                step="any"
                                inputMode="decimal"
                                value={r.balanceStr}
                                onChange={(e) => updateRowBalance(r.key, e.target.value)}
                                placeholder="0.00"
                                className="w-full bg-transparent text-right text-sm font-bold text-slate-900 dark:text-white tabular-nums focus:outline-none"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Manual Catalog Toggle & Picker */}
              <div className="pt-1 space-y-2.5">
                <button
                  type="button"
                  onClick={() => setShowManualCatalog((v) => !v)}
                  className="w-full py-2 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-zinc-300"
                >
                  <span>Agregar otros bancos manualmente</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${showManualCatalog ? 'rotate-180' : ''}`}
                  />
                </button>

                {showManualCatalog && (
                  <div className="space-y-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={catalogQuery}
                        onChange={(e) => setCatalogQuery(e.target.value)}
                        placeholder="Buscar banco o billetera..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {catalogFiltered.map((preset) => (
                        <button
                          key={makeKey(preset)}
                          type="button"
                          onClick={() => addManualPreset(preset)}
                          className="inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1.5 rounded-full bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 active:scale-95 transition-transform"
                        >
                          <BankAvatar
                            name={preset.name}
                            institution={preset.institution}
                            logoId={preset.logoId}
                            icon={preset.icon}
                            color={preset.color}
                            group={preset.group}
                            currency={preset.currency}
                            size="xs"
                          />
                          <span>{preset.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div
              className="px-5 pt-3 border-t border-slate-100 dark:border-white/5 space-y-2 shrink-0 bg-white dark:bg-[#141416]"
              style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)' }}
            >
              <button
                type="button"
                disabled={saving}
                onClick={handleCreateSelected}
                className="w-full h-12 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold disabled:opacity-50"
              >
                {saving
                  ? 'Creando cuentas...'
                  : selectedNewRows.length > 0
                  ? `Crear ${selectedNewRows.length} ${selectedNewRows.length === 1 ? 'cuenta' : 'cuentas'}`
                  : 'Listo'}
              </button>
              <button
                type="button"
                onClick={markPromptedAndClose}
                className="w-full py-2 text-xs font-semibold text-slate-400"
              >
                Omitir por ahora
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
