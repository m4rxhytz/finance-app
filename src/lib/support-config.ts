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
    'Descarga Finanshin, la app de finanzas personales multimoneda para Venezuela (Bs, USD, EUR, USDT y cripto), 100% gratis y sin anuncios:',
  methods: [
    {
      id: 'binance-pay',
      title: 'Binance ID (Pay)',
      subtitle: 'Sin comisiones · Copia el ID y abre Binance',
      kind: 'copy',
      badge: 'Binance',
      value: '1256152752',
    },
    {
      id: 'paypal',
      title: 'PayPal',
      subtitle: 'Aporte directo vía PayPal',
      kind: 'link',
      badge: 'PayPal',
      value: 'https://www.paypal.com/ncp/payment/UNEX9V2V7DLS8',
    },
    {
      id: 'kofi',
      title: 'Ko-fi',
      subtitle: 'Aporte con tarjeta o PayPal · Página de Finanshin',
      kind: 'link',
      badge: 'Web',
      value: 'https://ko-fi.com/marxhytz',
    },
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
  ] as SupportMethod[],
};
