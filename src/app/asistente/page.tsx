'use client';

import { useRouter } from 'next/navigation';
import { Sparkles, X } from 'lucide-react';
import { useApp } from '@/components/AppProvider';

export default function AsistentePage() {
  const router = useRouter();
  const { remoteConfig, isCloudAdmin } = useApp();
  const betaEnabled = Boolean(
    remoteConfig?.assistant_enabled &&
      (!remoteConfig.assistant_admin_only || isCloudAdmin)
  );

  return (
    <div className="min-h-screen bg-[#F5F5F7] flex flex-col">
      <header className="px-4 pt-3 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[var(--acc-primary)]" />
          <h1 className="text-lg font-extrabold text-slate-900">Asistente</h1>
        </div>
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700 shadow-sm active:scale-95 transition"
          aria-label="Cerrar"
        >
          <X className="w-5 h-5" />
        </button>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6 pb-20 text-center space-y-4">
        <div className="w-20 h-20 rounded-[26px] bg-[var(--acc-soft-bg)] border border-[var(--acc-border)] flex items-center justify-center shadow-sm">
          <Sparkles className="w-9 h-9 text-[var(--acc-text)]" />
        </div>

        <span className="inline-flex items-center px-3 py-1 rounded-full bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] text-xs font-bold border border-[var(--acc-border)]">
          {betaEnabled ? 'Beta habilitada' : 'Próximamente'}
        </span>

        <div className="space-y-2 max-w-xs">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {betaEnabled ? 'Asistente en pruebas' : 'Próximamente'}
          </h2>
          <p className="text-sm leading-relaxed text-slate-500">
            {betaEnabled
              ? 'El acceso beta está activo para tu cuenta. Las funciones inteligentes se irán habilitando gradualmente aquí.'
              : 'Estamos preparando el asistente financiero para una próxima actualización.'}
          </p>
        </div>
      </main>
    </div>
  );
}
