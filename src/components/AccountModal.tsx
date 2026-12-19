'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Flag,
  Globe,
  Search,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import { BankAvatar } from '@/components/BankLogo';
import { StyledSelect } from '@/components/StyledSelect';
import { db, generateId } from '@/lib/db';
import {
  ACCOUNT_COLORS,
  ACCOUNT_PRESETS,
  type AccountPreset,
} from '@/lib/presets';
import type { Account, AccountGroup, Currency } from '@/types/finance';

export function AccountModal({
  open,
  editingAccount,
  onClose,
}: {
  open: boolean;
  editingAccount: Account | null;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'national' | 'international'>('national');
  const [group, setGroup] = useState<AccountGroup>('national');
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [logoId, setLogoId] = useState<string | undefined>(undefined);
  const [currency, setCurrency] = useState<Currency>('VES');
  const [initialBalance, setInitialBalance] = useState('0');
  const [color, setColor] = useState('#F59E0B');
  const [icon, setIcon] = useState('Landmark');
  const [favorite, setFavorite] = useState(false);
  const [saving, setSaving] = useState(false);

  // Full searchable bank/wallet picker sheet
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [customBankMode, setCustomBankMode] = useState(false);

  useEffect(() => {
    if (!open) {
      setPickerOpen(false);
      setPickerQuery('');
      setCustomBankMode(false);
      return;
    }

    if (editingAccount) {
      setName(editingAccount.name);
      setInstitution(editingAccount.institution);
      setGroup(editingAccount.group);
      setTab(editingAccount.group === 'national' ? 'national' : 'international');
      setCurrency(editingAccount.currency);
      setInitialBalance(String(editingAccount.initialBalance ?? 0));
      setColor(editingAccount.color);
      setIcon(editingAccount.icon);
      setFavorite(Boolean(editingAccount.favorite));
      setLogoId(undefined);
      setCustomBankMode(false);
    } else {
      setTab('national');
      setGroup('national');
      setName('');
      setInstitution('');
      setLogoId(undefined);
      setCurrency('VES');
      setInitialBalance('0');
      setColor('#F59E0B');
      setIcon('Landmark');
      setFavorite(false);
      setCustomBankMode(false);
    }
  }, [open, editingAccount]);

  const pickerList = useMemo(() => {
    const base = ACCOUNT_PRESETS.filter((p) =>
      tab === 'national'
        ? p.group === 'national'
        : p.group === 'international' || p.group === 'crypto'
    );
    const q = pickerQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.institution.toLowerCase().includes(q) ||
        p.currency.toLowerCase().includes(q)
    );
  }, [tab, pickerQuery]);

  if (!open) return null;

  const isEditingCash = editingAccount?.group === 'cash';

  const applyPreset = (preset: AccountPreset) => {
    setName(preset.name);
    setInstitution(preset.institution);
    setGroup(preset.group);
    setLogoId(preset.logoId);
    setCurrency(preset.currency);
    setColor(preset.color);
    setIcon(preset.icon);
    setCustomBankMode(false);
    setPickerOpen(false);
    setPickerQuery('');
  };

  const handleSwitchTab = (nextTab: 'national' | 'international') => {
    if (nextTab === tab) return;
    setTab(nextTab);
    setGroup(nextTab);
    if (!editingAccount) {
      setName('');
      setInstitution('');
      setLogoId(undefined);
      setCustomBankMode(false);
      setCurrency(nextTab === 'national' ? 'VES' : 'USD');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const parsedBalance = Number.parseFloat(initialBalance.replace(',', '.')) || 0;
      const nowIso = new Date().toISOString();
      const record: Account = {
        id: editingAccount ? editingAccount.id : generateId('acc'),
        name: name.trim(),
        institution: institution.trim() || name.trim(),
        group: isEditingCash ? 'cash' : group,
        currency,
        initialBalance: parsedBalance,
        color,
        icon,
        favorite,
        createdAt: editingAccount ? editingAccount.createdAt : nowIso,
      };
      await db.accounts.put(record);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const balanceLabel =
    currency === 'VES'
      ? 'Saldo en Bs'
      : currency === 'USD'
      ? 'Saldo en $'
      : currency === 'EUR'
      ? 'Saldo en €'
      : 'Saldo en USDT';

  return (
    <div className="fixed inset-0 z-50 bg-[#F5F5F7] dark:bg-[#0E0E10] text-slate-900 dark:text-white flex flex-col max-w-md mx-auto sm:max-w-lg sm:my-4 sm:rounded-3xl sm:border sm:border-white/10 overflow-hidden shadow-2xl">
      {/* Header matching 17_cuenta_manual_form.png */}
      <header className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={onClose}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h2 className="text-base font-bold">
          {editingAccount ? 'Editar cuenta' : 'Nueva cuenta'}
        </h2>
        <div className="w-10" />
      </header>

      <form
        onSubmit={handleSubmit}
        className="flex-1 flex flex-col justify-between px-4 pb-6 overflow-y-auto"
      >
        <div className="space-y-5 pt-2">
          {/* Segmented Tabs: ONLY Nacional | Internacional (Efectivo removed!) */}
          {!isEditingCash && (
            <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 grid grid-cols-2 gap-1">
              {(
                [
                  { id: 'national', label: 'Nacional', icon: Flag },
                  { id: 'international', label: 'Internacional', icon: Globe },
                ] as const
              ).map((g) => {
                const Icon = g.icon;
                const active = tab === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => handleSwitchTab(g.id)}
                    className={`py-2.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                      active
                        ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{g.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Grouped Fields Card matching 17_cuenta_manual_form.png */}
          <div className="rounded-[24px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 divide-y divide-slate-100 dark:divide-white/5 overflow-hidden">
            {/* Row 1: Cuenta -> opens full searchable bank picker with SVG logos */}
            {isEditingCash ? (
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-sm font-medium">
                  <BankAvatar
                    name={name}
                    institution={institution}
                    group="cash"
                    currency={currency}
                    size="sm"
                  />
                  <span>Cuenta</span>
                </div>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="flex-1 bg-transparent text-right text-sm font-semibold focus:outline-none"
                />
              </div>
            ) : customBankMode ? (
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-sm font-medium shrink-0">
                  <Wallet className="w-4 h-4 text-slate-400" />
                  <span>Cuenta</span>
                </div>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre de tu banco"
                  className="flex-1 bg-transparent text-right text-sm font-semibold focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="text-xs font-bold text-[var(--acc-text)] shrink-0"
                >
                  Lista
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition"
              >
                <div className="flex items-center gap-3 text-sm font-medium">
                  {name ? (
                    <BankAvatar
                      name={name}
                      institution={institution}
                      logoId={logoId}
                      icon={icon}
                      color={color}
                      group={group}
                      currency={currency}
                      size="xs"
                    />
                  ) : (
                    <Wallet className="w-4 h-4 text-slate-400" />
                  )}
                  <span>Cuenta</span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-sm truncate ${
                      name
                        ? 'font-bold text-slate-900 dark:text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    {name || 'Selecciona una'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
              </button>
            )}

            {/* Row 2: Etiqueta */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm font-medium">
                <Tag className="w-4 h-4 text-slate-400" />
                <span>Etiqueta</span>
              </div>
              <input
                type="text"
                value={institution}
                onChange={(e) => setInstitution(e.target.value)}
                placeholder="Familiar / Personal"
                className="flex-1 bg-transparent text-right text-sm text-slate-500 dark:text-zinc-300 focus:outline-none"
              />
            </div>

            {/* Row 3: Saldo */}
            <div className="px-4 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sm font-medium">
                <Banknote className="w-4 h-4 text-slate-400" />
                <span>{balanceLabel}</span>
              </div>
              <input
                type="number"
                step="any"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-32 bg-transparent text-right text-sm font-bold tabular-nums focus:outline-none"
              />
            </div>

            {/* Row 4: Toggle "Cuenta en dólares" for Nacional (17_cuenta_manual_form.png) OR currency selector */}
            {!isEditingCash && tab === 'national' ? (
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-sm font-medium">
                  <CircleDollarSign className="w-4 h-4 text-slate-400" />
                  <span>Cuenta en dólares</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={currency === 'USD'}
                  onClick={() => setCurrency((c) => (c === 'USD' ? 'VES' : 'USD'))}
                  className={`w-12 h-7 rounded-full p-1 transition flex items-center ${
                    currency === 'USD'
                      ? 'bg-[#84CC16] justify-end'
                      : 'bg-slate-200 dark:bg-[#2A2A2E] justify-start'
                  }`}
                >
                  <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                </button>
              </div>
            ) : !isEditingCash ? (
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-sm font-medium">
                  <CircleDollarSign className="w-4 h-4 text-slate-400" />
                  <span>Moneda</span>
                </div>
                <StyledSelect
                  compact
                  title="Moneda de la cuenta"
                  value={currency}
                  onChange={(val) => setCurrency(val as Currency)}
                  triggerClassName="bg-transparent border-0 px-0 py-0 text-sm font-bold text-[var(--acc-text)]"
                  options={[
                    { value: 'USD', label: 'USD (Dólares)' },
                    { value: 'USDT', label: 'USDT (Cripto)' },
                    { value: 'EUR', label: 'EUR (Euros)' },
                  ]}
                />
              </div>
            ) : null}
          </div>

          {/* Color Swatches */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
              COLOR
            </span>
            <div className="rounded-[22px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-3 flex items-center gap-2.5 overflow-x-auto no-scrollbar">
              {ACCOUNT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-10 h-10 rounded-xl shrink-0 flex items-center justify-center transition ${
                    color === c
                      ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#161816]'
                      : ''
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {color === c && <Check className="w-4 h-4 text-white" />}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="mt-6 w-full py-3.5 rounded-full bg-[var(--acc-primary)] disabled:opacity-45 text-[var(--acc-on-primary)] font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition"
        >
          <Check className="w-4 h-4" />
          <span>
            {saving
              ? 'Guardando...'
              : editingAccount
              ? 'Guardar cambios'
              : 'Crear cuenta'}
          </span>
        </button>
      </form>

      {/* Full Searchable Bank / Wallet Picker Sheet with Custom Brand Logos */}
      {pickerOpen && (
        <div
          onClick={() => setPickerOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full max-w-md bg-white rounded-t-[28px] px-5 pt-3 space-y-4 h-[85vh] flex flex-col border-t border-slate-200/80 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto" />

            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-base font-extrabold">
                {tab === 'national'
                  ? 'Bancos nacionales'
                  : 'Internacional y cripto'}
              </h3>
              <span className="text-[11px] font-semibold text-slate-400">
                {pickerList.length}
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Buscar banco o billetera..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-slate-100 dark:bg-[#1D1D20] text-sm focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
              {pickerList.map((preset) => {
                const selected = name === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="w-full py-3 px-1 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 transition rounded-xl"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <BankAvatar
                        name={preset.name}
                        institution={preset.institution}
                        logoId={preset.logoId}
                        icon={preset.icon}
                        color={preset.color}
                        group={preset.group}
                        currency={preset.currency}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {preset.name}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {preset.institution !== preset.name
                            ? `${preset.institution} · ${preset.currency}`
                            : preset.currency}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        selected
                          ? 'border-[var(--acc-border)] bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                          : 'border-slate-300 dark:border-white/25'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setPickerOpen(false);
                  setCustomBankMode(true);
                  setLogoId(undefined);
                  setName('');
                }}
                className="w-full py-3.5 px-1 flex items-center gap-3 text-left text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl"
              >
                <div className="w-11 h-11 rounded-2xl border border-dashed border-slate-300 dark:border-white/20 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <div className="text-sm font-bold">Otro banco / Personalizada</div>
                  <div className="text-[11px] text-slate-400">
                    Escribe el nombre manualmente
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
