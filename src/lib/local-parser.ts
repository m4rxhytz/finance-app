import type {
  Account,
  Category,
  Currency,
  ParsedTransactionDraft,
  TransactionType,
} from '@/types/finance';

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function parseLocalizedNumber(raw: string): number {
  let cleaned = raw.replace(/\s+/g, '');
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // e.g. 1.500,50 -> thousands dot, decimal comma
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      // e.g. 1,500.50 -> thousands comma, decimal dot
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      cleaned = cleaned.replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    // e.g. 15.000 -> likely thousands separator in Spanish if 3 digits after dot and >1 parts
    if (parts.length >= 2 && parts[parts.length - 1].length === 3 && parts[0].length <= 3) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function detectCurrency(norm: string): Currency | null {
  if (/\b(usdt|tether|cripto|crypto)\b/.test(norm)) return 'USDT';
  if (/(€|\beur\b|\beuros?\b)/.test(norm)) return 'EUR';
  if (/(\bbs\.?\b|\bves\b|\bbolivares?\b|\bbolivar\b|\bsoberanos?\b)/.test(norm)) return 'VES';
  if (/(\$|\busd\b|\bdolares?\b|\bdolar\b|\bverdes?\b)/.test(norm)) return 'USD';
  return null;
}

function detectType(norm: string): TransactionType {
  if (
    /\b(transferi|transferencia|cambie|cambio|pase|movi|envie a mi|recargue)\b/.test(norm)
  ) {
    return 'transfer';
  }
  if (
    /\b(cobre|recibi|me pagaron|ingreso|sueldo|quincena|nomina|depositaron|vendi|gane|me transfirieron|entro|entraron)\b/.test(
      norm
    )
  ) {
    return 'income';
  }
  return 'expense';
}

function findBestAccount(
  norm: string,
  accounts: Account[],
  preferredCurrency: Currency | null,
  excludeId?: string
): Account | undefined {
  const candidates = accounts.filter((a) => !a.archived && a.id !== excludeId);
  if (candidates.length === 0) return undefined;

  let bestScore = 0;
  let bestAcc: Account | undefined;

  for (const acc of candidates) {
    const nameNorm = normalizeText(acc.name);
    const instNorm = normalizeText(acc.institution);
    let score = 0;

    if (nameNorm && norm.includes(nameNorm)) {
      score += 10 + nameNorm.length;
    } else if (instNorm && norm.includes(instNorm)) {
      score += 8 + instNorm.length;
    } else {
      const words = [...nameNorm.split(/\s+/), ...instNorm.split(/\s+/)].filter(
        (w) => w.length >= 3 && w !== 'banco' && w !== 'efectivo'
      );
      for (const word of words) {
        if (norm.includes(word)) {
          score += 5;
        }
      }
      if (norm.includes('efectivo') && acc.group === 'cash') {
        score += 4;
      }
      if ((norm.includes('pago movil') || norm.includes('pagomovil')) && acc.currency === 'VES') {
        score += 3;
      }
    }

    if (preferredCurrency && acc.currency === preferredCurrency && score > 0) {
      score += 4;
    }

    if (score > bestScore) {
      bestScore = score;
      bestAcc = acc;
    }
  }

  if (bestAcc) return bestAcc;

  if (preferredCurrency) {
    return candidates.find((a) => a.currency === preferredCurrency) ?? candidates[0];
  }

  return candidates[0];
}

const CATEGORY_KEYWORDS: Array<{ match: RegExp; categoryHints: string[] }> = [
  {
    match: /\b(cafe|almuerzo|cena|desayuno|pizza|hamburguesa|empanada|arepa|restaurante|comida rapida|helado|perro caliente|sushi)\b/,
    categoryHints: ['restaurantes', 'cafe'],
  },
  {
    match: /\b(supermercado|mercado|abasto|bodega|panaderia|carne|pollo|verdura|fruta|harina|compra de comida|compras del hogar|viveres)\b/,
    categoryHints: ['comida', 'mercado'],
  },
  {
    match: /\b(gasolina|taxi|uber|ridery|yummy|pasaje|metro|autobus|bus|carro|estacionamiento|peaje|aceite|caucho|transporte)\b/,
    categoryHints: ['transporte', 'gasolina'],
  },
  {
    match: /\b(internet|fibra|luz|agua|gas|telefono|saldo|movistar|digitel|movilnet|cantv|simple tv|netflix|spotify|suscripcion|servicio)\b/,
    categoryHints: ['servicios', 'internet'],
  },
  {
    match: /\b(farmacia|medicina|pastilla|doctor|consulta|medico|clinica|laboratorio|examen|salud|farmatodo|locatel)\b/,
    categoryHints: ['salud', 'farmacia'],
  },
  {
    match: /\b(alquiler|condominio|renta|casa|apartamento|reparacion|ferreteria|hogar|vivienda)\b/,
    categoryHints: ['vivienda', 'condominio'],
  },
  {
    match: /\b(ropa|zapatos|camisa|pantalon|regalo|amazon|shein|tienda|centro comercial|compras)\b/,
    categoryHints: ['compras'],
  },
  {
    match: /\b(cine|salida|fiesta|cerveza|trago|bar|concierto|juego|ocio|entretenimiento)\b/,
    categoryHints: ['ocio', 'salidas'],
  },
  {
    match: /\b(curso|libro|universidad|colegio|escuela|matricula|clase|educacion)\b/,
    categoryHints: ['educacion'],
  },
  {
    match: /\b(salario|sueldo|quincena|nomina|honorarios|pago del trabajo)\b/,
    categoryHints: ['salario', 'honorarios'],
  },
  {
    match: /\b(remesa|familiar|envio|ayuda)\b/,
    categoryHints: ['remesas'],
  },
  {
    match: /\b(venta|vendi|cliente|freelance|proyecto|comision)\b/,
    categoryHints: ['ventas', 'freelance'],
  },
  {
    match: /\b(dividendo|rendimiento|interes|ganancia|inversion|trading)\b/,
    categoryHints: ['inversiones'],
  },
];

function findBestCategory(
  norm: string,
  type: TransactionType,
  categories: Category[]
): Category | undefined {
  if (type === 'transfer') return undefined;

  const matchingType = categories.filter((c) => c.type === type);
  if (matchingType.length === 0) return undefined;

  // Direct category name match
  for (const cat of matchingType) {
    const catNorm = normalizeText(cat.name);
    const words = catNorm.split(/\s+/).filter((w) => w.length >= 4);
    if (norm.includes(catNorm) || words.some((w) => norm.includes(w))) {
      return cat;
    }
  }

  // Keyword dictionary match
  for (const rule of CATEGORY_KEYWORDS) {
    if (rule.match.test(norm)) {
      const found = matchingType.find((c) => {
        const cn = normalizeText(c.name);
        return rule.categoryHints.some((h) => cn.includes(h));
      });
      if (found) return found;
    }
  }

  return matchingType[matchingType.length - 1];
}

function cleanNote(raw: string): string {
  const trimmed = raw
    .replace(/\s+/g, ' ')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .trim();
  if (!trimmed) return 'Movimiento por voz';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

export function localParseTransactions(
  text: string,
  accounts: Account[],
  categories: Category[]
): ParsedTransactionDraft[] {
  const segments = text
    .split(/(?:;|\n|\by luego\b|\by despues\b|\by también\b|\by tambien\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const drafts: ParsedTransactionDraft[] = [];

  for (const segment of segments) {
    const norm = normalizeText(segment);
    const numberMatches = segment.match(/\d+(?:[.,]\d+)*/g);
    const amount = numberMatches && numberMatches.length > 0 ? parseLocalizedNumber(numberMatches[0]) : 0;

    if (amount <= 0) continue;

    let type = detectType(norm);
    const explicitCurrency = detectCurrency(norm);

    let account = findBestAccount(norm, accounts, explicitCurrency);
    let toAccount: Account | undefined;

    if (type === 'transfer') {
      // Check for "de X a Y" or "a Y"
      const parts = norm.split(/\s+(?:a|hacia|para)\s+/);
      if (parts.length >= 2) {
        const fromPart = parts[0];
        const toPart = parts.slice(1).join(' ');
        const fromCurr = detectCurrency(fromPart) || explicitCurrency;
        const toCurr = detectCurrency(toPart);
        account = findBestAccount(fromPart, accounts, fromCurr) ?? account;
        toAccount = findBestAccount(toPart, accounts, toCurr, account?.id);
      } else {
        toAccount = findBestAccount(norm, accounts, null, account?.id);
      }

      if (!toAccount) {
        type = 'expense';
      }
    }

    const finalAccount = account ?? accounts[0];
    if (!finalAccount) continue;

    const currency: Currency = explicitCurrency ?? finalAccount.currency;
    const category = findBestCategory(norm, type, categories);

    let toAmount: number | undefined;
    if (type === 'transfer' && toAccount) {
      if (numberMatches && numberMatches.length >= 2) {
        const secondNum = parseLocalizedNumber(numberMatches[1]);
        if (secondNum > 0) toAmount = secondNum;
      }
      if (toAmount === undefined && toAccount.currency === currency) {
        toAmount = amount;
      }
    }

    drafts.push({
      type,
      amount,
      currency,
      accountId: finalAccount.id,
      toAccountId: type === 'transfer' ? toAccount?.id : undefined,
      toAmount: type === 'transfer' ? toAmount : undefined,
      toCurrency: type === 'transfer' ? toAccount?.currency : undefined,
      categoryId: category?.id,
      note: cleanNote(segment),
    });
  }

  return drafts;
}
