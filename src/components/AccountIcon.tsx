'use client';

import {
  Banknote,
  Building2,
  Coins,
  CreditCard,
  Globe,
  Landmark,
  Smartphone,
  Wallet,
} from 'lucide-react';

export function AccountIcon({
  icon,
  className = 'w-5 h-5',
}: {
  icon?: string;
  className?: string;
}) {
  switch (icon) {
    case 'Landmark':
      return <Landmark className={className} />;
    case 'Smartphone':
      return <Smartphone className={className} />;
    case 'Globe':
      return <Globe className={className} />;
    case 'CreditCard':
      return <CreditCard className={className} />;
    case 'Building2':
      return <Building2 className={className} />;
    case 'Coins':
      return <Coins className={className} />;
    case 'Banknote':
      return <Banknote className={className} />;
    default:
      return <Wallet className={className} />;
  }
}
