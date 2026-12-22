# Tempo

**Life, at your own pace.**

Tempo is a local-first, personal calendar and life management web application built around a single philosophy:

> **Time is a resource, not a container.**

Instead of forcing academic schedules, software projects, routines, and personal life into rigid grids and disconnected task lists, Tempo uses a **Unified Activity System** where tasks, events, deadlines, and routines share one source of truth—and makes available free time just as visible as commitments.

## Key Capabilities

- **Today Dashboard 2.0 (`Now / Next / Later`)** — Decision-focused daily workspace with live active block or open window until next commitment, `Needs Your Attention` (top 4 prioritized alerts), `What Can I Do Right Now?` (deterministic energy & duration recommendations), `Adaptive Daily Timeline` with free-slot actions (`What fits?`, `Protect`, `Plan`), optional `I’m done for today` closure/carry-forward, and `Customize Today` section visibility/reordering.
- **Plan My Week Workspace** — Split-pane planning view (`Today`, `This week`, `Next week`, `Custom`) pairing unscheduled Inbox/Project tasks & deadlines beside daily open windows, with a non-double-counting **Workload Capacity Ledger**, drag-and-drop + keyboard scheduling, and inline split-plan previews.
- **Universal Quick Capture 2.0 (`Ctrl+K` / `Cmd+K`)** — Local natural-language capture powered by `chrono-node` plus deterministic duration, time-window (`between X and Y`), deadline, tentative, uncertainty warnings, and recurrence parsing, recent spaces/projects/durations quick picks, and reusable templates. Zero paid AI APIs required.
- **Calendar System (8 views)** — Day, Week, **Horizontal Timeline**, Month (**Events | Capacity** mode with accessible `Open / Light / Moderate / Busy` labels), Year, Agenda, **Availability Mode** (interval unions), and **Workload Mode**, plus **Find Time** (single-block or multi-day split scheduling with constraint explanations), adaptive sleeping-hours collapse, drag-and-drop rescheduling, and duration resizing.
- **Academic Hub & Assignment Prep** — Academic terms (active/archive preserving history), course cards matched by course code, remaining coursework vs. 14-day study capacity (completion ≠ grades), and editable **Assignment Prep** templates that split work before deadlines into linked study sessions.
- **Unified Activity & Linked Sessions** — One `Activity` can have zero (Inbox), one, or multiple `ScheduledSession` records. Renaming, completing, or editing stays synced everywhere.
- **Flexible Scheduling Types** — Fixed (locked, confirmation before moving), Flexible (dashed, movable), Time Window, Deadline (flag marker, never blocks arbitrary hours), Frequency-based, Tentative (optional availability blocking), and Unscheduled.
- **Life Spaces & Projects** — Hierarchical Life Spaces & Categories, integrated Projects with Overview, Task List, Kanban Board (`dnd-kit`), Timeline, Milestones, and non-intrusive deadline conflict detection.
- **Routines & Recurrence** — Calendar `rrule` recurrence (with *this occurrence*, *this and future*, or *all* edit scopes via exceptions) and calm frequency-based routines with no guilt-based streaks.
- **Insights & Focus** — Time distribution across spaces, weekly time budgets, weekly review, neutral calendar heatmap, energy-aware task finder, and an integrated Focus Timer that records actual time separately from estimates.
- **External Connections (Gmail, Canvas & Other Apps)** — Sync deadlines from **Canvas LMS** (Calendar Feed `.ics` or API token), **Gmail** (read-only Google OAuth 2.0), **Google Calendar**, **Outlook**, **Gradescope**, **Blackboard/Moodle**, **Apple Calendar**, or any `.ics` feed—with moved-deadline conflict detection, non-destructive removed-item marking, an editable/duplicate-aware Syllabus/Email/`.eml`/`.ics` scanner, and an optional hardened Cloudflare Worker proxy (`workers/tempo-proxy/`).
- **Reminders, Optional Cloud Sync & Local-First PWA** — Deduplicated foreground reminders with quiet hours & optional active-tab browser alerts (no background push server claimed), optional Supabase cloud sync architecture (`supabase/schema.sql`, local-only default), Dexie.js **v3** schema, offline support, route-level code splitting, JSON backup/restore (credentials stripped), and RFC 5545 `.ics` import/export.

