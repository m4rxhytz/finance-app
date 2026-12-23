'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowDownUp,
  ArrowUp,
  Bookmark,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Delete,
  Loader2,
  Mic,
  MicOff,
  Plus,
  Search,
  Share2,
  Tag,
  Trash2,
  Users,
  Wallet,
  Wand2,
  X,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { BankAvatar } from '@/components/BankLogo';
import { CategoryIcon } from '@/components/CategoryIcon';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { confirmDialog, showToast } from '@/components/DialogHost';
import { HelpSheet } from '@/components/HelpSheet';
import { StyledSelect } from '@/components/StyledSelect';
import { ToggleSwitch } from '@/components/ToggleSwitch';
import { parseTransactionsClient } from '@/lib/ai-client';
import {
  buildIsoTimestamp,
  db,
  generateId,
  getCurrentTimeHHMM,
  getTodayIsoDate,
  isFutureDateTime,
} from '@/lib/db';
import { convertAmount, formatCurrency } from '@/lib/rates';
import type {
  Category,
  Currency,
  ParsedTransactionDraft,
  Transaction,
  TransactionTemplate,
  TransactionType,
} from '@/types/finance';

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal?: boolean;
    0: { transcript: string };
  }>;
}

const VOICE_EXAMPLES = [
  'Gasté 450 bs en café por Banesco',
  'Recibí 120 dólares por Zelle',
  'Pagué 25$ de internet con Zinli',
  'Cambié 20 USDT de Binance a Banesco',
];

