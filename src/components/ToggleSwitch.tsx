'use client';

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  ariaLabel,
  id,
  size = 'md',
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  size?: 'sm' | 'md';
}) {
  const isSm = size === 'sm';
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-colors duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--acc-border)] disabled:opacity-50 disabled:cursor-not-allowed ${
        isSm ? 'w-10 h-6' : 'w-12 h-7'
      } ${checked ? 'bg-[var(--acc-primary)]' : 'bg-slate-300 dark:bg-white/20'}`}
    >
      <span
        className={`pointer-events-none block rounded-full shadow-sm transition-transform duration-200 ${
          isSm ? 'w-4 h-4' : 'w-5 h-5'
        } ${
          checked
            ? `${isSm ? 'translate-x-4' : 'translate-x-5'} bg-[var(--acc-on-primary)]`
            : 'translate-x-0 bg-white dark:bg-zinc-200'
        }`}
      />
    </button>
  );
}
