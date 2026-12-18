'use client';

import { Capacitor, registerPlugin } from '@capacitor/core';
import { ACCOUNT_PRESETS, type AccountPreset } from '@/lib/presets';

interface InstalledAppEntry {
  packageName: string;
  label: string;
}

interface AppScannerNative {
  scanInstalledApps(): Promise<{ apps: InstalledAppEntry[]; totalScanned: number }>;
}

const AppScanner = registerPlugin<AppScannerNative>('AppScanner');

export interface DetectedBankApp {
  preset: AccountPreset;
  detectedPackage: string;
  detectedLabel: string;
}

interface MatchRule {
  logoId: string;
  packages: string[];
  keywords: RegExp[];
  exclude?: RegExp;
}

const MATCH_RULES: MatchRule[] = [
  // Multi-country variants FIRST so they disambiguate cleanly
  {
    logoId: 'banescopa',
    packages: ['com.banesco.panama', 'com.banesco.pa'],
    keywords: [/\bbanesco\b.*\b(pa|panama)\b/],
  },
  {
    logoId: 'banescousa',
    packages: ['com.banescousa', 'com.banesco.usa'],
    keywords: [/\bbanesco\s*usa\b/],
  },
  {
    logoId: 'mercantilpa',
    packages: ['com.mercantilbanco.panama', 'pa.com.mercantil'],
    keywords: [/\bmercantil\b.*\b(pa|panama)\b/],
  },
  // Venezuelan National Banks
  {
    logoId: 'banesco',
    packages: ['com.banesco.banescomovil', 'com.banesco.banescove', 'com.banesco.banescopagos', 'com.banesco.'],
    keywords: [/\bbanesco\b/],
    exclude: /\b(panama|pa|usa)\b/,
  },
  {
    logoId: 'bdv',
    packages: ['com.banvenez.bdvapp', 'com.bdv.'],
    keywords: [/\bbdvapp\b/, /\bbdv\b/, /\bbanco de venezuela\b/],
  },
  {
    logoId: 'mercantil',
    packages: ['com.mercantilbanco.mercantilmovil', 'com.mercantilbanco.'],
    keywords: [/\bmercantil\b/],
    exclude: /\b(panama|pa|seguros)\b/,
  },
  {
    logoId: 'provincial',
    packages: ['com.bbva.provincial', 'com.bbva.ve'],
    keywords: [/\bbva\s*provincial\b/, /\bprovinet\b/, /\bbanco provincial\b/],
  },
  {
    logoId: 'bnc',
    packages: ['com.bnc.bncapp', 'com.bnc.'],
    keywords: [/\bbnc\b/, /\bnacional de credito\b/],
  },
  {
    logoId: 'bancamiga',
    packages: ['com.bancamiga.bancamiga_suite', 'com.bancamiga.'],
    keywords: [/\bbancamiga\b/],
  },
  {
    logoId: 'exterior',
    packages: ['com.bancoexterior.exteriormovil', 'com.bancoexterior.'],
    keywords: [/\bexterior movil\b/, /\bbanco exterior\b/],
  },
  {
    logoId: 'bvc',
    packages: ['com.venezolanodecredito', 'com.bvc.vol'],
    keywords: [/\bvenezolano de credito\b/, /\bvol\.?movil\b/],
  },
  {
    logoId: 'bancaribe',
    packages: ['com.bancaribe.conexionalternapersonas', 'com.bancaribe.'],
    keywords: [/\bbancaribe\b/, /\bconexion digital\b/],
  },
  {
    logoId: 'plaza',
    packages: ['com.bancoplaza.plazaapp', 'com.bancoplaza.'],
    keywords: [/\bbanco plaza\b/, /\bplaza app\b/],
  },
  {
    logoId: 'bfc',
    packages: ['com.bfcmovil.app', 'com.bfc.'],
    keywords: [/\bbfc\b/, /\bfondo comun\b/],
  },
  {
    logoId: 'tesoro',
    packages: ['com.tesoro.tmovil', 'com.bancodeltesoro'],
    keywords: [/\bbanco del tesoro\b/, /\bt\s*movil\b/],
  },
  {
    logoId: 'caroni',
    packages: ['com.ionicframework.bc938299', 'com.bancocaroni'],
    keywords: [/\bbanco caroni\b/, /\bclick caroni\b/, /\bcaroni pagos\b/],
  },
  {
    logoId: 'sofitasa',
    packages: ['com.sofitasa.'],
    keywords: [/\bsofitasa\b/, /\bsofimovil\b/],
  },
  {
    logoId: 'activo',
    packages: ['com.bancoactivo.'],
    keywords: [/\bbanco activo\b/, /\bactivo digital\b/],
  },
  {
    logoId: '100banco',
    packages: ['com.100x100banco', 'com.ban100', 'com.cienbanco'],
    keywords: [/100%\s*banco/, /100x100banco/, /\bban100\b/],
  },
  {
    logoId: 'banplus',
    packages: ['com.banplus.'],
    keywords: [/\bbanplus\b/],
  },
  {
    logoId: 'bancrecer',
    packages: ['com.bancrecer.'],
    keywords: [/\bbancrecer\b/, /\bcrecermovil\b/],
  },
  {
    logoId: 'bangente',
    packages: ['com.bangente.'],
    keywords: [/\bbangente\b/],
  },
  {
    logoId: 'mibanco',
    packages: ['com.r4.app', 'com.r4.', 'com.mibanco.'],
    keywords: [/\bmi banco\b/, /\br4\s*(app|banco|sencillo)\b/],
  },
  {
    logoId: 'delsur',
    packages: ['com.delsur.'],
    keywords: [/\bdelsur\b/, /\bdel sur banco\b/],
  },
  {
    logoId: 'bdt',
    packages: ['com.bicentenario', 'com.bdt.'],
    keywords: [/\bbdt\b/, /\bbicentenario\b/, /\bmovil bdt\b/],
  },
  {
    logoId: 'n58',
    packages: ['com.n58bancodigital.app', 'com.n58.'],
    keywords: [/\bn58\b/],
  },
  // International, Wallets & Crypto
  {
    logoId: 'zelle',
    packages: ['com.zellepay.zelle'],
    keywords: [/\bzelle\b/],
  },
  {
    logoId: 'binance',
    packages: ['com.binance.dev', 'com.binance.us'],
    keywords: [/\bbinance\b/],
  },
  {
    logoId: 'zinli',
    packages: ['com.zinli.app', 'com.zinli.'],
    keywords: [/\bzinli\b/],
  },
  {
    logoId: 'wally',
    packages: ['tech.wally.app', 'com.wally.'],
    keywords: [/\bwally\b/, /\bwallytech\b/],
  },
  {
    logoId: 'paypal',
    packages: ['com.paypal.android.p2pmobile', 'com.paypal.'],
    keywords: [/\bpaypal\b/],
  },
  {
    logoId: 'facebank',
    packages: ['pr.com.facebank'],
    keywords: [/\bfacebank\b/],
  },
  {
    logoId: 'mony',
    packages: ['com.mercantil.mony'],
    keywords: [/\bmony\b/],
  },
  {
    logoId: 'eldorado',
    packages: ['io.eldorado.app', 'io.eldorado.'],
    keywords: [/\bel dorado\b/, /\beldorado\b/],
  },
  {
    logoId: 'bybit',
    packages: ['com.bybit.app', 'com.bybit.'],
    keywords: [/\bbybit\b/],
  },
  {
    logoId: 'kontigo',
    packages: ['com.kontigo.app', 'com.kontigo.'],
    keywords: [/\bkontigo\b/],
  },
  {
    logoId: 'airtm',
    packages: ['com.airtm.'],
    keywords: [/\bairtm\b/],
  },
  {
    logoId: 'wise',
    packages: ['com.transferwise.android', 'com.wise.'],
    keywords: [/\bwise\b/, /\btransferwise\b/],
    exclude: /\bwaze\b/,
  },
  {
    logoId: 'payoneer',
    packages: ['com.payoneer.android', 'com.payoneer.'],
    keywords: [/\bpayoneer\b/],
  },
  {
    logoId: 'bofa',
    packages: ['com.infonow.bofa'],
    keywords: [/\bbank of america\b/, /\bbofa\b/],
  },
  {
    logoId: 'wellsfargo',
    packages: ['com.wf.wellsfargomobile'],
    keywords: [/\bwells fargo\b/],
  },
  {
    logoId: 'chase',
    packages: ['com.chase.sig.android'],
    keywords: [/\bchase\b/],
    exclude: /\b(game|quiz)\b/,
  },
  {
    logoId: 'uphold',
    packages: ['com.uphold.wallet', 'com.uphold.'],
    keywords: [/\buphold\b/],
  },
  {
    logoId: 'meru',
    packages: ['com.getmeru.app', 'com.getmeru.'],
    keywords: [/\bmeru\b/],
    exclude: /\bhealth\b/,
  },
  {
    logoId: 'revolut',
    packages: ['com.revolut.revolut', 'com.revolut.'],
    keywords: [/\brevolut\b/],
  },
  {
    logoId: 'okx',
    packages: ['com.okinc.okex', 'com.okx.'],
    keywords: [/\bokx\b/, /\bokex\b/],
  },
  {
    logoId: 'trustwallet',
    packages: ['com.wallet.crypto.trustapp'],
    keywords: [/\btrust wallet\b/, /\btrust:\s*crypto\b/],
  },
];

