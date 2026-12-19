'use client';

import { useId } from 'react';
import type { BalanceRatePill } from '@/types/finance';

export function CurrencyFlagBadge({
  currency,
  size = 'sm',
}: {
  currency: BalanceRatePill;
  size?: 'xs' | 'sm' | 'md';
}) {
  const uid = useId().replace(/:/g, '');
  const dims =
    size === 'xs'
      ? 'w-5 h-5'
      : size === 'md'
      ? 'w-8 h-8'
      : 'w-6 h-6';

  if (currency === 'USD') {
    const clipId = `usFlagClip-${uid}`;
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${dims} rounded-full shrink-0`}
        aria-hidden="true"
      >
        <clipPath id={clipId}>
          <circle cx="16" cy="16" r="16" />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          <rect width="32" height="32" fill="#FFFFFF" />
          <rect y="0" width="32" height="4.5" fill="#D52B1E" />
          <rect y="9" width="32" height="4.5" fill="#D52B1E" />
          <rect y="18" width="32" height="4.5" fill="#D52B1E" />
          <rect y="27" width="32" height="5" fill="#D52B1E" />
          <rect width="16" height="17" fill="#1D3A8A" />
          <circle cx="5" cy="5" r="1.15" fill="#FFF" />
          <circle cx="11" cy="5" r="1.15" fill="#FFF" />
          <circle cx="8" cy="8.5" r="1.15" fill="#FFF" />
          <circle cx="5" cy="12" r="1.15" fill="#FFF" />
          <circle cx="11" cy="12" r="1.15" fill="#FFF" />
        </g>
      </svg>
    );
  }

  if (currency === 'EUR') {
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${dims} rounded-full shrink-0`}
        aria-hidden="true"
      >
        <circle cx="16" cy="16" r="16" fill="#003399" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
          const rad = (deg * Math.PI) / 180;
          return (
            <circle
              key={deg}
              cx={16 + Math.cos(rad) * 9}
              cy={16 + Math.sin(rad) * 9}
              r="1.35"
              fill="#FFCC00"
            />
          );
        })}
      </svg>
    );
  }

  if (currency === 'VES') {
    const clipId = `veFlagClip-${uid}`;
    return (
      <svg
        viewBox="0 0 32 32"
        className={`${dims} rounded-full shrink-0`}
        aria-hidden="true"
      >
        <clipPath id={clipId}>
          <circle cx="16" cy="16" r="16" />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          <rect y="0" width="32" height="10.7" fill="#FFCC00" />
          <rect y="10.7" width="32" height="10.6" fill="#00247D" />
          <rect y="21.3" width="32" height="10.7" fill="#CF142B" />
          {[-56, -40, -24, -8, 8, 24, 40, 56].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={16 + Math.sin(rad) * 8.2}
                cy={19.2 - Math.cos(rad) * 4.4}
                r="1.05"
                fill="#FFFFFF"
              />
            );
          })}
        </g>
      </svg>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`/crypto/${currency.toLowerCase()}.png`}
      alt={currency}
      className={`${dims} rounded-full object-cover shrink-0 select-none bg-slate-100`}
      draggable={false}
    />
  );
}
