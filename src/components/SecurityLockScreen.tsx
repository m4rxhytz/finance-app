'use client';

import { useCallback, useEffect, useState } from 'react';
import { Delete, Eye, EyeOff, Fingerprint, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '@/components/AppProvider';
import { showToast } from '@/components/DialogHost';
import { signInCloud } from '@/lib/cloud-service';
import { tr } from '@/lib/i18n';

declare global {
  interface Window {
    FinanceBiometric?: {
      isAvailable?: () => boolean;
      authenticate?: (title: string, subtitle: string) => void;
    };
    __financeBiometricCallback?: (ok: boolean, message: string) => void;
  }
}

export function SecurityLockScreen() {
  const { ready, coreReady, settings, updateSettings, cloudUser } = useApp();
  const lang = settings.language;

  const hasPin = Boolean(settings.pinCode && settings.pinCode.length === 4);
  const canUseBio =
    Boolean(settings.biometricEnabled) &&
    typeof window !== 'undefined' &&
    Boolean(window.FinanceBiometric?.isAvailable?.());
  const lockEnabled = Boolean(settings.requireLockOnLaunch && (hasPin || canUseBio));

  const [unlocked, setUnlocked] = useState(false);
  const [pinEntry, setPinEntry] = useState('');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'unlock' | 'forgot' | 'new_pin'>('unlock');
  const [cloudPass, setCloudPass] = useState('');
  const [showCloudPass, setShowCloudPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [bioAttempted, setBioAttempted] = useState(false);

  const triggerBiometric = useCallback(
    (forReset = false) => {
      if (typeof window === 'undefined' || !window.FinanceBiometric?.authenticate) {
        setError(tr(lang, 'Lector de huellas no disponible en este dispositivo.', 'Fingerprint sensor not available on this device.'));
        return;
      }
      window.__financeBiometricCallback = (ok, msg) => {
        if (ok) {
          if (forReset) {
            setError('');
            setNewPin('');
            setMode('new_pin');
          } else {
            setError('');
            setUnlocked(true);
          }
        } else if (msg && !/cancel/i.test(msg)) {
          setError(msg);
        }
      };
      try {
        window.FinanceBiometric.authenticate(
          forReset
            ? tr(lang, 'Restablecer PIN de Finanshin', 'Reset Finanshin PIN')
            : tr(lang, 'Desbloquear Finanshin', 'Unlock Finanshin'),
          forReset
            ? tr(lang, 'Confirma tu huella para crear un nuevo PIN', 'Confirm fingerprint to set a new PIN')
            : tr(lang, 'Confirma tu huella para continuar', 'Confirm fingerprint to continue')
        );
      } catch {
        setError(tr(lang, 'No se pudo iniciar el lector de huellas.', 'Could not start fingerprint sensor.'));
      }
    },
    [lang]
  );

  // Trigger biometric automatically once after coreReady when enabled
  useEffect(() => {
    if (!coreReady || !lockEnabled || unlocked || bioAttempted) return;
    if (canUseBio) {
      setBioAttempted(true);
      const t = window.setTimeout(() => triggerBiometric(false), 450);
      return () => window.clearTimeout(t);
    }
  }, [coreReady, lockEnabled, unlocked, bioAttempted, canUseBio, triggerBiometric]);

  useEffect(() => {
    if (!coreReady) return;
    if (!lockEnabled) {
      setUnlocked(true);
    }
  }, [coreReady, lockEnabled]);

  if (!ready || !coreReady || !lockEnabled || unlocked) return null;

  const handleDigit = (d: string) => {
    if (error) setError('');
    if (mode === 'new_pin') {
      if (newPin.length >= 4) return;
      const next = newPin + d;
      setNewPin(next);
      if (next.length === 4) {
        updateSettings({ pinCode: next }).then(() => {
          showToast(tr(lang, 'Nuevo PIN guardado', 'New PIN saved'), 'success');
          setUnlocked(true);
        });
      }
      return;
    }
    if (pinEntry.length >= 4) return;
    const next = pinEntry + d;
    setPinEntry(next);
    if (next.length === 4) {
      if (next === settings.pinCode) {
        setPinEntry('');
        setError('');
        setUnlocked(true);
      } else {
        setError(tr(lang, 'PIN incorrecto. Intenta de nuevo.', 'Incorrect PIN. Please try again.'));
        window.setTimeout(() => setPinEntry(''), 220);
      }
    }
  };

  const handleBackspace = () => {
    if (mode === 'new_pin') setNewPin((p) => p.slice(0, -1));
    else setPinEntry((p) => p.slice(0, -1));
  };

  const handleCloudRecover = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudUser?.email) {
      setError(
        tr(
          lang,
          'No hay una Cuenta y Nube vinculada en este dispositivo.',
          'No Cloud Account linked on this device.'
        )
      );
      return;
    }
    if (!cloudPass.trim()) return;
    setBusy(true);
    setError('');
    try {
      await signInCloud(cloudUser.email, cloudPass);
      setCloudPass('');
      setNewPin('');
      setMode('new_pin');
      showToast(tr(lang, 'Identidad verificada. Elige tu nuevo PIN.', 'Identity verified. Set your new PIN.'), 'success');
    } catch {
      setError(tr(lang, 'Contraseña incorrecta.', 'Incorrect password.'));
    } finally {
      setBusy(false);
    }
  };

  const activeDots = mode === 'new_pin' ? newPin.length : pinEntry.length;

  return (
    <div className="fixed inset-0 z-[105] bg-[#F5F5F7] dark:bg-[#0E0E10] text-slate-900 dark:text-white flex flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-xs flex flex-col items-center space-y-6">
        <div className="w-16 h-16 rounded-[22px] bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/10 shadow-sm flex items-center justify-center">
          {mode === 'forgot' ? (
            <KeyRound className="w-7 h-7 text-[var(--acc-text)]" />
          ) : mode === 'new_pin' ? (
            <ShieldCheck className="w-7 h-7 text-emerald-500" />
          ) : (
            <Lock className="w-7 h-7 text-[var(--acc-text)]" />
          )}
        </div>

        <div className="text-center space-y-1">
          <h1 className="text-xl font-extrabold tracking-tight">
            {mode === 'forgot'
              ? tr(lang, 'Recuperar acceso', 'Recover access')
              : mode === 'new_pin'
              ? tr(lang, 'Crea tu nuevo PIN', 'Create new PIN')
              : tr(lang, 'Finanshin bloqueado', 'Finanshin locked')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {mode === 'forgot'
              ? tr(
                  lang,
                  'Confirma tu identidad con huella o contraseña de Cuenta y Nube',
                  'Verify with fingerprint or your Cloud Account password'
                )
              : mode === 'new_pin'
              ? tr(lang, 'Ingresa 4 dígitos para tu nuevo PIN', 'Enter 4 digits for your new PIN')
              : hasPin
              ? tr(lang, 'Ingresa tu PIN de 4 dígitos', 'Enter your 4-digit PIN')
              : tr(lang, 'Usa tu huella para entrar', 'Use your fingerprint to unlock')}
          </p>
        </div>

        {error && (
          <div className="w-full rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {mode === 'forgot' ? (
          <div className="w-full space-y-3">
            {canUseBio && (
              <button
                type="button"
                onClick={() => triggerBiometric(true)}
                className="w-full py-3 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-xs font-bold flex items-center justify-center gap-2"
              >
                <Fingerprint className="w-4 h-4" />
                <span>{tr(lang, 'Recuperar con huella dactilar', 'Recover with fingerprint')}</span>
              </button>
            )}

            {cloudUser?.email ? (
              <form onSubmit={handleCloudRecover} className="space-y-2.5 pt-1">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 text-center">
                  {cloudUser.email}
                </div>
                <div className="relative">
                  <input
                    type={showCloudPass ? 'text' : 'password'}
                    value={cloudPass}
                    onChange={(e) => setCloudPass(e.target.value)}
                    placeholder={tr(lang, 'Contraseña de Cuenta y Nube', 'Cloud Account password')}
                    className="w-full px-3.5 py-3 pr-10 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200 dark:border-white/10 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCloudPass((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    aria-label="Ver contraseña"
                  >
                    {showCloudPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-3 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-zinc-900 text-xs font-bold disabled:opacity-50"
                >
                  {busy
                    ? tr(lang, 'Verificando...', 'Verifying...')
                    : tr(lang, 'Verificar y cambiar PIN', 'Verify & reset PIN')}
                </button>
              </form>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#141416] border border-slate-200 dark:border-white/10 p-3 text-center text-[11px] text-slate-500 dark:text-zinc-400">
                {tr(
                  lang,
                  'Vincula una Cuenta y Nube en ajustes para poder recuperar tu PIN con contraseña.',
                  'Link a Cloud Account in settings to enable password recovery.'
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setError('');
                setMode('unlock');
              }}
              className="w-full py-2 text-xs font-bold text-slate-500 dark:text-zinc-400"
            >
              {tr(lang, 'Volver al PIN', 'Back to PIN')}
            </button>
          </div>
        ) : (
          <>
            {(hasPin || mode === 'new_pin') && (
              <>
                <div className="flex items-center gap-4 py-1">
                  {[0, 1, 2, 3].map((idx) => (
                    <span
                      key={idx}
                      className={`w-3.5 h-3.5 rounded-full transition-transform ${
                        idx < activeDots
                          ? 'bg-[var(--acc-primary)] scale-110'
                          : 'bg-slate-300 dark:bg-white/20'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => handleDigit(d)}
                      className="h-14 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/10 text-xl font-extrabold active:scale-95 transition"
                    >
                      {d}
                    </button>
                  ))}
                  {canUseBio && mode === 'unlock' ? (
                    <button
                      type="button"
                      onClick={() => triggerBiometric(false)}
                      className="h-14 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-[var(--acc-text)] active:scale-95 transition"
                      aria-label={tr(lang, 'Usar huella', 'Use fingerprint')}
                    >
                      <Fingerprint className="w-6 h-6" />
                    </button>
                  ) : (
                    <div />
                  )}
                  <button
                    type="button"
                    onClick={() => handleDigit('0')}
                    className="h-14 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/10 text-xl font-extrabold active:scale-95 transition"
                  >
                    0
                  </button>
                  <button
                    type="button"
                    onClick={handleBackspace}
                    className="h-14 rounded-2xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-600 dark:text-zinc-300 active:scale-95 transition"
                    aria-label="Borrar"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                </div>
              </>
            )}

            {!hasPin && mode === 'unlock' && canUseBio && (
              <button
                type="button"
                onClick={() => triggerBiometric(false)}
                className="w-full py-3.5 rounded-2xl bg-[var(--acc-primary)] text-[var(--acc-on-primary)] text-sm font-bold flex items-center justify-center gap-2"
              >
                <Fingerprint className="w-5 h-5" />
                <span>{tr(lang, 'Desbloquear con huella', 'Unlock with fingerprint')}</span>
              </button>
            )}

            {mode === 'unlock' && hasPin && (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('forgot');
                }}
                className="text-xs font-bold text-slate-500 dark:text-zinc-400 underline underline-offset-4"
              >
                {tr(lang, '¿Olvidaste tu PIN?', 'Forgot your PIN?')}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
