'use client';

import { Banknote } from 'lucide-react';
import { AccountIcon } from '@/components/AccountIcon';
import type { AccountGroup, Currency } from '@/types/finance';

function norm(s?: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const OFFICIAL_LOGOS = new Set<string>([
  '100banco', 'activo', 'airtm', 'bancamiga', 'bancaribe', 'bancrecer', 'banesco', 'banescopa',
  'banescousa', 'bangente', 'banplus', 'bdt', 'bdv', 'bfc', 'binance', 'bnc', 'bofa', 'bvc',
  'bybit', 'caroni', 'chase', 'delsur', 'eldorado', 'exterior', 'facebank', 'kontigo', 'mercantil',
  'mercantilpa', 'meru', 'mibanco', 'mony', 'n58', 'okx', 'payoneer', 'paypal', 'plaza',
  'provincial', 'revolut', 'sofitasa', 'tesoro', 'trustwallet', 'uphold', 'wally', 'wellsfargo',
  'wise', 'zelle', 'zinli',
]);

export function resolveBankLogoId(name?: string, institution?: string): string | null {
  const hay = `${norm(name)} ${norm(institution)}`;
  if (!hay.trim()) return null;

  if (hay.includes('banesco') && hay.includes('panama')) return 'banescopa';
  if (hay.includes('banesco') && (hay.includes('usa') || hay.includes('eeuu'))) return 'banescousa';
  if (hay.includes('mercantil') && hay.includes('panama')) return 'mercantilpa';
  if (hay.includes('banesco')) return 'banesco';
  if (hay.includes('banco de venezuela') || /\bbdv\b/.test(hay)) return 'bdv';
  if (hay.includes('mony')) return 'mony';
  if (hay.includes('mercantil')) return 'mercantil';
  if (hay.includes('provincial') || hay.includes('bbva')) return 'provincial';
  if (hay.includes('bnc') || hay.includes('nacional de credito')) return 'bnc';
  if (hay.includes('bancamiga')) return 'bancamiga';
  if (hay.includes('exterior')) return 'exterior';
  if (hay.includes('venezolano de credito') || /\bbvc\b/.test(hay)) return 'bvc';
  if (hay.includes('bancaribe')) return 'bancaribe';
  if (hay.includes('plaza')) return 'plaza';
  if (hay.includes('bfc') || hay.includes('fondo comun')) return 'bfc';
  if (hay.includes('tesoro')) return 'tesoro';
  if (hay.includes('caroni')) return 'caroni';
  if (hay.includes('sofitasa')) return 'sofitasa';
  if (hay.includes('activo')) return 'activo';
  if (hay.includes('100%')) return '100banco';
  if (hay.includes('banplus')) return 'banplus';
  if (hay.includes('bancrecer')) return 'bancrecer';
  if (hay.includes('bangente')) return 'bangente';
  if (hay.includes('mi banco') || hay.includes('mibanco') || /\br4\b/.test(hay)) return 'mibanco';
  if (hay.includes('delsur') || hay.includes('del sur')) return 'delsur';
  if (hay.includes('bdt') || hay.includes('bicentenario')) return 'bdt';
  if (hay.includes('n58')) return 'n58';

  if (hay.includes('zelle')) return 'zelle';
  if (hay.includes('binance')) return 'binance';
  if (hay.includes('zinli')) return 'zinli';
  if (hay.includes('wally')) return 'wally';
  if (hay.includes('paypal')) return 'paypal';
  if (hay.includes('facebank')) return 'facebank';
  if (hay.includes('el dorado') || hay.includes('eldorado')) return 'eldorado';
  if (hay.includes('bybit')) return 'bybit';
  if (hay.includes('kontigo')) return 'kontigo';
  if (hay.includes('airtm')) return 'airtm';
  if (hay.includes('wise')) return 'wise';
  if (hay.includes('payoneer')) return 'payoneer';
  if (hay.includes('bank of america') || hay.includes('bofa')) return 'bofa';
  if (hay.includes('wells fargo')) return 'wellsfargo';
  if (hay.includes('chase')) return 'chase';
  if (hay.includes('uphold')) return 'uphold';
  if (hay.includes('meru')) return 'meru';
  if (hay.includes('revolut')) return 'revolut';
  if (hay.includes('okx')) return 'okx';
  if (hay.includes('trust wallet') || hay.includes('trustwallet')) return 'trustwallet';
  return null;
}

export function BankAvatar({
  name,
  institution,
  logoId,
  icon,
  color = '#007A33',
  group,
  currency,
  size = 'md',
}: {
  name?: string;
  institution?: string;
  logoId?: string;
  icon?: string;
  color?: string;
  group?: AccountGroup;
  currency?: Currency;
  size?: 'xs' | 'sm' | 'md';
}) {
  const boxCls =
    size === 'xs'
      ? 'w-6 h-6 rounded-lg'
      : size === 'sm'
      ? 'w-9 h-9 rounded-xl'
      : 'w-11 h-11 rounded-2xl';
  const svgCls =
    size === 'xs' ? 'w-4 h-4' : size === 'sm' ? 'w-6 h-6' : 'w-7 h-7';

  // Efectivo (USD / Bs / EUR) tinted badge matching 14_cuentas.png
  if (group === 'cash' || norm(institution) === 'efectivo') {
    const isVes = currency === 'VES' || norm(name).includes('(bs');
    const isEur = currency === 'EUR' || norm(name).includes('eur');
    const bg = isVes
      ? 'bg-[#FFF0E5] dark:bg-[#2F2117] text-[#B45309] dark:text-[#FBBF24]'
      : isEur
      ? 'bg-[#F1ECFF] dark:bg-[#251E3A] text-[#6D28D9] dark:text-[#C4B5FD]'
      : 'bg-[#E7F8ED] dark:bg-[#152B1E] text-[#15803D] dark:text-[#4ADE80]';
    const iconCls = size === 'xs' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';
    return (
      <div className={`${boxCls} ${bg} flex items-center justify-center shrink-0`}>
        <Banknote className={iconCls} />
      </div>
    );
  }

  const resolved = resolveBankLogoId(name, institution);
  // Cuentas antiguas de Banesco Panamá/USA o Mercantil Panamá guardaron el logo genérico
  const key =
    resolved && ['banescopa', 'banescousa', 'mercantilpa'].includes(resolved)
      ? resolved
      : logoId || resolved;

  // Logos oficiales (íconos de las apps oficiales, empaquetados localmente en /public/banks)
  if (key && OFFICIAL_LOGOS.has(key)) {
    const isWide = key === 'zelle';
    return (
      <div
        className={`${boxCls} overflow-hidden flex items-center justify-center shrink-0 border border-black/5 dark:border-white/10 ${
          isWide ? 'bg-[#6D1ED4]' : 'bg-white dark:bg-white'
        }`}
      >
        <img
          src={`/banks/${key}.png`}
          alt={name || institution || key}
          loading="lazy"
          draggable={false}
          className={isWide ? 'w-full h-auto object-contain' : 'w-full h-full object-cover'}
        />
      </div>
    );
  }

  // Clean custom SVG brand emblems
  if (key === 'banesco') {
    return (
      <div className={`${boxCls} bg-[#ECF3EF] dark:bg-[#19241D] flex items-center justify-center shrink-0 border border-black/5 dark:border-white/5`}>
        <svg viewBox="0 0 36 36" className={svgCls} aria-hidden="true">
          <ellipse cx="14" cy="11.5" rx="6" ry="4.5" transform="rotate(-12 14 11.5)" fill="#007A33" />
          <ellipse cx="22.5" cy="17.5" rx="5.5" ry="4.2" transform="rotate(14 22.5 17.5)" fill="#004B87" />
          <ellipse cx="14.5" cy="24" rx="5.8" ry="4.4" transform="rotate(-10 14.5 24)" fill="#D71920" />
        </svg>
      </div>
    );
  }

  if (key === 'bdv') {
    return (
      <div className={`${boxCls} bg-[#CC0033] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <text x="20" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="900" fontFamily="system-ui, sans-serif">BDV</text>
          <rect x="8" y="27" width="24" height="3.2" rx="1.6" fill="#FFCC00" />
        </svg>
      </div>
    );
  }

  if (key === 'mercantil') {
    return (
      <div className={`${boxCls} bg-[#004B87] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M6 27V13h5.5l6.5 9 6.5-9H30v14h-4.5v-7.5l-5.5 7.5h-4l-5.5-7.5V27H6z" fill="#FFFFFF" />
          <path d="M12 10.5c5.5-3.2 10.5-3.2 16 0" stroke="#F7941D" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (key === 'provincial') {
    return (
      <div className={`${boxCls} bg-[#004481] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 44 40" className={svgCls} aria-hidden="true">
          <text x="22" y="24" textAnchor="middle" fill="#FFFFFF" fontSize="11.5" fontWeight="900" letterSpacing="0.5" fontFamily="system-ui, sans-serif">BBVA</text>
        </svg>
      </div>
    );
  }

  if (key === 'bnc') {
    return (
      <div className={`${boxCls} bg-[#0B2D6C] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <text x="20" y="22.5" textAnchor="middle" fill="#FFFFFF" fontSize="13.5" fontWeight="900" fontFamily="system-ui, sans-serif">BNC</text>
          <path d="M7 28c6-4 20-4 26 0" stroke="#F97316" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (key === 'bancamiga') {
    return (
      <div className={`${boxCls} bg-gradient-to-br from-[#0077C8] to-[#00A896] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M8 22c3-7 7-7 10 0s7 7 14-6" stroke="#FFFFFF" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <circle cx="31" cy="14" r="2.8" fill="#B2F2BB" />
        </svg>
      </div>
    );
  }

  if (key === 'bancaribe') {
    return (
      <div className={`${boxCls} bg-[#008B8B] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M8 18c4-4 8-4 12 0s8 4 12 0" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M8 25c4-4 8-4 12 0s8 4 12 0" stroke="#A7F3D0" strokeWidth="2.8" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (key === 'banplus') {
    return (
      <div className={`${boxCls} bg-[#002F6C] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <text x="15.5" y="25" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="900" fontFamily="system-ui, sans-serif">B</text>
          <path d="M26 14v12M20 20h12" stroke="#84CC16" strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (key === '100banco') {
    return (
      <div className={`${boxCls} bg-[#00A859] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 44 40" className={svgCls} aria-hidden="true">
          <text x="22" y="25" textAnchor="middle" fill="#FFFFFF" fontSize="12.5" fontWeight="900" fontFamily="system-ui, sans-serif">100%</text>
        </svg>
      </div>
    );
  }

  if (key === 'zelle') {
    return (
      <div className={`${boxCls} bg-[#6D1ED4] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M20 6v4M20 30v4M11 11h18L11 29h18" stroke="#FFFFFF" strokeWidth="3.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (key === 'binance') {
    return (
      <div className={`${boxCls} bg-[#181A20] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M20 6l5 5-5 5-5-5 5-5zm-11 9l4 4-4 4-4-4 4-4zm22 0l4 4-4 4-4-4 4-4zM20 24l5 5-5 5-5-5 5-5zm0-8l4 4-4 4-4-4 4-4z" fill="#F0B90B" />
        </svg>
      </div>
    );
  }

  if (key === 'paypal') {
    return (
      <div className={`${boxCls} bg-[#003087] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M13 30l2.8-18h7.5c4 0 6.2 1.9 5.5 5.6-.7 3.8-3.4 5.7-7.4 5.7h-3.6l-1 6.7H13z" fill="#FFFFFF" />
          <path d="M17.5 31l2.1-13.5h5.8c3 0 4.7 1.4 4.1 4.3-.5 2.9-2.6 4.4-5.7 4.4h-2.5L20.5 31h-3z" fill="#009CDE" opacity="0.9" />
        </svg>
      </div>
    );
  }

  if (key === 'zinli') {
    return (
      <div className={`${boxCls} bg-gradient-to-br from-[#5E2CA5] to-[#00C49A] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M11 12h18L11 28h18" stroke="#FFFFFF" strokeWidth="4.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (key === 'wally') {
    return (
      <div className={`${boxCls} bg-gradient-to-br from-[#EC4899] to-[#8B5CF6] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M7 13l5.5 14L20 15l7.5 12L33 13" stroke="#FFFFFF" strokeWidth="3.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (key === 'eldorado') {
    return (
      <div className={`${boxCls} bg-[#00C896] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <circle cx="20" cy="20" r="10.5" fill="none" stroke="#FFFFFF" strokeWidth="3.5" />
          <path d="M20 13l5 7-5 7-5-7 5-7z" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }

  if (key === 'wise') {
    return (
      <div className={`${boxCls} bg-[#9FE870] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <path d="M14 10h16l-8 20h-4l5-12h-7l4-4-6-4z" fill="#163300" />
        </svg>
      </div>
    );
  }

  if (key === 'chase') {
    return (
      <div className={`${boxCls} bg-[#117ACA] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <polygon points="15,8 25,8 32,15 32,25 25,32 15,32 8,25 8,15" fill="none" stroke="#FFFFFF" strokeWidth="4" />
          <rect x="15.5" y="15.5" width="9" height="9" fill="#117ACA" />
        </svg>
      </div>
    );
  }

  if (key === 'okx') {
    return (
      <div className={`${boxCls} bg-[#111111] flex items-center justify-center shrink-0 shadow-sm`}>
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <rect x="8" y="8" width="8" height="8" rx="1.5" fill="#FFFFFF" />
          <rect x="24" y="8" width="8" height="8" rx="1.5" fill="#FFFFFF" />
          <rect x="16" y="16" width="8" height="8" rx="1.5" fill="#FFFFFF" />
          <rect x="8" y="24" width="8" height="8" rx="1.5" fill="#FFFFFF" />
          <rect x="24" y="24" width="8" height="8" rx="1.5" fill="#FFFFFF" />
        </svg>
      </div>
    );
  }

  // Distinct monogram badges for all remaining banks & platforms
  const MONOGRAMS: Record<string, { label: string; bg: string; fg?: string; accent?: string }> = {
    exterior: { label: 'EXT', bg: '#003876', accent: '#60A5FA' },
    bvc: { label: 'BVC', bg: '#003B71', accent: '#FACC15' },
    plaza: { label: 'PLZ', bg: '#006837', accent: '#86EFAC' },
    bfc: { label: 'BFC', bg: '#003DA5', accent: '#EF4444' },
    tesoro: { label: 'TES', bg: '#C8102E', accent: '#FDE047' },
    caroni: { label: 'CAR', bg: '#00563F', accent: '#FBBF24' },
    sofitasa: { label: 'SOF', bg: '#003087', accent: '#F97316' },
    activo: { label: 'ACT', bg: '#0093D0', accent: '#FFFFFF' },
    bancrecer: { label: 'BCR', bg: '#00704A', accent: '#A3E635' },
    bangente: { label: 'BGT', bg: '#FF6600', accent: '#FFFFFF' },
    mibanco: { label: 'MB', bg: '#6A1B9A', accent: '#F472B6' },
    delsur: { label: 'DS', bg: '#005EB8', accent: '#38BDF8' },
    bdt: { label: 'BDT', bg: '#B71C1C', accent: '#FACC15' },
    n58: { label: 'N58', bg: '#00A67E', accent: '#FFFFFF' },
    facebank: { label: 'FB', bg: '#1D4ED8', accent: '#93C5FD' },
    mony: { label: 'MY', bg: '#00A0DF', accent: '#FFFFFF' },
    bybit: { label: 'BB', bg: '#17181E', accent: '#F7A600' },
    kontigo: { label: 'KT', bg: '#0EA5E9', accent: '#FFFFFF' },
    airtm: { label: 'ATM', bg: '#0070F3', accent: '#FFFFFF' },
    payoneer: { label: 'PY', bg: '#FF4800', accent: '#FFFFFF' },
    bofa: { label: 'BofA', bg: '#E31837', accent: '#FFFFFF' },
    wellsfargo: { label: 'WF', bg: '#D71E28', accent: '#FACC15' },
    uphold: { label: 'UP', bg: '#49CC68', accent: '#FFFFFF' },
    meru: { label: 'MR', bg: '#111827', accent: '#A3E635' },
    revolut: { label: 'REV', bg: '#0075EB', accent: '#FFFFFF' },
    trustwallet: { label: 'TW', bg: '#3375BB', accent: '#FFFFFF' },
  };

  if (key && MONOGRAMS[key]) {
    const m = MONOGRAMS[key];
    return (
      <div
        className={`${boxCls} flex items-center justify-center shrink-0 shadow-sm`}
        style={{ backgroundColor: m.bg }}
      >
        <svg viewBox="0 0 40 40" className={svgCls} aria-hidden="true">
          <text
            x="20"
            y={m.accent ? '22.5' : '24.5'}
            textAnchor="middle"
            fill={m.fg || '#FFFFFF'}
            fontSize={m.label.length >= 4 ? '10.5' : m.label.length === 3 ? '12.5' : '15'}
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            {m.label}
          </text>
          {m.accent && (
            <rect x="9" y="27" width="22" height="3" rx="1.5" fill={m.accent} />
          )}
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${boxCls} flex items-center justify-center text-white shrink-0`}
      style={{ backgroundColor: color }}
    >
      <AccountIcon icon={icon} className={size === 'xs' ? 'w-3.5 h-3.5' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
    </div>
  );
}
