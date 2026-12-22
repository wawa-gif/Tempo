export interface ProxyFetchResponse {
  ok: boolean;
  status: number;
  contentType: string;
  link?: string;
  body: string;
}

export class ExternalFetchError extends Error {
  status?: number;
  isCorsBlocked: boolean;

  constructor(message: string, options?: { status?: number; isCorsBlocked?: boolean }) {
    super(message);
    this.name = 'ExternalFetchError';
    this.status = options?.status;
    this.isCorsBlocked = Boolean(options?.isCorsBlocked);
  }
}

/**
 * Fetches an external HTTPS resource.
 * Uses the configured customProxyUrl or Tempo's local `/api/tempo-fetch` Vite middleware
 * (active during `npm run dev` and `npm run preview`) to bypass browser CORS safely.
 * Falls back to direct browser fetch() on static hosts where `/api/tempo-fetch` is unavailable.
 */
export async function fetchExternalResource(
  url: string,
  options?: {
    headers?: Record<string, string>;
    customProxyUrl?: string;
  },
): Promise<ProxyFetchResponse> {
  const normalizedUrl = url.trim().replace(/^webcal:\/\//i, 'https://');
  if (!normalizedUrl.startsWith('https://')) {
    throw new ExternalFetchError('Only HTTPS (or webcal://) URLs are supported.');
  }

  const isStaticPagesHost =
    typeof window !== 'undefined' && /\.github\.io$/i.test(window.location.hostname);
  const customProxy = options?.customProxyUrl?.trim();
  const proxyEndpoint = customProxy || '/api/tempo-fetch';
  let proxyUnavailable = Boolean(isStaticPagesHost && !customProxy);

  if (!proxyUnavailable) {
    try {
      const proxyRes = await fetch(proxyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: normalizedUrl,
          headers: options?.headers,
        }),
      });

      if (proxyRes.status === 404 || proxyRes.status === 405) {
        proxyUnavailable = true;
      } else {
        const json = (await proxyRes.json()) as {
          ok?: boolean;
          status?: number;
          contentType?: string;
          link?: string;
          body?: string;
          error?: string;
        };
        if (!proxyRes.ok && json.error) {
          throw new ExternalFetchError(json.error, { status: json.status ?? proxyRes.status });
        }
        return {
          ok: Boolean(json.ok),
          status: json.status ?? proxyRes.status,
          contentType: json.contentType ?? '',
          link: json.link || undefined,
          body: json.body ?? '',
        };
      }
    } catch (err) {
      if (err instanceof ExternalFetchError) throw err;
      proxyUnavailable = true;
    }
  }

  if (!proxyUnavailable) {
    throw new ExternalFetchError('Could not reach external service.');
  }

  // Fallback: direct browser fetch (works for CORS-enabled endpoints)
  try {
    const directRes = await fetch(normalizedUrl, {
      method: 'GET',
      headers: options?.headers,
    });
    const body = await directRes.text();
    return {
      ok: directRes.ok,
      status: directRes.status,
      contentType: directRes.headers.get('content-type') ?? '',
      link: directRes.headers.get('link') ?? undefined,
      body,
    };
  } catch {
    throw new ExternalFetchError(
      'This server blocked direct browser access (CORS). Run Tempo locally via `npm run dev` / `npm run preview` (which includes `/api/tempo-fetch`), configure a CORS proxy URL, or upload the downloaded `.ics` file directly.',
      { isCorsBlocked: true },
    );
  }
}