## Tech Stack

- **UI**: React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, Radix UI primitives, Lucide React, Motion
- **State & Storage**: Zustand, Dexie.js (IndexedDB), `dexie-react-hooks`
- **Scheduling & Parsing**: `date-fns`, `chrono-node`, `rrule`, `@dnd-kit/core` + `@dnd-kit/sortable`
- **PWA & Testing**: `vite-plugin-pwa`, Vitest, React Testing Library, Playwright

## Local Development

```bash
npm install
npm run dev
```

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run test:run` | Run Vitest unit & integration suites |
| `npm run build` | Typecheck and build production PWA bundle to `dist/` |
| `npm run preview` | Preview built production bundle locally |
| `npm run test:e2e` | Run Playwright end-to-end tests |

## Deploying to GitHub Pages

Tempo ships with a ready-to-use GitHub Actions workflow ([.github/workflows/deploy-pages.yml](./.github/workflows/deploy-pages.yml)) that builds and deploys to **`https://wawa-gif.github.io/Tempo/`** on every push to `main`.

1. Commit and push your changes (including `.github/workflows/deploy-pages.yml`) to `main`.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait ~1 minute for the **Deploy Tempo to GitHub Pages** workflow to finish, then visit `https://wawa-gif.github.io/Tempo/`.

### Notes for Static GitHub Pages Hosting

- **Local-first storage:** IndexedDB data is scoped to `wawa-gif.github.io` (separate from `localhost`). Use **Settings → Data & Backup → Export JSON Backup** if moving data between local and hosted Tempo.
- **Gmail OAuth:** Add `https://wawa-gif.github.io` to **Authorized JavaScript origins** in your Google Cloud OAuth 2.0 Web Client ID.
- **Canvas / External `.ics` feeds:** Because GitHub Pages is static (no `/api/tempo-fetch` middleware), browsers block cross-origin Canvas/ICS fetches directly. On GitHub Pages you can either upload a downloaded `.ics` file in **Connections → Instant Email, Syllabus & .ics Scanner**, paste emails/syllabi directly, or provide an optional **Custom CORS Proxy URL** (e.g., a small Cloudflare Worker) under **Advanced** in the Canvas / Other Apps connection dialogs.

## Data Storage & Backup Notice

Tempo stores all of your data **locally in your browser's IndexedDB**. No account, cloud server, or internet connection is required.

> Clearing your browser's site data or uninstalling the browser profile will delete local Tempo data. Use **Settings → Data & Backup → Export JSON Backup** regularly to keep a safe copy.

Optional future cloud sync can be attached via the `SyncProvider` interface in `src/services/sync/syncAdapter.ts` (for example, Supabase).

## Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) — Data model, unified activity invariants, services, and module boundaries
- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) — Color tokens, themes, typography, scheduling visual language, and motion principles
- [ROADMAP.md](./ROADMAP.md) — Phased implementation progress
- [TASKS.md](./TASKS.md) — Detailed engineering task checklist
- [CHANGELOG.md](./CHANGELOG.md) — Tempo 2.0 changes and bug fixes
- [AUDIT.md](./AUDIT.md) — Tempo 2.0 repository audit findings
- [SYNC_SETUP.md](./SYNC_SETUP.md) — Optional Supabase cloud sync & RLS setup
- [INTEGRATIONS_SETUP.md](./INTEGRATIONS_SETUP.md) — Hardened Cloudflare Worker proxy & integration notes
- [MIGRATION_GUIDE.md](./MIGRATION_GUIDE.md) — Non-destructive Dexie v2 → v3 upgrade notes
- [TESTING.md](./TESTING.md) — Verification matrix & local vs. external testing scope