async function compressImageFile(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen inválido.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function QuickEntryModal() {
  const {
    quickEntryOpen,
    quickEntryPrefill,
    closeQuickEntry,
    accounts,
    categories,
    templates,
    balances,
    rates,
    settings,
  } = useApp();

  const editingTx = quickEntryPrefill.editingTransaction ?? null;
  const [activeTab, setActiveTab] = useState<'voice' | 'manual'>('manual');

  // Voice state
  const [voiceText, setVoiceText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [voiceError, setVoiceError] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parseMode, setParseMode] = useState<'gemini' | 'local' | null>(null);
  const [parseNotice, setParseNotice] = useState('');
  const [drafts, setDrafts] = useState<ParsedTransactionDraft[]>([]);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  // Manual / Transfer state
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amountStr, setAmountStr] = useState('0');
  const [toAmountStr, setToAmountStr] = useState('0');
  const [activeAmountTarget, setActiveAmountTarget] = useState<'from' | 'to'>('from');
  const [currency, setCurrency] = useState<Currency>('VES');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('12:00');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [sharedWith, setSharedWith] = useState('');
  const [sharedSplitCount, setSharedSplitCount] = useState(2);
  const [saving, setSaving] = useState(false);

  // Sheets & Pickers
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);
  const [accountPickerFor, setAccountPickerFor] = useState<'from' | 'to' | null>(null);
  const [catPickerOpen, setCatPickerOpen] = useState(false);
  const [catQuery, setCatQuery] = useState('');
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [templateSheetOpen, setTemplateSheetOpen] = useState(false);
  const [templateNameInput, setTemplateNameInput] = useState('');
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const [createReceivableOnShare, setCreateReceivableOnShare] = useState(true);
  const [shareStatusMsg, setShareStatusMsg] = useState('');
  const [voiceHelpOpen, setVoiceHelpOpen] = useState(false);

  const receiptInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    setVoiceSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    if (!quickEntryOpen) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setTypeDropdownOpen(false);
      setAccountPickerFor(null);
      setCatPickerOpen(false);
      setDatePickerOpen(false);
      setTemplateSheetOpen(false);
      setShareSheetOpen(false);
      setQuickCatOpen(false);
      return;
    }

    setVoiceText('');
    setVoiceError('');
    setDrafts([]);
    setParseMode(null);
    setParseNotice('');
    setTypeDropdownOpen(false);
    setAccountPickerFor(null);
    setCatPickerOpen(false);
    setDatePickerOpen(false);
    setTemplateSheetOpen(false);
    setShareSheetOpen(false);
    setQuickCatOpen(false);
    setShareStatusMsg('');
    setActiveAmountTarget('from');

    if (editingTx) {
      setActiveTab('manual');
      setTxType(editingTx.type);
      setAmountStr(String(editingTx.amount).replace('.', ','));
      setToAmountStr(
        editingTx.toAmount !== undefined ? String(editingTx.toAmount).replace('.', ',') : '0'
      );
      setCurrency(editingTx.currency);
      setAccountId(editingTx.accountId);
      setToAccountId(editingTx.toAccountId || '');
      setCategoryId(editingTx.categoryId || '');
      setNote(editingTx.note || '');
      setDate(editingTx.date || getTodayIsoDate());
      if (editingTx.createdAt) {
        const dt = new Date(editingTx.createdAt);
        if (!Number.isNaN(dt.getTime())) {
          setTime(`${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`);
        } else {
          setTime(getCurrentTimeHHMM());
        }
      } else {
        setTime(getCurrentTimeHHMM());
      }
      setReceiptDataUrl(editingTx.receiptDataUrl || '');
      setSharedWith(editingTx.sharedWith || '');
      setSharedSplitCount(editingTx.sharedSplitCount || 2);
      return;
    }

    setActiveTab(quickEntryPrefill.tab || 'manual');
    const initialType = quickEntryPrefill.type || 'expense';
    setTxType(initialType);

    const defaultAcc =
      (quickEntryPrefill.accountId &&
        accounts.find((a) => a.id === quickEntryPrefill.accountId)) ||
      (quickEntryPrefill.currency &&
        accounts.find((a) => a.currency === quickEntryPrefill.currency)) ||
      accounts[0];

    setAccountId(defaultAcc?.id || '');
    const secondAcc = accounts.find((a) => a.id !== defaultAcc?.id) || defaultAcc;
    setToAccountId(secondAcc?.id || '');
    setCurrency(quickEntryPrefill.currency || defaultAcc?.currency || 'VES');
    setAmountStr(
      quickEntryPrefill.amount ? String(quickEntryPrefill.amount).replace('.', ',') : '0'
    );
    setToAmountStr('0');
    setNote(quickEntryPrefill.note || '');
    setDate(getTodayIsoDate());
    setTime(getCurrentTimeHHMM());
    setReceiptDataUrl('');
    setSharedWith('');
    setSharedSplitCount(2);
    // Do NOT pre-select a category like "Restaurantes y Café"
    setCategoryId('');
  }, [quickEntryOpen, quickEntryPrefill, editingTx, accounts]);

  // Clear categoryId only if switching between expense <-> income invalidates it
  useEffect(() => {
    if (!quickEntryOpen || txType === 'transfer' || !categoryId) return;
    const valid = categories.some((c) => c.id === categoryId && c.type === txType);
    if (!valid) {
      setCategoryId('');
    }
  }, [txType, categories, categoryId, quickEntryOpen]);

  const fromAccObj = accounts.find((a) => a.id === accountId);
  const toAccObj = accounts.find((a) => a.id === toAccountId);
  const selectedCat = categories.find((c) => c.id === categoryId);

  const parseNum = (s: string) => Number.parseFloat(s.replace(',', '.')) || 0;

  const formatTime12h = (hhmm: string) => {
    const [hStr, mStr] = (hhmm || '12:00').split(':');
    const h24 = Math.min(23, Math.max(0, Number.parseInt(hStr, 10) || 0));
    const min = Math.min(59, Math.max(0, Number.parseInt(mStr, 10) || 0));
    const suffix = h24 >= 12 ? 'p. m.' : 'a. m.';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${String(min).padStart(2, '0')} ${suffix}`;
  };

  const formatShortChipDate = (iso: string) => {
    if (!iso || iso === getTodayIsoDate()) return 'Hoy';
    const [y, m, d] = iso.split('-').map((n) => Number.parseInt(n, 10));
    if (!y || !m || !d) return iso;
    return new Date(y, m - 1, d).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' });
  };

  const isFutureScheduled =
    !editingTx &&
    txType !== 'transfer' &&
    isFutureDateTime(date || getTodayIsoDate(), time);

  const parsedCurrentAmt = parseNum(amountStr);
  const srcCurrEffective = txType === 'transfer' ? fromAccObj?.currency || currency : currency;
  const rawAccBalance = fromAccObj ? (balances[fromAccObj.id] ?? 0) : 0;
  const editingRefundInAccCurr =
    editingTx &&
    fromAccObj &&
    editingTx.accountId === fromAccObj.id &&
    (editingTx.type === 'expense' || editingTx.type === 'transfer')
      ? convertAmount(
          editingTx.amount,
          editingTx.currency,
          fromAccObj.currency,
          rates,
          settings.ratePreference
        )
      : 0;
  const availableAccBalance = rawAccBalance + editingRefundInAccCurr;
  const amtInAccCurr =
    fromAccObj && parsedCurrentAmt > 0
      ? convertAmount(
          parsedCurrentAmt,
          srcCurrEffective,
          fromAccObj.currency,
          rates,
          settings.ratePreference
        )
      : 0;
  const exceedsBalance = Boolean(
    fromAccObj &&
      parsedCurrentAmt > 0 &&
      (txType === 'expense' || txType === 'transfer') &&
      amtInAccCurr > availableAccBalance + 0.0001
  );

  useEffect(() => {
    if (txType !== 'transfer' || activeAmountTarget !== 'from' || !toAccObj) return;
    const srcNum = parseNum(amountStr);
    if (srcNum <= 0) {
      setToAmountStr('0');
      return;
    }
    const conv = convertAmount(
      srcNum,
      fromAccObj?.currency || currency,
      toAccObj.currency,
      rates,
      settings.ratePreference
    );
    setToAmountStr(conv.toFixed(2).replace('.', ','));
  }, [
    amountStr,
    txType,
    activeAmountTarget,
    fromAccObj,
    toAccObj,
    currency,
    rates,
    settings.ratePreference,
  ]);

  const groupedCategories = useMemo(() => {
    const targetType = txType === 'income' ? 'income' : 'expense';
    const ofType = categories.filter((c) => c.type === targetType);
    const q = catQuery.trim().toLowerCase();

    const parents = ofType.filter((c) => !c.parentId);
    const orphans = ofType.filter(
      (c) => c.parentId && !parents.some((p) => p.id === c.parentId)
    );

    const groups: Array<{ parent: Category; children: Category[] }> = [];
    for (const parent of [...parents, ...orphans]) {
      const children = ofType.filter((c) => c.parentId === parent.id);
      if (!q) {
        groups.push({ parent, children });
      } else {
        const parentMatches = parent.name.toLowerCase().includes(q);
        const matchingChildren = children.filter((c) =>
          c.name.toLowerCase().includes(q)
        );
        if (parentMatches || matchingChildren.length > 0) {
          groups.push({
            parent,
            children: parentMatches ? children : matchingChildren,
          });
        }
      }
    }
    return groups;
  }, [categories, txType, catQuery]);

  if (!quickEntryOpen) return null;

  const pressKeypad = (key: string) => {
    const setter = activeAmountTarget === 'to' ? setToAmountStr : setAmountStr;
    setter((prev) => {
      if (key === 'C') return '0';
      if (key === 'BACK') return prev.length <= 1 ? '0' : prev.slice(0, -1);
      if (key === ',') return prev.includes(',') ? prev : prev + ',';
      if (key === '00') return prev === '0' ? '0' : prev + '00';
      if (prev === '0') return key;
      if (prev.includes(',') && prev.split(',')[1].length >= 2) return prev;
      return prev + key;
    });
  };

  const handleSaveManual = async () => {
    const parsedAmt = parseNum(amountStr);
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0 || !accountId) return;

    if (exceedsBalance && fromAccObj) {
      const remaining = availableAccBalance - amtInAccCurr;
      const ok = await confirmDialog({
        title: 'Esto excede tu dinero disponible',
        message:
          availableAccBalance <= 0
            ? `No tienes saldo disponible en ${fromAccObj.name} (${formatCurrency(availableAccBalance, fromAccObj.currency)}). ¿Deseas registrarlo de todas formas?`
            : `El monto (${formatCurrency(parsedAmt, srcCurrEffective)}) excede tus ingresos/saldo disponible en ${fromAccObj.name} (${formatCurrency(availableAccBalance, fromAccObj.currency)}). Tu cuenta quedaría en ${formatCurrency(remaining, fromAccObj.currency)}.`,
        confirmText: 'Registrar igual',
        cancelText: 'Corregir',
        tone: 'warning',
      });
      if (!ok) return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const targetDate = date || getTodayIsoDate();
      const srcCurrency = txType === 'transfer' ? fromAccObj?.currency || currency : currency;

      // Future date/time for expense/income -> save as scheduled pending (do NOT deduct yet)
      if (!editingTx && txType !== 'transfer' && isFutureDateTime(targetDate, time)) {
        const titleText =
          note.trim() ||
          selectedCat?.name ||
          (txType === 'income' ? 'Ingreso programado' : 'Egreso programado');
        await db.scheduledTransactions.put({
          id: generateId('sch'),
          type: txType,
          title: titleText,
          amount: parsedAmt,
          currency: srcCurrency,
          accountId,
          categoryId: categoryId || undefined,
          scheduledDate: targetDate,
          scheduledTime: time,
          repeatMonthly: false,
          status: 'pending',
          createdAt: nowIso,
        });
        showToast(
          `Programado para el ${formatShortChipDate(targetDate)} · ${formatTime12h(time)}`,
          'success',
          3400
        );
        closeQuickEntry();
        return;
      }

      const parsedToAmt = parseNum(toAmountStr);
      const computedToAmt =
        txType === 'transfer'
          ? parsedToAmt > 0
            ? parsedToAmt
            : toAccObj
            ? Number(
                convertAmount(
                  parsedAmt,
                  srcCurrency,
                  toAccObj.currency,
                  rates,
                  settings.ratePreference
                ).toFixed(2)
              )
            : parsedAmt
          : undefined;

      const txCreatedAt = buildIsoTimestamp(targetDate, time);

      const tx: Transaction = {
        id: editingTx ? editingTx.id : generateId('tx'),
        type: txType,
        amount: parsedAmt,
        currency: srcCurrency,
        accountId,
        toAccountId: txType === 'transfer' ? toAccountId : undefined,
        toAmount: computedToAmt,
        toCurrency: txType === 'transfer' ? toAccObj?.currency : undefined,
        categoryId: txType !== 'transfer' && categoryId ? categoryId : undefined,
        note:
          note.trim() ||
          (txType === 'transfer'
            ? `Transferencia a ${toAccObj?.name || 'cuenta'}`
            : selectedCat?.name || 'Movimiento'),
        date: targetDate,
        source: editingTx?.source || 'manual',
        receiptDataUrl: receiptDataUrl || undefined,
        sharedWith: sharedWith.trim() || undefined,
        sharedSplitCount: sharedWith.trim() ? sharedSplitCount : undefined,
        createdAt: txCreatedAt,
      };

      await db.transactions.put(tx);

      // If shared expense and user chose to track receivable share
      if (
        !editingTx &&
        txType === 'expense' &&
        sharedWith.trim() &&
        createReceivableOnShare &&
        sharedSplitCount > 1
      ) {
        const shareAmt = Number(((parsedAmt * (sharedSplitCount - 1)) / sharedSplitCount).toFixed(2));
        if (shareAmt > 0) {
          await db.debts.put({
            id: generateId('debt'),
            kind: 'receivable',
            person: sharedWith.trim(),
            amount: shareAmt,
            currency: srcCurrency,
            note: `Parte compartida (${tx.note})`,
            dateLent: date || getTodayIsoDate(),
            paid: false,
            createdAt: nowIso,
          });
        }
      }

      showToast(editingTx ? 'Movimiento actualizado' : 'Movimiento registrado', 'success');
      closeQuickEntry();
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteEditing = async () => {
    if (!editingTx) return;
    const ok = await confirmDialog({
      title: '¿Eliminar movimiento?',
      message: 'Este movimiento se eliminará y el saldo de tu cuenta se recalculará.',
      confirmText: 'Eliminar',
      cancelText: 'Cancelar',
      tone: 'danger',
    });
    if (!ok) return;
    await db.transactions.delete(editingTx.id);
    showToast('Movimiento eliminado', 'info');
    closeQuickEntry();
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const tName = templateNameInput.trim() || note.trim() || selectedCat?.name;
    if (!tName || txType === 'transfer') return;
    const record: TransactionTemplate = {
      id: generateId('tpl'),
      name: tName,
      type: txType,
      amount: parseNum(amountStr),
      currency,
      accountId,
      categoryId: categoryId || undefined,
      note: note.trim(),
      createdAt: new Date().toISOString(),
    };
    await db.templates.put(record);
    setTemplateNameInput('');
    setTemplateSheetOpen(false);
  };

  const handleApplyTemplate = (tpl: TransactionTemplate) => {
    setTxType(tpl.type);
    if (tpl.amount > 0) setAmountStr(String(tpl.amount).replace('.', ','));
    setCurrency(tpl.currency);
    if (tpl.accountId && accounts.some((a) => a.id === tpl.accountId)) {
      setAccountId(tpl.accountId);
    }
    setCategoryId(tpl.categoryId || '');
    setNote(tpl.note || tpl.name);
    setTemplateSheetOpen(false);
  };

  const handleReceiptChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setReceiptDataUrl(compressed);
    } catch {
      // Ignore invalid image silently
    } finally {
      e.target.value = '';
    }
  };

  const handleShareNative = async () => {
    const parsedAmt = parseNum(amountStr);
    const perPerson = sharedSplitCount > 1 ? parsedAmt / sharedSplitCount : parsedAmt;
    const text = `Egreso compartido: ${note.trim() || selectedCat?.name || 'Gasto'} · Total ${formatCurrency(parsedAmt, currency)} (${sharedSplitCount} personas = ${formatCurrency(perPerson, currency)} c/u)${sharedWith.trim() ? ` con ${sharedWith.trim()}` : ''}`;

    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title: 'Egreso compartido', text }).catch(() => undefined);
    } else if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => undefined);
      setShareStatusMsg('Resumen copiado al portapapeles.');
    }
  };

  const handleAddQuickCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickCatName.trim() || txType === 'transfer') return;
    const newId = generateId('cat');
    await db.categories.put({
      id: newId,
      name: quickCatName.trim(),
      emoji: txType === 'income' ? 'Sparkles' : 'Tag',
      type: txType,
      color: txType === 'income' ? '#10B981' : '#F97316',
      createdAt: new Date().toISOString(),
    });
    setCategoryId(newId);
    setQuickCatName('');
    setQuickCatOpen(false);
    setCatPickerOpen(false);
  };

  // Voice handlers
  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Dictado directo no disponible aquí; escribe el movimiento abajo.');
      return;
    }

    setVoiceError('');
    const rec = new SpeechRec();
    rec.lang = 'es-VE';
    rec.continuous = false;
    rec.interimResults = true;

    rec.onresult = (event) => {
      let transcript = '';
      for (let i = 0; i < event.results.length; i += 1) {
        transcript += event.results[i][0].transcript;
      }
      setVoiceText(transcript.trim());
    };

    rec.onerror = (ev) => {
      setIsListening(false);
      if (ev.error === 'not-allowed') {
        setVoiceError('Permiso de micrófono denegado. Puedes escribir tu gasto abajo.');
      } else if (ev.error !== 'no-speech') {
        setVoiceError('No se pudo captar el audio. Intenta de nuevo o escríbelo.');
      }
    };

    rec.onend = () => setIsListening(false);

    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  };

  const handleInterpret = async (customText?: string) => {
    const textToParse = (customText ?? voiceText).trim();
    if (!textToParse) {
      setVoiceError('Escribe o dicta primero un movimiento.');
      return;
    }
    setVoiceError('');
    setParsing(true);
    setParseNotice('');

    try {
      const data = await parseTransactionsClient({
        text: textToParse,
        accounts,
        categories,
        apiKey: settings.geminiApiKey,
      });

      const enriched = data.transactions.map((d) => {
        if (d.type === 'transfer' && d.toAccountId && !d.toAmount) {
          const target = accounts.find((a) => a.id === d.toAccountId);
          if (target) {
            return {
              ...d,
              toCurrency: target.currency,
              toAmount: Number(
                convertAmount(
                  d.amount,
                  d.currency,
                  target.currency,
                  rates,
                  settings.ratePreference
                ).toFixed(2)
              ),
            };
          }
        }
        return d;
      });

      setDrafts(enriched);
      setParseMode(data.mode);
      if (data.fallbackReason) {
        setParseNotice(data.fallbackReason);
      } else if (enriched.length === 0) {
        setVoiceError(
          'No detecté un monto claro. Ejemplo: "Gasté 350 bs en café por Banesco".'
        );
      }
    } finally {
      setParsing(false);
    }
  };

  const updateDraft = (idx: number, patch: Partial<ParsedTransactionDraft>) => {
    setDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)));
  };

  const handleSaveDrafts = async () => {
    if (drafts.length === 0) return;
    const spendByAcc = new Map<string, number>();
    let exceededAccName = '';
    for (const d of drafts) {
      if (d.type !== 'expense' && d.type !== 'transfer') continue;
      const acc = accounts.find((a) => a.id === d.accountId);
      if (!acc) continue;
      const delta = convertAmount(d.amount, d.currency, acc.currency, rates, settings.ratePreference);
      const totalOut = (spendByAcc.get(acc.id) ?? 0) + delta;
      spendByAcc.set(acc.id, totalOut);
      if (totalOut > (balances[acc.id] ?? 0) + 0.0001) {
        exceededAccName = acc.name;
      }
    }
    if (exceededAccName) {
      const ok = await confirmDialog({
        title: 'Esto excede tu dinero disponible',
        message: `Uno o más gastos dictados superan tus ingresos/saldo disponible en ${exceededAccName}. ¿Deseas registrarlos igual?`,
        confirmText: 'Registrar igual',
        cancelText: 'Corregir',
        tone: 'warning',
      });
      if (!ok) return;
    }
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const today = getTodayIsoDate();
      const records: Transaction[] = drafts.map((d) => ({
        id: generateId('tx'),
        type: d.type,
        amount: d.amount,
        currency: d.currency,
        accountId: d.accountId,
        toAccountId: d.type === 'transfer' ? d.toAccountId : undefined,
        toAmount: d.type === 'transfer' ? d.toAmount ?? d.amount : undefined,
        toCurrency: d.type === 'transfer' ? d.toCurrency : undefined,
        categoryId: d.type !== 'transfer' ? d.categoryId : undefined,
        note: d.note,
        date: today,
        source: parseMode === 'gemini' ? 'voice-ai' : 'voice-local',
        createdAt: nowIso,
      }));
      await db.transactions.bulkPut(records);
      closeQuickEntry();
    } finally {
      setSaving(false);
    }
  };

  const displayAmountFormatted = (raw: string, curr: Currency) => {
    const prefix =
      curr === 'VES' ? 'Bs ' : curr === 'EUR' ? '€ ' : curr === 'USDT' ? 'USDT ' : '$ ';
    const formatted = raw === '0' ? '0,00' : raw;
    return { prefix, formatted };
  };

  const srcDisp = displayAmountFormatted(
    amountStr,
    txType === 'transfer' ? fromAccObj?.currency || currency : currency
  );
  const dstDisp = displayAmountFormatted(toAmountStr, toAccObj?.currency || currency);

  return (
    <div className="fixed inset-0 z-50 bg-[#F5F5F7] dark:bg-[#0E0E10] text-slate-900 dark:text-white flex flex-col max-w-md mx-auto sm:max-w-lg sm:my-4 sm:rounded-3xl sm:border sm:border-white/10 overflow-hidden shadow-2xl">
      {/* Hidden File Input for Comprobante */}
      <input
        ref={receiptInputRef}
        type="file"
        accept="image/*"
        onChange={handleReceiptChange}
        className="hidden"
      />

      {/* Top Bar */}
      <header className="px-4 pt-[max(env(safe-area-inset-top),12px)] pb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={closeQuickEntry}
          className="w-10 h-10 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-800 dark:text-white"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <h1 className="text-base font-bold">
          {activeTab === 'voice'
            ? 'Registro por voz'
            : editingTx
            ? 'Editar movimiento'
            : txType === 'transfer'
            ? 'Nueva transferencia'
            : 'Nuevo movimiento'}
        </h1>

        {activeTab === 'voice' ? (
          <button
            type="button"
            onClick={() => setVoiceHelpOpen(true)}
            className="w-9 h-9 rounded-full bg-white dark:bg-[#18181B] border border-slate-200/90 dark:border-white/15 shadow-sm flex items-center justify-center text-slate-900 dark:text-white active:scale-95 transition"
            aria-label="Ayuda"
          >
            <span className="text-[16px] font-black leading-none select-none">?</span>
          </button>
        ) : txType !== 'transfer' ? (
          <div className="relative">
            <button
              type="button"
              onClick={() => setTypeDropdownOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-semibold"
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-white ${
                  txType === 'income' ? 'bg-[var(--acc-primary)]' : 'bg-[#DC2626]'
                }`}
              >
                {txType === 'income' ? (
                  <ArrowUp className="w-3 h-3" />
                ) : (
                  <ArrowDown className="w-3 h-3" />
                )}
              </span>
              <span>{txType === 'income' ? 'Ingreso' : 'Egreso'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {typeDropdownOpen && (
              <div className="absolute right-0 top-11 z-30 w-40 rounded-2xl bg-white dark:bg-[#1C1F1C] border border-slate-200 dark:border-white/10 shadow-xl p-1.5 space-y-1">
                {(
                  [
                    { id: 'expense', label: 'Egreso', color: 'bg-[#DC2626]' },
                    { id: 'income', label: 'Ingreso', color: 'bg-[var(--acc-primary)]' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTxType(opt.id);
                      setTypeDropdownOpen(false);
                    }}
                    className="w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className={`w-5 h-5 rounded-full ${opt.color} text-white flex items-center justify-center`}
                      >
                        {opt.id === 'income' ? (
                          <ArrowUp className="w-3 h-3" />
                        ) : (
                          <ArrowDown className="w-3 h-3" />
                        )}
                      </span>
                      {opt.label}
                    </span>
                    {txType === opt.id && (
                      <Check className="w-4 h-4 text-[var(--acc-text)]" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="w-10" />
        )}
      </header>

      {/* BODY */}
      {activeTab === 'voice' && !editingTx ? (
        <div className="flex-1 flex flex-col justify-between px-5 pb-8 pt-4 overflow-y-auto">
          <div className="space-y-4">
            <textarea
              rows={3}
              value={voiceText}
              onChange={(e) => setVoiceText(e.target.value)}
              placeholder='Ej: "Gasté 450 bs en café por Banesco" o "Recibí 80$ por Zelle"'
              className="w-full px-4 py-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#141416] text-sm focus:outline-none focus:ring-2 focus:ring-[var(--acc-border)] resize-none"
            />

            <div className="flex flex-wrap gap-1.5">
              {VOICE_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => {
                    setVoiceText(ex);
                    handleInterpret(ex);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300"
                >
                  {ex}
                </button>
              ))}
            </div>

            {voiceError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-400">
                {voiceError}
              </div>
            )}

            {voiceText.trim() && (
              <button
                type="button"
                onClick={() => handleInterpret()}
                disabled={parsing}
                className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] font-bold text-sm flex items-center justify-center gap-2"
              >
                {parsing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Interpretando...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    Interpretar movimiento
                  </>
                )}
              </button>
            )}

            {drafts.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">Vista previa ({drafts.length})</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-text)] text-[11px]">
                    {parseMode === 'gemini' ? 'Gemini IA' : 'Motor Local'}
                  </span>
                </div>
                {parseNotice && <p className="text-[11px] text-amber-400">{parseNotice}</p>}
                {drafts.map((draft, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 space-y-2.5"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <StyledSelect
                        compact
                        title="Tipo"
                        value={draft.type}
                        onChange={(v) =>
                          updateDraft(idx, { type: v as TransactionType })
                        }
                        triggerClassName="w-full px-2 py-2 rounded-xl"
                        options={[
                          { value: 'expense', label: 'Egreso' },
                          { value: 'income', label: 'Ingreso' },
                          { value: 'transfer', label: 'Transfer.' },
                        ]}
                      />
                      <input
                        type="number"
                        step="any"
                        value={draft.amount}
                        onChange={(e) =>
                          updateDraft(idx, {
                            amount: Number.parseFloat(e.target.value) || 0,
                          })
                        }
                        className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-[#1D1D20] text-xs font-bold tabular-nums"
                      />
                      <StyledSelect
                        compact
                        title="Moneda"
                        value={draft.currency}
                        onChange={(v) =>
                          updateDraft(idx, { currency: v as Currency })
                        }
                        triggerClassName="w-full px-2 py-2 rounded-xl"
                        options={[
                          { value: 'VES', label: 'VES' },
                          { value: 'USD', label: 'USD' },
                          { value: 'USDT', label: 'USDT' },
                          { value: 'EUR', label: 'EUR' },
                        ]}
                      />
                    </div>
                    <input
                      type="text"
                      value={draft.note}
                      onChange={(e) => updateDraft(idx, { note: e.target.value })}
                      className="w-full px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] text-xs"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={handleSaveDrafts}
                  disabled={saving}
                  className="w-full py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] font-bold text-sm"
                >
                  {saving ? 'Guardando...' : 'Confirmar y guardar'}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center text-center pt-6">
            <div className="px-4 py-2.5 rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-zinc-300 mb-4 max-w-[240px]">
              {isListening
                ? 'Escuchando... habla ahora'
                : voiceSupported
                ? 'Toca el micrófono y dicta uno o varios movimientos'
                : 'Escribe arriba tu movimiento y presiona Interpretar'}
            </div>
            <button
              type="button"
              onClick={toggleListening}
              className={`w-20 h-20 rounded-full flex items-center justify-center transition ${
                isListening
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)]'
              }`}
            >
              {isListening ? <MicOff className="w-8 h-8" /> : <Mic className="w-8 h-8" />}
            </button>
          </div>
        </div>
      ) : txType === 'transfer' ? (
        /* Nueva transferencia view */
        <div className="flex-1 flex flex-col justify-between px-4 pb-4">
          <div className="space-y-4 pt-2">
            {/* ENVIASTE */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                ENVIASTE
              </span>
              <div>
                <button
                  type="button"
                  onClick={() => setAccountPickerFor('from')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-semibold"
                >
                  <Wallet className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                  <span>{fromAccObj ? fromAccObj.name : 'Seleccionar cuenta'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveAmountTarget('from')}
                className={`w-full text-left px-4 py-3 rounded-2xl border transition ${
                  activeAmountTarget === 'from'
                    ? 'bg-white dark:bg-[#1A1A1D] border-[var(--acc-border)]'
                    : 'bg-slate-200/70 dark:bg-[#141416] border-transparent'
                }`}
              >
                <span className="text-3xl font-extrabold tabular-nums">
                  <span className="text-slate-400">{srcDisp.prefix}</span>
                  {srcDisp.formatted}
                </span>
              </button>
            </div>

            <div className="relative flex items-center py-1">
              <div className="w-full h-px bg-slate-200 dark:bg-white/10" />
              <button
                type="button"
                onClick={() => {
                  const tmp = accountId;
                  setAccountId(toAccountId);
                  setToAccountId(tmp);
                }}
                className="absolute left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] flex items-center justify-center shadow"
              >
                <ArrowDownUp className="w-4 h-4" />
              </button>
            </div>

            {/* RECIBISTE */}
            <div className="space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                RECIBISTE
              </span>
              <div>
                <button
                  type="button"
                  onClick={() => setAccountPickerFor('to')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-semibold"
                >
                  <Wallet className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                  <span>{toAccObj ? toAccObj.name : 'Seleccionar cuenta'}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveAmountTarget('to')}
                className={`w-full text-left px-4 py-3 rounded-2xl border transition ${
                  activeAmountTarget === 'to'
                    ? 'bg-white dark:bg-[#1A1A1D] border-[var(--acc-border)]'
                    : 'bg-slate-200/70 dark:bg-[#141416] border-transparent'
                }`}
              >
                <span className="text-3xl font-extrabold tabular-nums">
                  <span className="text-slate-400">{dstDisp.prefix}</span>
                  {dstDisp.formatted}
                </span>
              </button>
            </div>

            {exceedsBalance && fromAccObj && (
              <div className="w-full rounded-2xl bg-[#FFF4E0] dark:bg-amber-500/15 border border-amber-400/50 dark:border-amber-500/30 px-3.5 py-2 flex items-center gap-2 text-left">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 leading-snug">
                  Esto excede tu saldo disponible en {fromAccObj.name} (
                  {formatCurrency(Math.max(0, availableAccBalance), fromAccObj.currency)}).
                </span>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {formatShortChipDate(date)} · {formatTime12h(time)}
                </span>
              </button>
              {editingTx && (
                <button
                  type="button"
                  onClick={handleDeleteEditing}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-full bg-rose-500/15 text-rose-400 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              )}
            </div>
          </div>

          <NumericKeypad
            onKey={pressKeypad}
            onSubmit={handleSaveManual}
            saving={saving}
            disabled={parseNum(amountStr) <= 0}
          />
        </div>
      ) : (
        /* Manual Nuevo movimiento */
        <div className="flex-1 flex flex-col justify-between px-4 pb-4">
          <div className="space-y-3.5 pt-1 flex flex-col items-center">
            {/* Currency Segmented Pill */}
            <div className="rounded-full bg-slate-200/80 dark:bg-[#141416] p-1 inline-flex items-center gap-1">
              {(
                [
                  { id: 'VES', label: 'Bs Bolívares' },
                  { id: 'USD', label: '$ Dólares' },
                  { id: 'USDT', label: 'USDT' },
                  { id: 'EUR', label: 'EUR' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCurrency(c.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition ${
                    currency === c.id
                      ? 'bg-white dark:bg-[#27272A] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-zinc-400'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Huge Centered Amount */}
            <div className="py-1 text-center">
              <div className="text-[44px] leading-none font-extrabold tracking-tight tabular-nums">
                <span className="text-slate-400 dark:text-zinc-500">{srcDisp.prefix}</span>
                <span>{srcDisp.formatted}</span>
              </div>
              {parseNum(amountStr) > 0 && (
                <div className="mt-1 text-xs text-slate-400 tabular-nums">
                  ≈{' '}
                  {currency === 'VES'
                    ? formatCurrency(
                        convertAmount(
                          parseNum(amountStr),
                          'VES',
                          'USD',
                          rates,
                          settings.ratePreference
                        ),
                        'USD'
                      )
                    : formatCurrency(
                        convertAmount(
                          parseNum(amountStr),
                          currency,
                          'VES',
                          rates,
                          settings.ratePreference
                        ),
                        'VES'
                      )}
                </div>
              )}
            </div>

            {/* Account Pill Selector */}
            <button
              type="button"
              onClick={() => setAccountPickerFor('from')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-semibold"
            >
              {fromAccObj ? (
                <BankAvatar
                  name={fromAccObj.name}
                  institution={fromAccObj.institution}
                  icon={fromAccObj.icon}
                  color={fromAccObj.color}
                  group={fromAccObj.group}
                  currency={fromAccObj.currency}
                  size="xs"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-[var(--acc-soft-bg)] flex items-center justify-center text-[var(--acc-text)]">
                  <Wallet className="w-3.5 h-3.5" />
                </span>
              )}
              <span>{fromAccObj ? fromAccObj.name : 'Selecciona una cuenta'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {/* Descripción Input Pill */}
            <div className="w-full rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 px-4 py-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200 shrink-0">
                Descripción
              </span>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={txType === 'income' ? 'Tu ingreso' : 'Tu egreso'}
                className="flex-1 bg-transparent text-right text-sm text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            {/* Receipt / Shared badge preview if attached */}
            {(receiptDataUrl || sharedWith.trim()) && (
              <div className="w-full flex items-center gap-2 flex-wrap">
                {receiptDataUrl && (
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-[11px]">
                    <img
                      src={receiptDataUrl}
                      alt="Comprobante"
                      className="w-6 h-6 rounded object-cover"
                    />
                    <span className="font-medium">Comprobante</span>
                    <button
                      type="button"
                      onClick={() => setReceiptDataUrl('')}
                      className="text-slate-400 hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {sharedWith.trim() && (
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] text-[11px] font-semibold">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      Compartido ({sharedSplitCount}) con {sharedWith}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Exceeds available funds warning */}
            {exceedsBalance && fromAccObj && (
              <div className="w-full rounded-2xl bg-[#FFF4E0] dark:bg-amber-500/15 border border-amber-400/50 dark:border-amber-500/30 px-3.5 py-2 flex items-center gap-2 text-left">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                <span className="text-[11px] font-semibold text-amber-900 dark:text-amber-200 leading-snug">
                  Esto excede tus ingresos/saldo disponible en {fromAccObj.name} (
                  {formatCurrency(Math.max(0, availableAccBalance), fromAccObj.currency)}).
                </span>
              </div>
            )}

            {/* Scheduled Future Notice */}
            {isFutureScheduled && (
              <div className="w-full rounded-2xl bg-[var(--acc-soft-bg)] border border-[var(--acc-border)] px-3.5 py-2 flex items-center gap-2 text-left">
                <Clock className="w-3.5 h-3.5 text-[var(--acc-text)] shrink-0" />
                <span className="text-[11px] font-semibold text-[var(--acc-soft-text)] leading-snug">
                  Programado: se descontará el {formatShortChipDate(date)} a las{' '}
                  {formatTime12h(time)} (aún no afecta egresos).
                </span>
              </div>
            )}

            {/* Horizontal Quick Chips: Hoy · Hora | Categoría | Plantilla | Compartir | Comprobante */}
            <div className="w-full flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-medium ${
                  isFutureScheduled
                    ? 'bg-[var(--acc-soft-bg)] border-[var(--acc-border)] text-[var(--acc-soft-text)] font-semibold'
                    : 'bg-white dark:bg-[#141416] border-slate-200 dark:border-white/10'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {formatShortChipDate(date)} · {formatTime12h(time)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setCatPickerOpen(true)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                {selectedCat ? (
                  <>
                    <CategoryIcon icon={selectedCat.emoji} className="w-3.5 h-3.5" />
                    <span>{selectedCat.name}</span>
                  </>
                ) : (
                  <>
                    <Tag className="w-3.5 h-3.5" />
                    <span>Categoría</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setTemplateSheetOpen(true)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Plantilla</span>
              </button>

              <button
                type="button"
                onClick={() => setShareSheetOpen(true)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Compartir</span>
              </button>

              <button
                type="button"
                onClick={() => receiptInputRef.current?.click()}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 text-xs font-medium"
              >
                <Camera className="w-3.5 h-3.5 text-[var(--acc-text)]" />
                <span>{receiptDataUrl ? 'Cambiar foto' : 'Comprobante'}</span>
              </button>

              {editingTx && (
                <button
                  type="button"
                  onClick={handleDeleteEditing}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-full bg-rose-500/15 text-rose-400 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Eliminar
                </button>
              )}
            </div>
          </div>

          <NumericKeypad
            onKey={pressKeypad}
            onSubmit={handleSaveManual}
            saving={saving}
            disabled={parseNum(amountStr) <= 0}
          />
        </div>
      )}

      {/* Custom In-App Calendar + Time Sheet */}
      <DatePickerSheet
        open={datePickerOpen}
        value={date}
        title="Fecha y hora"
        showTime={true}
        timeValue={time}
        onSelect={(iso) => setDate(iso)}
        onSelectDateTime={(iso, hhmm) => {
          setDate(iso);
          setTime(hhmm);
        }}
        onClose={() => setDatePickerOpen(false)}
      />

      {/* Account Picker Bottom Sheet */}
      {accountPickerFor && (
        <div
          onClick={() => setAccountPickerFor(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full sm:max-w-md rounded-t-[28px] sm:rounded-[28px] bg-white border border-slate-200/80 shadow-2xl px-5 pt-3 max-h-[75vh] flex flex-col space-y-3"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">
                Seleccionar cuenta
              </h3>
              <button
                type="button"
                onClick={() => setAccountPickerFor(null)}
                className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 active:scale-95 transition"
                aria-label="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-slate-100">
            {accounts.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => {
                  if (accountPickerFor === 'from') {
                    setAccountId(acc.id);
                    if (txType !== 'transfer') setCurrency(acc.currency);
                  } else {
                    setToAccountId(acc.id);
                  }
                  setAccountPickerFor(null);
                }}
                className="w-full px-2 py-3 flex items-center gap-3 text-left hover:bg-slate-50 rounded-xl transition"
              >
                <BankAvatar
                  name={acc.name}
                  institution={acc.institution}
                  icon={acc.icon}
                  color={acc.color}
                  group={acc.group}
                  currency={acc.currency}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-900 truncate">{acc.name}</div>
                  <div className="text-xs text-slate-400 tabular-nums">
                    {formatCurrency(balances[acc.id] ?? 0, acc.currency)}
                  </div>
                </div>
              </button>
            ))}
            </div>
          </div>
        </div>
      )}

      {/* Hierarchical Category Bottom Sheet Picker matching 03b_movimiento_categoria.png */}
      {catPickerOpen && (
        <div
          onClick={() => setCatPickerOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full max-w-md bg-white rounded-t-[28px] px-5 pt-3 space-y-4 max-h-[78vh] flex flex-col border-t border-slate-200/80 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto" />
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setCatPickerOpen(false)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
              <h3 className="text-base font-bold">Categoría</h3>
              <button
                type="button"
                onClick={() => setQuickCatOpen((v) => !v)}
                className="w-9 h-9 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] flex items-center justify-center"
                title="Nueva categoría"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {quickCatOpen && (
              <form onSubmit={handleAddQuickCategory} className="flex gap-2">
                <input
                  type="text"
                  value={quickCatName}
                  onChange={(e) => setQuickCatName(e.target.value)}
                  placeholder="Nombre nueva categoría"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#1D1D20] text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  Crear
                </button>
              </form>
            )}

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catQuery}
                onChange={(e) => setCatQuery(e.target.value)}
                placeholder="Buscar categoría"
                className="w-full pl-10 pr-4 py-2.5 rounded-full bg-slate-100 dark:bg-[#1D1D20] text-sm focus:outline-none"
              />
            </div>

            <div className="overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
              {groupedCategories.map(({ parent, children }) => {
                const isExpanded =
                  Boolean(catQuery.trim()) ||
                  expandedParents[parent.id] ||
                  children.some((ch) => ch.id === categoryId);
                return (
                  <div key={parent.id} className="py-1">
                    <div className="flex items-center justify-between gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (children.length > 0) {
                            setExpandedParents((prev) => ({
                              ...prev,
                              [parent.id]: !isExpanded,
                            }));
                          } else {
                            setCategoryId(parent.id);
                            setCatPickerOpen(false);
                          }
                        }}
                        className="flex items-center gap-3 flex-1 text-left"
                      >
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                          style={{ backgroundColor: `${parent.color}22`, color: parent.color }}
                        >
                          <CategoryIcon icon={parent.emoji} className="w-4.5 h-4.5" />
                        </span>
                        <span className="text-sm font-semibold flex-1">{parent.name}</span>
                        {children.length > 0 && (
                          <span className="text-slate-400">
                            {isExpanded ? (
                              <ChevronDown className="w-4 h-4" />
                            ) : (
                              <ChevronRight className="w-4 h-4" />
                            )}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCategoryId(parent.id);
                          setCatPickerOpen(false);
                        }}
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          categoryId === parent.id
                            ? 'border-[var(--acc-border)] bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                        aria-label={`Seleccionar ${parent.name}`}
                      >
                        {categoryId === parent.id && <Check className="w-3 h-3" />}
                      </button>
                    </div>

                    {isExpanded && children.length > 0 && (
                      <div className="pl-11 space-y-1 pb-2">
                        {children.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => {
                              setCategoryId(sub.id);
                              setCatPickerOpen(false);
                            }}
                            className="w-full py-2 flex items-center justify-between gap-2 text-left"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                                style={{ backgroundColor: `${sub.color}1F`, color: sub.color }}
                              >
                                <CategoryIcon icon={sub.emoji} className="w-3.5 h-3.5" />
                              </span>
                              <span className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                                {sub.name}
                              </span>
                            </div>
                            <span
                              className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                                categoryId === sub.id
                                  ? 'border-[var(--acc-border)] bg-[var(--acc-primary)] text-[var(--acc-on-primary)]'
                                  : 'border-slate-300 dark:border-white/25'
                              }`}
                            >
                              {categoryId === sub.id && <Check className="w-2.5 h-2.5" />}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Plantillas Bottom Sheet */}
      {templateSheetOpen && (
        <div
          onClick={() => setTemplateSheetOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full max-w-md bg-white rounded-t-[28px] px-5 pt-3 space-y-4 max-h-[75vh] overflow-y-auto border-t border-slate-200/80 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Plantillas rápidas</h3>
              <button
                type="button"
                onClick={() => setTemplateSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-2 rounded-2xl bg-slate-50 dark:bg-[#1D1D20] p-3.5">
              <label className="block text-[11px] font-bold uppercase text-slate-400">
                Guardar movimiento actual como plantilla
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={templateNameInput}
                  onChange={(e) => setTemplateNameInput(e.target.value)}
                  placeholder="Ej. Café de la mañana"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 text-xs"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  Guardar
                </button>
              </div>
            </form>

            <div className="space-y-2">
              {templates.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  Aún no has guardado plantillas. Guarda movimientos frecuentes para llenarlos en 1 toque.
                </p>
              ) : (
                templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-2xl bg-slate-50 dark:bg-[#1D1D20] px-3.5 py-3 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplyTemplate(tpl)}
                      className="flex-1 text-left"
                    >
                      <div className="text-sm font-bold">{tpl.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {tpl.type === 'income' ? 'Ingreso' : 'Egreso'} ·{' '}
                        {tpl.amount > 0 ? formatCurrency(tpl.amount, tpl.currency) : tpl.currency}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDialog({
                          title: '¿Eliminar plantilla?',
                          message: `Se eliminará la plantilla "${tpl.name}".`,
                          confirmText: 'Eliminar',
                          cancelText: 'Cancelar',
                          tone: 'danger',
                        });
                        if (!ok) return;
                        await db.templates.delete(tpl.id);
                        showToast('Plantilla eliminada', 'info');
                      }}
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compartir Egreso Bottom Sheet */}
      {shareSheetOpen && (
        <div
          onClick={() => setShareSheetOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] fin-fade-in flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="fin-sheet-in w-full max-w-md bg-white rounded-t-[28px] px-5 pt-3 space-y-4 border-t border-slate-200/80 shadow-2xl"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-200 mx-auto" />
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Compartir egreso</h3>
              <button
                type="button"
                onClick={() => setShareSheetOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-[#242428] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">
                  ¿Con quién compartes este gasto?
                </label>
                <input
                  type="text"
                  value={sharedWith}
                  onChange={(e) => setSharedWith(e.target.value)}
                  placeholder="Ej. Carlos, María o Grupo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#1D1D20] border border-slate-200 dark:border-white/10 text-sm"
                />
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-slate-50 dark:bg-[#1D1D20] p-3.5">
                <div>
                  <div className="text-xs font-bold">Dividir entre personas</div>
                  <div className="text-[11px] text-slate-400">
                    Cada persona:{' '}
                    {formatCurrency(
                      parseNum(amountStr) / Math.max(1, sharedSplitCount),
                      currency
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSharedSplitCount((c) => Math.max(2, c - 1))}
                    className="w-8 h-8 rounded-full bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 font-bold"
                  >
                    -
                  </button>
                  <span className="w-6 text-center text-sm font-bold">{sharedSplitCount}</span>
                  <button
                    type="button"
                    onClick={() => setSharedSplitCount((c) => Math.min(20, c + 1))}
                    className="w-8 h-8 rounded-full bg-white dark:bg-[#131315] border border-slate-200 dark:border-white/10 font-bold"
                  >
                    +
                  </button>
                </div>
              </div>

              <div
                onClick={() => setCreateReceivableOnShare((v) => !v)}
                className="flex items-center justify-between gap-3 text-xs font-medium cursor-pointer rounded-xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200/70 dark:border-white/10 px-3 py-2.5"
              >
                <span>Anotar automáticamente la parte ajena en Por cobrar</span>
                <ToggleSwitch
                  size="sm"
                  checked={createReceivableOnShare}
                  onChange={setCreateReceivableOnShare}
                  ariaLabel="Anotar automáticamente la parte ajena en Por cobrar"
                />
              </div>

              {shareStatusMsg && (
                <p className="text-xs font-semibold text-[var(--acc-text)]">
                  {shareStatusMsg}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleShareNative}
                  className="py-3 rounded-full bg-slate-100 dark:bg-[#1D1D20] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Enviar resumen
                </button>
                <button
                  type="button"
                  onClick={() => setShareSheetOpen(false)}
                  className="py-3 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold"
                >
                  Aplicar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <HelpSheet
        open={voiceHelpOpen}
        onClose={() => setVoiceHelpOpen(false)}
        title="Ayuda de Registro por voz"
        items={[
          {
            heading: 'Dictado o escritura libre',
            text: 'Puedes dictar con el micrófono o escribir varios movimientos separados por ";" y la app detectará monto, moneda, cuenta y categoría.',
          },
          {
            heading: 'Offline o con Gemini',
            text: 'Funciona sin internet con el motor local o usando tu clave gratuita de Gemini desde Configuración.',
          },
        ]}
      />
    </div>
  );
}

function NumericKeypad({
  onKey,
  onSubmit,
  saving,
  disabled,
}: {
  onKey: (key: string) => void;
  onSubmit: () => void;
  saving: boolean;
  disabled: boolean;
}) {
  return (
    <div className="grid grid-cols-4 gap-2 pt-2">
      {['1', '2', '3'].map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onKey(k)}
          className="h-13 rounded-full bg-white dark:bg-[#141416] text-xl font-medium active:scale-95 transition"
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onKey('C')}
        className="h-13 rounded-full bg-white dark:bg-[#141416] text-lg font-bold text-amber-500 active:scale-95 transition"
      >
        C
      </button>

      {['4', '5', '6'].map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onKey(k)}
          className="h-13 rounded-full bg-white dark:bg-[#141416] text-xl font-medium active:scale-95 transition"
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        disabled={disabled || saving}
        onClick={onSubmit}
        className="h-13 rounded-full bg-[var(--acc-primary)] disabled:opacity-40 text-[var(--acc-on-primary)] flex items-center justify-center active:scale-95 transition"
        aria-label="Guardar movimiento"
      >
        {saving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Check className="w-6 h-6" />}
      </button>

      {['7', '8', '9'].map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onKey(k)}
          className="h-13 rounded-full bg-white dark:bg-[#141416] text-xl font-medium active:scale-95 transition"
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onKey(',')}
        className="h-13 rounded-full bg-white dark:bg-[#141416] text-xl font-bold active:scale-95 transition"
      >
        ,
      </button>

      {['00', '0'].map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onKey(k)}
          className="h-13 rounded-full bg-white dark:bg-[#141416] text-xl font-medium active:scale-95 transition"
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onKey('BACK')}
        className="col-span-2 h-13 rounded-full bg-slate-200/80 dark:bg-[#1D1D20] flex items-center justify-center active:scale-95 transition"
        aria-label="Borrar"
      >
        <Delete className="w-5 h-5" />
      </button>
    </div>
  );
}
