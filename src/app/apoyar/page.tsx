'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  ChevronLeft,
  Coins,
  Copy,
  ExternalLink,
  Heart,
  Share2,
  ShieldCheck,
  Target,
  Wallet,
} from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { showToast } from '@/components/DialogHost';
import { SUPPORT_CONFIG, type SupportMethod } from '@/lib/support-config';

function MethodIcon({ id, kind }: { id: string; kind: 'copy' | 'link' }) {
  if (kind === 'link') return <ExternalLink className="w-4 h-4" />;
  if (id === 'binance-pay' || id === 'paypal') return <Wallet className="w-4 h-4" />;
  return <Coins className="w-4 h-4" />;
}

export default function ApoyarPage() {
  const router = useRouter();
  const { updateInfo } = useApp();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [liveGoal, setLiveGoal] = useState(SUPPORT_CONFIG.goal);
  const [liveMethods, setLiveMethods] = useState<SupportMethod[]>(SUPPORT_CONFIG.methods);

  useEffect(() => {
    let active = true;
    import('@/lib/cloud-service')
      .then(async (m) => {
        const cached = m.getCachedRemoteConfig();
        if (active && cached) {
          setLiveGoal({
            title: cached.support_goal_title || SUPPORT_CONFIG.goal.title,
            currentUsd: Number(cached.support_current_usd) || 0,
            targetUsd: Math.max(1, Number(cached.support_target_usd) || 25),
          });
          if (Array.isArray(cached.support_methods) && cached.support_methods.length > 0) {
            setLiveMethods(cached.support_methods);
          }
        }
        const fresh = await m.fetchPublicRemoteConfig();
        if (active && fresh) {
          setLiveGoal({
            title: fresh.support_goal_title || SUPPORT_CONFIG.goal.title,
            currentUsd: Number(fresh.support_current_usd) || 0,
            targetUsd: Math.max(1, Number(fresh.support_target_usd) || 25),
          });
          if (Array.isArray(fresh.support_methods) && fresh.support_methods.length > 0) {
            setLiveMethods(fresh.support_methods);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const goal = liveGoal;
  const methods = liveMethods;
  const { shareText, shareUrl } = SUPPORT_CONFIG;
  const pct = Math.min(
    100,
    Math.max(0, Math.round((goal.currentUsd / Math.max(1, goal.targetUsd)) * 100))
  );

  const copyText = async (text: string): Promise<boolean> => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  };

  const handleMethodAction = async (m: SupportMethod) => {
    if (!m.value) return;
    const nativeExternal =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              FinanceExternal?: {
                openBinancePay?: () => boolean;
                openExternalUrl?: (url: string) => boolean;
              };
            }
          ).FinanceExternal
        : undefined;

    if (m.kind === 'link') {
      if (nativeExternal?.openExternalUrl) {
        try {
          if (nativeExternal.openExternalUrl(m.value)) return;
        } catch {
          // Fallback to window.open below
        }
      }
      window.open(m.value, '_blank', 'noopener,noreferrer');
      return;
    }

    const ok = await copyText(m.value);
    if (ok) {
      setCopiedId(m.id);
      window.setTimeout(() => setCopiedId((prev) => (prev === m.id ? null : prev)), 2400);
      if (m.id === 'binance-pay') {
        showToast('Binance ID copiado. Abriendo Binance...', 'success', 2600);
        window.setTimeout(() => {
          if (nativeExternal?.openBinancePay) {
            try {
              nativeExternal.openBinancePay();
              return;
            } catch {
              // Fallback to web below
            }
          }
          window.open(
            'https://www.binance.com/es/my/wallet/account/payment/send',
            '_blank',
            'noopener,noreferrer'
          );
        }, 450);
      } else {
        showToast('¡Datos copiados! Muchas gracias por apoyar Finanshin', 'success');
      }
    } else {
      showToast('No se pudieron copiar los datos. Intenta manualmente.', 'error');
    }
  };

  const handleShare = async () => {
    const downloadUrl =
      updateInfo?.apkUrl && updateInfo.apkUrl.startsWith('https://')
        ? updateInfo.apkUrl
        : shareUrl;
    const message = `${shareText}\n${downloadUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    const nativeExternal =
      typeof window !== 'undefined'
        ? (
            window as unknown as {
              FinanceExternal?: { openExternalUrl?: (url: string) => boolean };
            }
          ).FinanceExternal
        : undefined;
    if (nativeExternal?.openExternalUrl) {
      try {
        if (nativeExternal.openExternalUrl(waUrl)) return;
      } catch {
        // Fallback below
      }
    }
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="px-4 pt-3 pb-24 space-y-5">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => router.back()}
          className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-700"
          aria-label="Volver"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-extrabold text-slate-900">Apoya al creador</h1>
        <div className="w-10" />
      </header>

      {/* Hero Card */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-5 text-center space-y-3 shadow-sm">
        <div className="flex justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-wordmark.png"
            alt="Finanshin"
            className="h-7 w-auto rounded-[8px] shadow-sm object-contain dark:ring-1 dark:ring-white/10"
          />
        </div>
        <h2 className="text-base font-extrabold text-slate-900 flex items-center justify-center gap-1.5">
          <Heart className="w-4 h-4 text-emerald-600" />
          <span>Gracias por usar Finanshin</span>
        </h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          Finanshin es <strong>100% gratis</strong>, sin anuncios y sin suscripción Pro. Tu aporte
          voluntario ayuda a cubrir servidores, dominio y la publicación oficial en{' '}
          <strong>Google Play</strong> y <strong>App Store</strong>.
        </p>
      </section>

      {/* Goal Progress Card */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
            <Target className="w-4 h-4 text-[var(--acc-text)]" />
            <span>Meta actual</span>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            {goal.title}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <div className="text-lg font-extrabold text-slate-900 tabular-nums">
            ${goal.currentUsd}{' '}
            <span className="text-xs font-semibold text-slate-400">
              / ${goal.targetUsd} USD
            </span>
          </div>
          <span className="text-xs font-bold text-slate-600 tabular-nums">{pct}%</span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-[var(--acc-primary)] transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>

        <p className="text-[11px] text-slate-500 leading-snug">
          Al alcanzar los ${goal.targetUsd} USD publicaremos Finanshin oficialmente en Google Play
          Store.
        </p>
      </section>

      {/* Support Methods Card */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-900">
            Métodos de apoyo voluntario
          </h3>
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
            <ShieldCheck className="w-3.5 h-3.5" />
            Privados
          </span>
        </div>

        <div className="space-y-2.5">
          {methods.map((m) => {
            const configured = Boolean(m.value && m.value.trim().length > 0);
            const isCopied = copiedId === m.id;
            return (
              <div
                key={m.id}
                onClick={() => configured && handleMethodAction(m)}
                role={configured ? 'button' : undefined}
                tabIndex={configured ? 0 : undefined}
                className={`rounded-2xl bg-slate-50 dark:bg-[#1A1A1E] border border-slate-200/70 dark:border-white/10 p-3.5 transition ${
                  configured ? 'cursor-pointer active:scale-[0.99]' : 'opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[var(--acc-soft-bg)] text-[var(--acc-soft-text)] flex items-center justify-center shrink-0">
                      <MethodIcon id={m.id} kind={m.kind} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                          {m.title}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-zinc-300">
                          {m.badge}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug truncate">
                        {m.subtitle}
                      </p>
                      {configured && (
                        <div className="text-[11px] font-mono font-semibold text-slate-700 dark:text-zinc-300 truncate mt-1 select-none">
                          {m.id === 'paypal' ? 'Pago directo seguro vía PayPal' : m.value}
                        </div>
                      )}
                    </div>
                  </div>

                  {configured ? (
                    <span className="px-3.5 py-2 rounded-full bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-[11px] font-bold flex items-center gap-1.5 shrink-0">
                      {m.kind === 'link' ? (
                        <>
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Abrir</span>
                        </>
                      ) : isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>{m.id === 'binance-pay' ? 'Abriendo...' : 'Copiado'}</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>{m.id === 'binance-pay' ? 'Copiar y abrir' : 'Copiar'}</span>
                        </>
                      )}
                    </span>
                  ) : (
                    <span className="shrink-0 text-[10px] font-bold px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                      Próximamente
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Free Support: Share */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3 shadow-sm">
        <div className="space-y-0.5">
          <h3 className="text-sm font-extrabold text-slate-900">Apoyar sin dinero</h3>
          <p className="text-xs text-slate-500 leading-snug">
            Compartir la app con amigos o familiares también ayuda muchísimo a que Finanshin siga
            creciendo.
          </p>
        </div>
        <button
          type="button"
          onClick={handleShare}
          className="w-full py-3 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Share2 className="w-4 h-4" />
          <span>Compartir por WhatsApp</span>
        </button>
      </section>

      {/* Footer Note */}
      <p className="text-[11px] text-center text-slate-400 px-3 leading-relaxed">
        Todas las funciones de Finanshin son y seguirán siendo 100% gratuitas. Ningún aporte es
        obligatorio.
      </p>
    </div>
  );
}