function normalize(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export async function scanFinanceApps(): Promise<{
  nativeSupported: boolean;
  totalScanned: number;
  detected: DetectedBankApp[];
}> {
  if (!Capacitor.isNativePlatform()) {
    return { nativeSupported: false, totalScanned: 0, detected: [] };
  }

  const res = await AppScanner.scanInstalledApps();
  const apps = Array.isArray(res?.apps) ? res.apps : [];
  const totalScanned = typeof res?.totalScanned === 'number' ? res.totalScanned : apps.length;

  const presetByLogo = new Map<string, AccountPreset>();
  for (const p of ACCOUNT_PRESETS) {
    if (p.logoId && !presetByLogo.has(p.logoId)) {
      presetByLogo.set(p.logoId, p);
    }
  }

  const foundMap = new Map<string, DetectedBankApp>();

  for (const app of apps) {
    const pkg = normalize(app.packageName);
    const label = normalize(app.label);
    const combined = `${label} ${pkg}`;

    for (const rule of MATCH_RULES) {
      if (foundMap.has(rule.logoId)) continue;
      if (rule.exclude && rule.exclude.test(combined)) continue;

      const pkgHit = rule.packages.some((p) => pkg.includes(p.toLowerCase()));
      const kwHit = rule.keywords.some((re) => re.test(label));

      if (pkgHit || kwHit) {
        const preset = presetByLogo.get(rule.logoId);
        if (preset) {
          foundMap.set(rule.logoId, {
            preset,
            detectedPackage: app.packageName,
            detectedLabel: app.label,
          });
        }
        break;
      }
    }
  }

  // Keep consistent preset catalog order
  const detected: DetectedBankApp[] = [];
  for (const p of ACCOUNT_PRESETS) {
    if (p.logoId && foundMap.has(p.logoId)) {
      detected.push(foundMap.get(p.logoId)!);
    }
  }

  return { nativeSupported: true, totalScanned, detected };
}
