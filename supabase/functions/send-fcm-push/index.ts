import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function base64UrlEncode(data: Uint8Array | string): string {
  const bytes =
    typeof data === "string" ? new TextEncoder().encode(data) : data;
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function pemToDer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || "https://oauth2.googleapis.com/token";

  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: tokenUri,
      iat: nowSec,
      exp: nowSec + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pemToDer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signingInput)
  );
  const jwt = `${signingInput}.${base64UrlEncode(new Uint8Array(sigBuf))}`;

  const resp = await fetch(tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`OAuth token failed (${resp.status}): ${errText}`);
  }
  const data = await resp.json();
  return String(data.access_token || "");
}

async function sendFcmTopicMessage(
  sa: ServiceAccount,
  accessToken: string,
  topic: string,
  dataPayload: Record<string, string>,
  notification?: { title: string; body: string; channelId: string }
): Promise<{ ok: boolean; status: number; body: string }> {
  const url = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const message: Record<string, unknown> = {
    topic,
    data: dataPayload,
    android: {
      priority: "HIGH",
      ttl: "86400s",
      ...(notification
        ? {
            notification: {
              channel_id: notification.channelId,
              icon: "ic_stat_finance",
              color: "#52A675",
              default_sound: true,
              notification_priority: "PRIORITY_HIGH",
            },
          }
        : {}),
    },
    ...(notification
      ? {
          notification: {
            title: notification.title,
            body: notification.body,
          },
        }
      : {}),
  };
  const resp = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });
  const body = await resp.text();
  return { ok: resp.ok, status: resp.status, body };
}

