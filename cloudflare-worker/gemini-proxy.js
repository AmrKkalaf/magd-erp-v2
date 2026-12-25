/**
 * Magd ERP v2.4.0 — Cloudflare Worker Gemini API Proxy
 *
 * الغرض: إبقاء مفتاح Gemini API على السيرفر (Worker Secret) بدل المتصفح
 * حتى لا يظهر في localStorage أو DevTools عند الموظفين أو العملاء.
 *
 * خطوات النشر السريع:
 * 1) سجّل في Cloudflare Workers وأنشئ Worker جديد.
 * 2) الصق هذا الملف ككود الـ Worker.
 * 3) من Settings > Variables & Secrets أضف:
 *    - GEMINI_API_KEY (Secret) = مفتاحك من Google AI Studio
 *    - ALLOWED_ORIGINS (Variable) = رابط تطبيقك مثل: https://amrkkalaf.github.io
 *      (يمكن فصل أكثر من رابط بفاصلة ,)
 * 4) اختياري: أضف KV binding باسم RATE_LIMIT لتفعيل حد طلبات لكل IP.
 * 5) انسخ رابط الـ Worker وضعه في: Magd ERP ← الأدوات ← إضافة منتجات من صورة ← رابط Proxy.
 */

const ALLOWED_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.0-flash',
]);

const DEFAULT_MODEL = 'gemini-2.5-flash';
const MAX_BODY_BYTES = 4 * 1024 * 1024; // 4 MB
const RATE_LIMIT_PER_MIN = 20;

function parseAllowedOrigins(env) {
  const raw = String(env.ALLOWED_ORIGINS || '').trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function corsHeaders(origin, allowedOrigins) {
  const isAllowed =
    origin &&
    (allowedOrigins.length === 0
      ? false
      : allowedOrigins.includes(origin.replace(/\/+$/, '')));
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : (allowedOrigins[0] || ''),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Magd-Client',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(payload, status, headers) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: Object.assign(
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
      headers
    ),
  });
}

async function checkRateLimit(request, env) {
  // إذا تم ربط KV باسم RATE_LIMIT يتم تفعيل حد حقيقي لكل IP في الدقيقة
  if (!env.RATE_LIMIT || typeof env.RATE_LIMIT.get !== 'function') {
    return { ok: true };
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const bucket = Math.floor(Date.now() / 60000);
  const key = `rl:${ip}:${bucket}`;
  const current = Number((await env.RATE_LIMIT.get(key)) || 0);
  if (current >= RATE_LIMIT_PER_MIN) {
    return { ok: false, retryAfter: 60 };
  }
  await env.RATE_LIMIT.put(key, String(current + 1), { expirationTtl: 120 });
  return { ok: true };
}

export default {
  async fetch(request, env) {
    const allowedOrigins = parseAllowedOrigins(env);
    const origin = request.headers.get('Origin') || '';
    const cors = corsHeaders(origin, allowedOrigins);

    if (request.method === 'OPTIONS') {
      if (allowedOrigins.length > 0 && origin && !allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
        return new Response('Forbidden origin', { status: 403 });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405, cors);
    }

    // رفض الطلبات من خارج الدومينات المسموح بها (فحص صارم)
    if (allowedOrigins.length === 0) {
      return jsonResponse(
        { error: 'Worker misconfigured: set ALLOWED_ORIGINS variable.' },
        500,
        cors
      );
    }
    if (!origin || !allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
      return jsonResponse({ error: 'Origin not allowed' }, 403, cors);
    }

    if (!env.GEMINI_API_KEY) {
      return jsonResponse({ error: 'Missing GEMINI_API_KEY secret' }, 500, cors);
    }

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ error: 'Payload too large (max 4MB)' }, 413, cors);
    }

    const rl = await checkRateLimit(request, env);
    if (!rl.ok) {
      return jsonResponse(
        { error: 'Rate limit exceeded. Try again shortly.' },
        429,
        Object.assign({}, cors, { 'Retry-After': String(rl.retryAfter || 60) })
      );
    }

    let body;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) {
        return jsonResponse({ error: 'Payload too large (max 4MB)' }, 413, cors);
      }
      body = JSON.parse(raw);
    } catch {
      return jsonResponse({ error: 'Invalid JSON body' }, 400, cors);
    }

    const url = new URL(request.url);
    const requestedModel = String(body.model || url.searchParams.get('model') || DEFAULT_MODEL).trim();
    const model = ALLOWED_MODELS.has(requestedModel) ? requestedModel : DEFAULT_MODEL;

    // تمرير محتوى generateContent فقط بدون أي مفاتيح من العميل
    const payload = {
      contents: Array.isArray(body.contents) ? body.contents : [],
    };
    if (body.generationConfig && typeof body.generationConfig === 'object') {
      payload.generationConfig = body.generationConfig;
    }
    if (body.systemInstruction && typeof body.systemInstruction === 'object') {
      payload.systemInstruction = body.systemInstruction;
    }

    if (!payload.contents.length) {
      return jsonResponse({ error: 'Missing contents array' }, 400, cors);
    }

    const upstreamUrl =
      'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) +
      ':generateContent';

    try {
      const upstream = await fetch(upstreamUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.GEMINI_API_KEY,
        },
        body: JSON.stringify(payload),
      });

      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: Object.assign({}, cors, {
          'Content-Type': upstream.headers.get('Content-Type') || 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        }),
      });
    } catch (err) {
      return jsonResponse({ error: 'Upstream Gemini request failed' }, 502, cors);
    }
  },
};
