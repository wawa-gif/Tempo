# External Integrations & Production Proxy Setup

Tempo runs as a static SPA on GitHub Pages (`https://wawa-gif.github.io/Tempo/`). Because GitHub Pages cannot run Vite's local `/api/tempo-fetch` dev proxy, external cross-origin fetches (such as Canvas LMS `.ics` feeds or API token requests) need either:

1. Direct CORS-enabled endpoints (when supported by the provider),
2. Manual `.ics` / `.eml` / syllabus upload in **Connections → Instant Email, Syllabus & .ics Scanner**, or
3. A small, locked-down **Cloudflare Worker proxy** (`workers/tempo-proxy/`).

## Status Note

- The Worker source, Wrangler config, and strict TypeScript check (`tsc -p workers/tempo-proxy/tsconfig.json --noEmit`) are complete in this repository.
- The Worker has **not** been deployed to Cloudflare from this session (requires your Cloudflare account & `wrangler login`).
- Gmail OAuth 2.0 requires your own Google Cloud OAuth Client ID and has not been live-authenticated with real user tokens here.

## Deploying the Hardened Cloudflare Worker Proxy

1. Install Wrangler and authenticate:
   ```bash
   cd workers/tempo-proxy
   npm install -g wrangler
   wrangler login
   ```
2. Edit [`workers/tempo-proxy/wrangler.toml`](workers/tempo-proxy/wrangler.toml):
   - `ALLOWED_ORIGINS`: Set to your exact frontend origin(s), e.g. `https://wawa-gif.github.io,http://localhost:5173`.
   - `ALLOWED_HOSTS`: Comma-separated destination allowlist, e.g. `*.instructure.com,your-school.instructure.com,calendar.google.com,outlook.office365.com`.
   - `MAX_BYTES`: Maximum response size (default `10485760` = 10 MB).
   - `RATE_LIMIT_PER_MIN`: Per-client limit per minute (default `60`).
3. Optional bearer token protection:
   ```bash
   wrangler secret put PROXY_ACCESS_TOKEN
   ```
4. Deploy:
   ```bash
   wrangler deploy
   ```
5. Paste the deployed Worker URL into **Connections → Canvas / ICS Feed → Custom Proxy URL**.

## Security Protections Included

`workers/tempo-proxy/src/index.ts` is **not** an open CORS proxy:

- HTTPS-only upstream destinations
- Blocks loopback, private RFC1918 IP ranges, `.local` / `.internal`, and cloud metadata hosts (SSRF guard)
- Manual redirect handling (up to 3 hops) re-validating every redirect target against SSRF and allowlists
- Optional `ALLOWED_HOSTS` destination allowlist & `ALLOWED_ORIGINS` origin allowlist
- Optional `PROXY_ACCESS_TOKEN` bearer check
- 15-second upstream timeout and 10 MB response size cap
- Query-string and credential redaction from error responses

## Canvas Sync & Removed/Moved Deadlines

- Moved deadlines update in place, record `previousDeadline`, and flag `hasDeadlineConflict` if any linked study session now ends after the updated due date.
- Local notes, priorities, estimated effort, subtasks, and linked sessions are always preserved.
- Items that disappear from a feed receive `externalSource.removedAt` instead of being silently deleted.

## Notifications & Reminders Scope

Tempo's reminder engine (`src/services/notifications/reminderService.ts`) supports:

- In-app deduplicated toast alerts while Tempo is open
- Optional active-tab browser `Notification` API alerts (after user grants permission)
- Configurable lead times and overnight quiet hours

Tempo does **not** claim reliable background push notifications when all browser tabs are closed, because no push subscription backend is configured.
