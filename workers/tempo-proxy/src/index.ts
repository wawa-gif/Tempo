/**
 * Hardened Cloudflare Worker proxy for Tempo external integrations (Canvas LMS & ICS feeds).
 * NOT an unrestricted public CORS proxy:
 * - Strict HTTPS-only + SSRF private IP / loopback / metadata blocking
 * - Optional destination host allowlist (ALLOWED_HOSTS env var)
 * - Origin allowlist (ALLOWED_ORIGINS env var)
 * - Optional bearer token gate (PROXY_ACCESS_TOKEN secret)
 * - Manual redirect validation (prevents SSRF via 30x redirects)
 * - 15s upstream timeout & 10MB response size cap
 * - Basic per-isolate rate limiting
 * - Secret/query redaction from error responses
 */

export interface Env {
  ALLOWED_ORIGINS?: string;
  ALLOWED_HOSTS?: string;
  PROXY_ACCESS_TOKEN?: string;
  MAX_BYTES?: string;
  RATE_LIMIT_PER_MIN?: string;
}

const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function isPrivateOrDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal' ||
    h === '169.254.169.254' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]'
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }
  return false;
}

function isHostAllowed(hostname: string, allowlistRaw?: string): boolean {
  if (!allowlistRaw || !allowlistRaw.trim()) return true;
  const h = hostname.toLowerCase();
  return allowlistRaw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
    .some((pattern) => {
      if (pattern.startsWith('*.')) {
        const suffix = pattern.slice(1);
        return h.endsWith(suffix) || h === pattern.slice(2);
      }
      return h === pattern;
    });
}

function redactUrl(raw: string): string {
  try {
    const u = new URL(raw);
    return `${u.protocol}//${u.host}${u.pathname}`;
  } catch {
    return '[invalid-url]';
  }
}

function checkRateLimit(clientKey: string, limitPerMin: number): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(clientKey);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= limitPerMin) return false;
  bucket.count++;
  return true;
}

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowRaw = (env.ALLOWED_ORIGINS ?? '').trim();
  const allowedList = allowRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let allowOrigin = '';
  if (origin && (allowedList.length === 0 || allowedList.includes(origin))) {
    allowOrigin = origin;
  }
  return {
    ...(allowOrigin ? { 'Access-Control-Allow-Origin': allowOrigin } : {}),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonError(status: number, error: string, headers: Record<string, string>): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin');
    const headers = corsHeaders(origin, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== 'POST') {
      return jsonError(405, 'Method not allowed. Use POST.', headers);
    }

    const allowedOrigins = (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowedOrigins.length > 0 && origin && !allowedOrigins.includes(origin)) {
      return jsonError(403, 'Origin not permitted.', headers);
    }

    if (env.PROXY_ACCESS_TOKEN) {
      const auth = request.headers.get('Authorization') ?? '';
      if (auth !== `Bearer ${env.PROXY_ACCESS_TOKEN}`) {
        return jsonError(401, 'Unauthorized.', headers);
      }
    }

    const clientIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const limit = Math.max(10, Number(env.RATE_LIMIT_PER_MIN) || 60);
    if (!checkRateLimit(clientIp, limit)) {
      return jsonError(429, 'Rate limit exceeded. Try again in a minute.', headers);
    }

    let body: { url?: string; headers?: Record<string, string> };
    try {
      body = (await request.json()) as { url?: string; headers?: Record<string, string> };
    } catch {
      return jsonError(400, 'Invalid JSON body.', headers);
    }

    if (!body.url || typeof body.url !== 'string') {
      return jsonError(400, 'Missing url field.', headers);
    }

    let targetUrl: URL;
    try {
      targetUrl = new URL(body.url);
    } catch {
      return jsonError(400, 'Invalid target URL.', headers);
    }

    if (targetUrl.protocol !== 'https:') {
      return jsonError(403, 'Only HTTPS destinations are allowed.', headers);
    }
    if (isPrivateOrDisallowedHost(targetUrl.hostname)) {
      return jsonError(403, 'Destination host is blocked.', headers);
    }
    if (!isHostAllowed(targetUrl.hostname, env.ALLOWED_HOSTS)) {
      return jsonError(403, `Host not in allowlist: ${targetUrl.hostname}`, headers);
    }

    const maxBytes = Math.min(20 * 1024 * 1024, Number(env.MAX_BYTES) || DEFAULT_MAX_BYTES);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      // Only forward safe read-only headers (Authorization for Canvas token, Accept)
      const upstreamHeaders: Record<string, string> = {
        Accept: 'text/calendar, application/json, text/plain;q=0.9, */*;q=0.1',
      };
      if (body.headers?.Authorization) {
        upstreamHeaders.Authorization = body.headers.Authorization;
      }

      let currentUrl = targetUrl;
      let upstreamRes: Response | null = null;
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        upstreamRes = await fetch(currentUrl.toString(), {
          method: 'GET',
          headers: upstreamHeaders,
          redirect: 'manual',
          signal: controller.signal,
        });

        if (upstreamRes.status >= 300 && upstreamRes.status < 400) {
          const location = upstreamRes.headers.get('Location');
          if (!location) break;
          const nextUrl = new URL(location, currentUrl);
          if (
            nextUrl.protocol !== 'https:' ||
            isPrivateOrDisallowedHost(nextUrl.hostname) ||
            !isHostAllowed(nextUrl.hostname, env.ALLOWED_HOSTS)
          ) {
            return jsonError(403, 'Blocked redirect to disallowed destination.', headers);
          }
          currentUrl = nextUrl;
          continue;
        }
        break;
      }

      if (!upstreamRes) {
        return jsonError(502, 'No upstream response received.', headers);
      }

      const contentLength = Number(upstreamRes.headers.get('Content-Length') || 0);
      if (contentLength > maxBytes) {
        return jsonError(413, 'Upstream response exceeds maximum allowed size.', headers);
      }

      const text = await upstreamRes.text();
      if (new TextEncoder().encode(text).byteLength > maxBytes) {
        return jsonError(413, 'Upstream response exceeds maximum allowed size.', headers);
      }

      const linkHeader = upstreamRes.headers.get('Link');
      return new Response(
        JSON.stringify({
          status: upstreamRes.status,
          body: text,
          link: linkHeader ?? undefined,
          contentType: upstreamRes.headers.get('Content-Type') ?? 'text/plain',
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', ...headers },
        },
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'Upstream request timed out.'
          : `Upstream fetch failed for ${redactUrl(body.url)}.`;
      return jsonError(502, msg, headers);
    } finally {
      clearTimeout(timer);
    }
  },
};