async function fetchJsonSafe(url: string): Promise<unknown> {
  try {
    const resp = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": "FinanceApp/6.7" },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

async function fetchLiveVenezuelaRates(): Promise<{
  bcvUsd: number;
  bcvEur: number;
  usdtBinance: number;
  updatedAt: string;
}> {
  let bcvUsd = 0;
  let bcvEur = 0;
  let usdtBinance = 0;
  let paralelo = 0;

  const [dolares, euroOficial, usdtData] = await Promise.all([
    fetchJsonSafe("https://ve.dolarapi.com/v1/dolares"),
    fetchJsonSafe("https://ve.dolarapi.com/v1/euros/oficial"),
    fetchJsonSafe("https://www.usdt.com.ve/api/v1/rates/current"),
  ]);

  if (Array.isArray(dolares)) {
    for (const item of dolares) {
      const f = String(item?.fuente || "").toLowerCase();
      const p = Number(item?.promedio || 0);
      if (p > 0) {
        if (f === "oficial") bcvUsd = p;
        if (f === "paralelo") paralelo = p;
      }
    }
  }

  if (euroOficial && typeof euroOficial === "object") {
    const p = Number((euroOficial as Record<string, unknown>).promedio || 0);
    if (p > 0) bcvEur = p;
  }

  if (bcvEur <= 0) {
    const eurosList = await fetchJsonSafe("https://ve.dolarapi.com/v1/euros");
    if (Array.isArray(eurosList)) {
      for (const item of eurosList) {
        if (String(item?.fuente || "").toLowerCase() === "oficial") {
          const p = Number(item?.promedio || 0);
          if (p > 0) bcvEur = p;
          break;
        }
      }
    }
  }

  if (usdtData && typeof usdtData === "object") {
    const d = (usdtData as Record<string, Record<string, Record<string, unknown>>>).data;
    const binBuy = Number(d?.binance?.buy_rate || 0);
    const bcvFallback = Number(d?.bcv?.rate || 0);
    if (binBuy > 0) usdtBinance = binBuy;
    if (bcvUsd <= 0 && bcvFallback > 0) bcvUsd = bcvFallback;
  }

  if (usdtBinance <= 0 && paralelo > 0) usdtBinance = paralelo;

  return {
    bcvUsd,
    bcvEur,
    usdtBinance,
    updatedAt: new Date().toISOString(),
  };
}

function jsonResp(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

async function isCallerAdmin(
  req: Request,
  supabaseUrl: string,
  anonKey: string
): Promise<boolean> {
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) return false;
  try {
    const client = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.rpc("check_is_admin");
    if (error) return false;
    return Boolean(data);
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResp({ error: "Method not allowed" }, 405);
  }

  const rawSa = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON") || "";
  if (!rawSa.trim()) {
    return jsonResp(
      { error: "FIREBASE_SERVICE_ACCOUNT_JSON secret not configured yet" },
      503
    );
  }

  let sa: ServiceAccount;
  try {
    sa = JSON.parse(rawSa) as ServiceAccount;
    if (!sa.project_id || !sa.client_email || !sa.private_key) {
      throw new Error("Missing required fields");
    }
  } catch {
    return jsonResp({ error: "Invalid FIREBASE_SERVICE_ACCOUNT_JSON" }, 500);
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return jsonResp({ error: "Invalid JSON body" }, 400);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
  const type = String(body.type || "").toLowerCase();

  let authorizedCron = false;
  const cronSecret = req.headers.get("x-cron-secret") || "";
  if (type === "rates" && cronSecret && supabaseUrl && serviceRoleKey) {
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await adminClient.rpc("verify_cron_secret", {
      p_secret: cronSecret,
    });
    authorizedCron = Boolean(data);
  }

  const authorizedAdmin =
    !authorizedCron && supabaseUrl && anonKey
      ? await isCallerAdmin(req, supabaseUrl, anonKey)
      : false;

  if (type === "rates") {
    if (!authorizedCron && !authorizedAdmin) {
      return jsonResp({ error: "Forbidden" }, 403);
    }
    const rates = await fetchLiveVenezuelaRates();
    const token = await getGoogleAccessToken(sa);
    const res = await sendFcmTopicMessage(sa, token, "finance_rates", {
      type: "rates",
      bcvUsd: String(rates.bcvUsd),
      bcvEur: String(rates.bcvEur),
      usdtBinance: String(rates.usdtBinance),
      updatedAt: rates.updatedAt,
    });
    return jsonResp({ ok: res.ok, type: "rates", status: res.status, rates }, res.ok ? 200 : 502);
  }

  if (type === "admin") {
    if (!authorizedAdmin) {
      return jsonResp({ error: "Forbidden" }, 403);
    }
    const id = String(body.id || `admin-${Date.now()}`).trim();
    const title = String(body.title || "").trim();
    const message = String(body.body || "").trim();
    if (!title || !message) {
      return jsonResp({ error: "Missing title or body" }, 400);
    }
    const token = await getGoogleAccessToken(sa);
    const res = await sendFcmTopicMessage(
      sa,
      token,
      "finance_all",
      {
        type: "admin",
        id,
        title,
        body: message,
      },
      {
        title,
        body: message,
        channelId: "finanshin_admin_v2",
      }
    );
    return jsonResp({ ok: res.ok, type: "admin", status: res.status }, res.ok ? 200 : 502);
  }

  if (type === "update") {
    if (!authorizedAdmin) {
      return jsonResp({ error: "Forbidden" }, 403);
    }
    const version = String(body.version || "").trim();
    const title = String(body.title || `Finanshin v${version}`).trim();
    if (!version) {
      return jsonResp({ error: "Missing version" }, 400);
    }
    const token = await getGoogleAccessToken(sa);
    const res = await sendFcmTopicMessage(
      sa,
      token,
      "finance_all",
      {
        type: "update",
        version,
        title,
      },
      {
        title: "Finanshin: nueva actualización disponible",
        body: `Ya está disponible ${title}. Abre Menú > Actualizaciones para descargarla.`,
        channelId: "finanshin_updates_v2",
      }
    );
    return jsonResp({ ok: res.ok, type: "update", status: res.status }, res.ok ? 200 : 502);
  }

  if (type === "user") {
    if (!authorizedAdmin) {
      return jsonResp({ error: "Forbidden" }, 403);
    }
    const userId = String(body.userId || "").trim().toLowerCase();
    const id = String(body.id || `user-${Date.now()}`).trim();
    const title = String(body.title || "").trim();
    const message = String(body.body || "").trim();
    if (!/^[a-f0-9-]{36}$/.test(userId) || !title || !message) {
      return jsonResp({ error: "Invalid userId, title or body" }, 400);
    }
    const token = await getGoogleAccessToken(sa);
    const res = await sendFcmTopicMessage(
      sa,
      token,
      `finance_u_${userId}`,
      {
        type: "admin",
        id,
        title,
        body: message,
      },
      {
        title,
        body: message,
        channelId: "finanshin_admin_v2",
      }
    );
    return jsonResp({ ok: res.ok, type: "user", status: res.status }, res.ok ? 200 : 502);
  }

  return jsonResp({ error: "Unsupported push type" }, 400);
});
