/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const MAX_PROXY_BYTES = 10 * 1024 * 1024; // 10MB
const PROXY_TIMEOUT_MS = 15000;

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    lower === 'localhost' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  // IPv4 private / loopback / link-local ranges
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function attachTempoProxyMiddleware(middlewares: {
  use: (path: string, handler: (req: IncomingMessage, res: ServerResponse) => void) => void;
}) {
  middlewares.use('/api/tempo-fetch', (req, res) => {
    if (req.method !== 'POST') {
      res.statusCode = 405;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
      return;
    }

    const chunks: Buffer[] = [];
    let received = 0;
    req.on('data', (chunk: Buffer) => {
      received += chunk.length;
      if (received <= 64 * 1024) chunks.push(chunk);
    });

    req.on('end', () => {
      void (async () => {
        try {
          if (received > 64 * 1024) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Request payload too large' }));
            return;
          }

          const payload = JSON.parse(Buffer.concat(chunks).toString('utf-8')) as {
            url?: string;
            headers?: Record<string, string>;
          };
          if (!payload.url || typeof payload.url !== 'string') {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Missing target URL' }));
            return;
          }

          let target: URL;
          try {
            target = new URL(payload.url);
          } catch {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Invalid target URL' }));
            return;
          }

          if (target.protocol !== 'https:') {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Only HTTPS URLs are allowed' }));
            return;
          }

          if (isBlockedHostname(target.hostname)) {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Target host is not permitted' }));
            return;
          }

          const safeHeaders: Record<string, string> = {};
          if (payload.headers && typeof payload.headers === 'object') {
            for (const [k, v] of Object.entries(payload.headers)) {
              const lower = k.toLowerCase();
              if ((lower === 'authorization' || lower === 'accept') && typeof v === 'string') {
                safeHeaders[k] = v;
              }
            }
          }

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), PROXY_TIMEOUT_MS);
          let upstream: Response;
          try {
            upstream = await fetch(target.toString(), {
              method: 'GET',
              headers: safeHeaders,
              signal: controller.signal,
            });
          } finally {
            clearTimeout(timer);
          }

          const contentLength = Number(upstream.headers.get('content-length') || '0');
          if (contentLength > MAX_PROXY_BYTES) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Remote response exceeds 10MB limit' }));
            return;
          }

          const body = await upstream.text();
          if (Buffer.byteLength(body, 'utf-8') > MAX_PROXY_BYTES) {
            res.statusCode = 413;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Remote response exceeds 10MB limit' }));
            return;
          }

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: upstream.ok,
              status: upstream.status,
              contentType: upstream.headers.get('content-type') || '',
              link: upstream.headers.get('link') || '',
              body,
            }),
          );
        } catch (err) {
          res.statusCode = 502;
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify({
              ok: false,
              status: 502,
              error: err instanceof Error ? err.message : 'Upstream fetch failed',
            }),
          );
        }
      })();
    });
  });
}

function tempoLocalProxyPlugin(): Plugin {
  return {
    name: 'tempo-local-proxy',
    configureServer(server) {
      attachTempoProxyMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachTempoProxyMiddleware(server.middlewares);
    },
  };
}

const basePath = process.env.VITE_BASE_PATH || '/';

export default defineConfig({
  base: basePath,
  plugins: [
    tempoLocalProxyPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/tempo-icon.svg', 'icons/tempo-maskable.svg'],
      manifest: {
        id: basePath,
        name: 'Tempo — Life, at your own pace',
        short_name: 'Tempo',
        description: 'A personal, local-first calendar and life management space. Time is a resource, not a container.',
        theme_color: '#F6F5ED',
        background_color: '#F6F5ED',
        display: 'standalone',
        orientation: 'any',
        start_url: basePath,
        scope: basePath,
        icons: [
          {
            src: 'icons/tempo-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'icons/tempo-maskable.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'zustand'],
          'vendor-scheduling': ['date-fns', 'chrono-node', 'rrule'],
          'vendor-db': ['dexie', 'dexie-react-hooks'],
          'vendor-motion-dnd': ['motion', '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests/setup.ts',
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
