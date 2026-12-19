export interface SupportMethod {
  id: string;
  title: string;
  subtitle: string;
  kind: 'copy' | 'link';
  badge: string;
  value: string;
}

export const SUPPORT_CONFIG = {
  goal: {
    title: 'Publicación en Google Play',
    currentUsd: 0,
    targetUsd: 25,
  },
  shareUrl: 'https://github.com/m4rxhytz/finance-app/releases/latest',
  shareText:
    'Prueba Finance, la app de finanzas personales multimoneda para Venezuela (Bs, USD, EUR, USDT y cripto), 100% gratis y sin anuncios:',
  methods: [
    {
      id: 'usdt-bep20',
      title: 'USDT (Red BEP20)',
      subtitle: 'BNB Smart Chain · Sin datos personales',
      kind: 'copy',
      badge: 'Cripto',
      value: '',
    },
    {
      id: 'usdt-trc20',
      title: 'USDT (Red TRC20)',
      subtitle: 'Red TRON · Sin datos personales',
      kind: 'copy',
      badge: 'Cripto',
      value: '',
    },
    {
      id: 'binance-pay',
      title: 'Binance Pay ID',
      subtitle: 'Sin comisiones · Apodo del proyecto',
      kind: 'copy',
      badge: 'Binance',
      value: '',
    },
    {
      id: 'kofi',
      title: 'Ko-fi / Buy Me a Coffee',
      subtitle: 'Aporte con tarjeta o PayPal · Página de Finance',
      kind: 'link',
      badge: 'Web',
      value: '',
    },
  ] as SupportMethod[],
};
