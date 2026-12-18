'use client';

import Link from 'next/link';
import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CreditCard,
  Database,
  Download,
  HandCoins,
  Repeat,
  Settings,
  ShoppingCart,
  Tag,
  Target,
  User,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { exportTransactionsCsv } from '@/lib/db';

export default function MenuPage() {
  const { settings, transactions, accounts, categories } = useApp();

  const handleExportCsv = () => {
    const csv = exportTransactionsCsv(transactions, accounts, categories);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `finanzas-movimientos-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const fullName = [settings.userName || 'Finanzas', settings.userLastName || '']
    .filter(Boolean)
    .join(' ');

  const financeTools = [
    { href: '/cuentas', label: 'Cuentas', icon: Wallet },
    { href: '/movimientos', label: 'Movimientos', icon: ArrowLeftRight },
    { href: '/categorias', label: 'Categorías', icon: Tag },
    { href: '/metas', label: 'Metas y Ahorro', icon: Target },
    { href: '/deudas', label: 'Pagar/Cobrar', icon: HandCoins },
    { href: '/tarjetas', label: 'Tarjetas de crédito', icon: CreditCard },
    { href: '/analiticas', label: 'Analíticas', icon: BarChart3 },
  ];

  const utilities = [
    { href: '/tasas', label: 'Calculadora', icon: Calculator },
    { href: '/recurrentes', label: 'Recurrentes', icon: Repeat },
    { href: '/listas', label: 'Lista de compras', icon: ShoppingCart },
  ];

  return (
    <div className="px-4 pt-4 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Menú
        </h1>
        <Link
          href="/ajustes"
          className="p-2 rounded-full text-slate-600 dark:text-zinc-200 hover:bg-white/10"
          title="Configuración"
        >
          <Settings className="w-6 h-6" />
        </Link>
      </div>

      {/* Centered Gradient Initials Avatar */}
      <div className="flex flex-col items-center text-center pt-1">
        <Link
          href="/perfil-financiero"
          className="w-20 h-20 rounded-full p-[2px] bg-gradient-to-br from-zinc-400 via-zinc-500 to-zinc-800 dark:from-zinc-600 dark:via-zinc-400 dark:to-white block"
          title="Perfil"
        >
          <div className="w-full h-full rounded-full bg-gradient-to-b from-[#18181B] via-[#27272A] to-[#52525B] flex items-center justify-center text-white text-2xl font-extrabold overflow-hidden">
            {settings.userPhotoDataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={settings.userPhotoDataUrl}
                alt="Foto de perfil"
                className="w-full h-full rounded-full object-cover"
              />
            ) : (
              settings.userInitials || 'F'
            )}
          </div>
        </Link>
        <h2 className="mt-3 text-xl font-bold text-slate-900 dark:text-white">
          {fullName}
        </h2>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          {settings.userEmail || 'Respaldo local activo'}
        </p>
      </div>

      {/* 2-Column Top Cards: Respaldos & Mi perfil (Personal Data) */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/ajustes?section=respaldos"
          className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-2 hover:border-[var(--acc-border)] transition"
        >
          <Database className="w-5 h-5 text-[var(--acc-text)]" />
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Respaldos
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              JSON y CSV gratis
            </div>
          </div>
        </Link>

        <Link
          href="/ajustes?section=perfil"
          className="rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 p-4 space-y-2 hover:border-[var(--acc-border)] transition"
        >
          <User className="w-5 h-5 text-slate-700 dark:text-zinc-200" />
          <div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Mi perfil
            </div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              Tus datos personales
            </div>
          </div>
        </Link>
      </div>

      {/* Gestión financiera */}
      <section className="space-y-4">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Gestión financiera
        </h3>
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {financeTools.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="flex flex-col items-center gap-2 group"
              >
                <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
                  <Icon className="w-6 h-6 stroke-[1.7]" />
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 text-center leading-tight">
                  {tool.label}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Herramientas */}
      <section className="space-y-4 pb-12">
        <h3 className="text-lg font-bold text-slate-900 dark:text-white">
          Herramientas
        </h3>
        <div className="grid grid-cols-4 gap-x-2 gap-y-5">
          {utilities.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                className="flex flex-col items-center gap-2 group"
              >
                <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
                  <Icon className="w-6 h-6 stroke-[1.7]" />
                </div>
                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 text-center leading-tight">
                  {tool.label}
                </span>
              </Link>
            );
          })}

          <button
            type="button"
            onClick={handleExportCsv}
            className="flex flex-col items-center gap-2 group"
          >
            <div className="w-16 h-16 rounded-[20px] bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/5 flex items-center justify-center text-slate-700 dark:text-zinc-100 group-hover:border-[var(--acc-border)] transition">
              <Download className="w-6 h-6 stroke-[1.7]" />
            </div>
            <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-300 text-center leading-tight">
              Exportar
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}
