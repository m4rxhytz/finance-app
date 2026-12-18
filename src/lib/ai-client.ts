import type {
  Account,
  Category,
  Currency,
  ParsedTransactionDraft,
  TransactionType,
} from '@/types/finance';
import { localParseTransactions } from '@/lib/local-parser';

const VALID_CURRENCIES: Currency[] = ['VES', 'USD', 'EUR', 'USDT'];
const VALID_TYPES: TransactionType[] = ['expense', 'income', 'transfer'];

export async function testGeminiApiKey(
  apiKey: string
): Promise<{ ok: boolean; error?: string }> {
  const key = apiKey.trim();
  if (!key) {
    return { ok: false, error: 'No se proporcionó ninguna API Key de Gemini.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        key
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Responde únicamente con: OK' }] }],
          generationConfig: { maxOutputTokens: 10 },
        }),
      }
    );

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
      };
      return {
        ok: false,
        error: errData.error?.message || `Error HTTP ${res.status} desde Gemini`,
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudo conectar con Gemini',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function parseTransactionsClient({
  text,
  accounts,
  categories,
  apiKey,
}: {
  text: string;
  accounts: Account[];
  categories: Category[];
  apiKey?: string;
}): Promise<{
  transactions: ParsedTransactionDraft[];
  mode: 'gemini' | 'local';
  fallbackReason?: string;
}> {
  const cleanText = text.trim();
  if (!cleanText || accounts.length === 0) {
    return { transactions: [], mode: 'local' };
  }

  const key = (apiKey || '').trim();
  if (!key) {
    return {
      transactions: localParseTransactions(cleanText, accounts, categories),
      mode: 'local',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const accountSummary = accounts
      .filter((a) => !a.archived)
      .map((a) => ({
        id: a.id,
        name: a.name,
        institution: a.institution,
        currency: a.currency,
      }));
    const categorySummary = categories.map((c) => ({
      id: c.id,
      name: c.name,
      type: c.type,
    }));

    const prompt = `Eres un asistente experto en finanzas personales de Venezuela. Convierte el siguiente texto dictado por el usuario en una o más transacciones financieras estructuradas.

Cuentas disponibles del usuario (usa exactamente uno de estos id en accountId y toAccountId):
${JSON.stringify(accountSummary)}

Categorías disponibles del usuario (usa exactamente uno de estos id en categoryId para expense o income; omite categoryId en transfer):
${JSON.stringify(categorySummary)}

Reglas:
- Monedas permitidas: "VES", "USD", "EUR", "USDT".
- Tipos permitidos: "expense" (gasto), "income" (ingreso), "transfer" (transferencia o cambio de divisas entre cuentas del usuario).
- En Venezuela "bs", "bolívares", "pago móvil" corresponden a "VES". "$", "dólares", "verdes", "zelle", "zinli" corresponden a "USD". "usdt", "binance", "cripto" corresponden a "USDT".
- Si el usuario no especifica moneda, usa la moneda de la cuenta elegida.
- Si es "transfer", incluye "toAccountId" y opcionalmente "toAmount" y "toCurrency" si el texto menciona el monto recibido.
- Responde EXCLUSIVAMENTE JSON válido con la estructura:
{
  "transactions": [
    {
      "type": "expense",
      "amount": 100,
      "currency": "VES",
      "accountId": "...",
      "toAccountId": null,
      "toAmount": null,
      "toCurrency": null,
      "categoryId": "...",
      "note": "Descripción corta y limpia"
    }
  ]
}

Texto del usuario: """${cleanText}"""`;

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        key
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      }
    );

    if (aiRes.ok) {
      const data = (await aiRes.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const parsedJson = JSON.parse(rawText) as {
        transactions?: Array<Partial<ParsedTransactionDraft>>;
      };

      const accountIds = new Set(accounts.map((a) => a.id));
      const categoryIds = new Set(categories.map((c) => c.id));
      const accountMap = new Map(accounts.map((a) => [a.id, a]));

      const sanitized: ParsedTransactionDraft[] = (parsedJson.transactions || [])
        .filter((t) => typeof t.amount === 'number' && t.amount > 0)
        .map((t) => {
          const type: TransactionType = VALID_TYPES.includes(t.type as TransactionType)
            ? (t.type as TransactionType)
            : 'expense';
          const accountId =
            t.accountId && accountIds.has(t.accountId) ? t.accountId : accounts[0].id;
          const accountObj = accountMap.get(accountId) || accounts[0];
          const currency: Currency = VALID_CURRENCIES.includes(t.currency as Currency)
            ? (t.currency as Currency)
            : accountObj.currency;

          const toAccountId =
            type === 'transfer' && t.toAccountId && accountIds.has(t.toAccountId)
              ? t.toAccountId
              : undefined;
          const toAccObj = toAccountId ? accountMap.get(toAccountId) : undefined;

          const categoryId =
            type !== 'transfer' && t.categoryId && categoryIds.has(t.categoryId)
              ? t.categoryId
              : categories.find((c) => c.type === (type === 'income' ? 'income' : 'expense'))
                  ?.id;

          return {
            type: type === 'transfer' && !toAccountId ? 'expense' : type,
            amount: Number(t.amount),
            currency,
            accountId,
            toAccountId,
            toAmount:
              type === 'transfer' && typeof t.toAmount === 'number' && t.toAmount > 0
                ? t.toAmount
                : undefined,
            toCurrency: toAccObj?.currency,
            categoryId,
            note: (t.note || cleanText).trim(),
          };
        });

      if (sanitized.length > 0) {
        return { transactions: sanitized, mode: 'gemini' };
      }
    }

    return {
      transactions: localParseTransactions(cleanText, accounts, categories),
      mode: 'local',
      fallbackReason: `Gemini devolvió error (${aiRes.status}). Se usó el motor local.`,
    };
  } catch {
    return {
      transactions: localParseTransactions(cleanText, accounts, categories),
      mode: 'local',
      fallbackReason: 'Sin conexión o tiempo agotado con Gemini. Se usó el motor local.',
    };
  } finally {
    clearTimeout(timer);
  }
}
