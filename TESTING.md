# Testing & Verification Guide

## Verified Test Results (Tempo 2.0)

| Check | Command | Result |
| --- | --- | --- |
| App strict typecheck (`tsconfig.app.json`) | `npx tsc -p tsconfig.app.json --noEmit` | Exit `0` |
| Cloudflare Worker typecheck | `npx tsc -p workers/tempo-proxy/tsconfig.json --noEmit` | Exit `0` |
| Full project build + PWA SW | `npm run build` (`tsc -b && vite build`) | Exit `0` (`dist/sw.js`, 23 precached entries) |
| Unit & integration suite | `npm run test:run` | **9/9 test files, 39/39 tests passed** |
| GitHub Pages base-path build | `VITE_BASE_PATH=/Tempo/ npm run build` | Verified via script below |

### Unit & Integration Suites (`src/tests/`)

- `overlapLayout.test.ts` (1 test) — overlapping block layout columns
- `availabilityService.test.ts` (4 tests) — interval union, protected time, availability math
- `recurrenceService.test.ts` (2 tests) — recurring rules & exceptions
- `quickCaptureParser.test.ts` (9 tests) — natural-language dates, durations, deadlines, routines
- `databaseAndBackup.test.ts` (3 tests) — unified Activity/Session links, JSON backup/restore, ICS
- `integrations.test.ts` (11 tests) — email parser, ICS classifier, Canvas API pagination, Gmail payload, sync engine
- `tempo2.test.ts` (7 tests) — recommendation scoring & dependencies, split scheduling & constraint explanations, reschedule options, Quick Capture time windows & uncertainty flags, Canvas moved-deadline conflicts & removed-item preservation, sync outbox coalescing & conflict resolution, reminder quiet hours & deduplication
- `appUi.test.tsx` (1 test) — Quick Capture → IndexedDB → Inbox UI integration
- `tutorial.test.tsx` (1 test) — 7-step interactive tour across live routes & Shortcuts modal

### End-to-End Tests (`e2e/tempo.spec.ts`)

Playwright specs cover:
1. Quick Capture timed & unscheduled persistence across reload
2. Sample student week + Calendar Availability & Workload tabs
3. Tempo 2.0: Today decision actions (`What can I do right now?`, `I’m done for today`), Plan My Week capacity ledger, Academic Hub, Horizontal Timeline, and Capacity Month view
4. Tempo 2.0 mobile viewport (`390×844`): zero horizontal overflow & `More` sheet navigation

Run E2E locally (requires Playwright browsers installed):

```bash
npm run test:e2e
```

## What Is Tested Locally vs. Requires External Credentials

- **Tested locally**: All Dexie v3 tables, scheduling/split/reschedule math, Canvas conflict & removal handling (via IndexedDB), sync outbox & conflict resolver (via mocked state), reminder quiet hours & deduplication, lazy route chunking, PWA generation, and live browser UI QA.
- **Not live-tested against external accounts**:
  - Live Supabase cross-device sync (requires user project URL, anon key, and `supabase/schema.sql`)
  - Deployed Cloudflare Worker proxy (`workers/tempo-proxy/` requires user Cloudflare account)
  - Live Gmail OAuth 2.0 inbox fetch (requires user Google Cloud OAuth Client ID)
  - Background OS push notifications when browser tabs are closed (no push server configured)
