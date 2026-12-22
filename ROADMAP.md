# Tempo — Development Roadmap

Status legend: `[x]` Complete & Verified · `[~]` In Progress · `[ ]` Pending

## Phase 0 — Project Initialization & Core Docs
- [x] Scaffold Vite + React 19 + TypeScript strict workspace
- [x] Install dependencies (`dexie`, `zustand`, `chrono-node`, `rrule`, `date-fns`, `@dnd-kit`, `motion`, Radix UI, Vitest, Playwright)
- [x] Configure Tailwind v4, `vite-plugin-pwa` (manifest, icons, `sw.js` + `registerSW`), Vitest, Playwright
- [x] Author `README.md`, `ARCHITECTURE.md`, `DESIGN_SYSTEM.md`, `ROADMAP.md`, `TASKS.md`

## Phase 1 — Foundation
- [x] Semantic tokens & 5 themes (`matcha`, `midnight`, `paper`, `ocean`, `lavender`) + custom accent override
- [x] Accessible UI primitives (`src/components/ui/`)
- [x] Domain types, Dexie v1 database schema (10 tables), defaults, optional student sample data
- [x] Unified `activityService` CRUD + undo support
- [x] Responsive `AppShell` (collapsible desktop sidebar + Life Spaces, mobile bottom nav + FAB, contextual inspector panel)
- [x] Unified `ActivityInspector`

## Phase 2 — Scheduling Engine & Calendar Experience
- [x] `recurrenceService` (RRULE expansion, frequency routines, `single`/`future`/`all` edits)
- [x] `availabilityService` (interval union, protected time, travel buffer, Find Time, project deadline conflict check)
- [x] `overlapLayout`, `workloadService`, `rescheduleService`
- [x] Unit tests for availability, overlap, recurrence, rescheduling
- [x] Calendar views: Day, Week, Month, Year, Agenda, Availability, Workload
- [x] Drag-and-drop rescheduling, resize, click/drag create, adaptive sleeping-hours collapse, Inbox drag tray, Find Time drawer

## Phase 3 — Daily Experience
- [x] `quickCaptureParser` (`chrono-node` + deterministic rules) + unit tests
- [x] Global Quick Capture dialog (`Ctrl+K` / `Cmd+K`) with live preview & inline editing
- [x] Today dashboard (Overview, Up Next, Daily Priorities, Timeline with free-time slots, Deadlines, Active Projects, optional Daily Reflection)
- [x] Inbox page (quick capture, filters, energy matching, multi-select bulk actions, inline scheduling)

## Phase 4 — Project Management & Routines
- [x] Projects list & Project Detail page (Overview, Task List, Kanban Board, Timeline, Milestones)
- [x] Deadline conflict detection banner
- [x] Routines page (calendar recurring + frequency-based routines, calm dot tracker, exception viewer)

## Phase 5 — Insights, Focus Timer, Settings & Backup
- [x] Focus Timer bar linked to Activity (persists actual time separately)
- [x] Insights page (Time Distribution, Weekly Budgets, Weekly Review, Life Heatmap, Energy-Aware Finder)
- [x] JSON Backup/Restore + RFC 5545 `.ics` Import/Export + unit tests
- [x] Settings page (Themes, Accent, Density, Hours, Protected Time, Life Spaces & Categories, Data controls)

## Phase 6 — Polish, Accessibility, Testing & Verification
- [x] Keyboard shortcuts (`Ctrl+K`, `G` navigation, `Ctrl+Z`, `Esc`, `T`, `F`)
- [x] Strict TypeScript check (`tsc --noEmit` & `tsc -b` — 0 errors)
- [x] Full Vitest suite (6 suites / 20 tests passing, including React Testing Library UI integration test)
- [x] Production PWA build (`dist/sw.js`, `dist/workbox-*.js`, `dist/manifest.webmanifest`, 13 precached entries)
- [x] Live browser visual & interactive verification on desktop (`1440×900`) and mobile (`390×844`) — 0 console errors
- [x] Visual polish fixes applied (Midnight contrast & button accent, Today greeting spacing, Calendar `6:00 AM` clipping & gutter wrapping, narrow overlapping block truncation, Workload Life Space percentage denominator, Project card title layout, mobile Calendar tablist scrollbar)
- [~] Playwright E2E spec authored at `e2e/tempo.spec.ts` (not executed separately via CLI; acceptance scenarios exercised live in browser)

## Phase 7 — External Connections (Gmail, Canvas & Other Apps)
- [x] Dexie v2 schema migration (`externalConnections`, `incomingDeadlines`, `activities.externalKey`) + secret-safe JSON backup
- [x] Local Vite HTTPS CORS proxy middleware (`/api/tempo-fetch`) with private-IP/SSRF blocking
- [x] Canvas LMS connector (`.ics` feed + REST API token with connection test)
- [x] Gmail read-only OAuth 2.0 connector (`gmail.readonly`) with local deadline extraction
- [x] Universal ICS connector (Google Calendar, Outlook, Gradescope, Blackboard/Moodle, Apple Calendar, Todoist)
- [x] Instant Email / Syllabus / `.eml` / `.ics` scanner (zero setup)
- [x] Idempotent sync engine (deduplication, in-place updates, dismissed-item memory, pending review queue, background auto-sync)
- [x] Connections UI + source badges & clickable links in Today, Agenda, and Activity Inspector
- [x] Integration tests (`src/tests/integrations.test.ts`, 11/11 passing; 31/31 total tests passing)
- [x] Full-term Canvas & ICS fix: `VALARM`/`VTODO`/`RRULE` ICS parsing, paginated Canvas API without `bucket=upcoming`, unblocked future deadlines in Today/Agenda/Year, sync date-span diagnostics & Canvas `.ics` rolling-window tip

## Phase 8 — GitHub Pages & Interactive User Tutorial
- [x] GitHub Pages Actions workflow (`.github/workflows/deploy-pages.yml`), dynamic `VITE_BASE_PATH`, relative icon paths, static host proxy handling, and optional custom CORS proxy input
- [x] Interactive 7-step live walkthrough tour & `?` Shortcuts / Visual Legend reference (`src/features/tutorial/`) wired into sidebar, mobile More menu, Today header/welcome banner, and Settings
- [x] Tutorial integration tests (`src/tests/tutorial.test.tsx`)

## Phase 9 — Tempo 2.0 (Availability-First Planning & Reliability)
- [x] P0: `AUDIT.md`, Dexie v3 non-destructive schema migration, starter templates, route-level `React.lazy()` code splitting
- [x] P1: Today 2.0 (`Now / Next / Later`, `Needs Your Attention`, `What Can I Do Right Now?`, `DailyClosureModal`, `AdaptiveDailyTimeline`, `Customize Today`), Quick Capture 2.0, grouped sidebar (`Plan / Organize / Space`), Inbox contextual menus
- [x] P2: `PlanWeekPage` split-pane workspace with non-double-counting capacity ledger, upgraded `FindTimeDrawer` (split scheduling + constraint explanations), `SmartRescheduleModal`
- [x] P3: `AcademicHubPage` (terms & courses), `AssignmentPrepModal`, Canvas moved-deadline conflict detection & removed-item preservation, enhanced editable syllabus review UI
- [x] P4: Capacity-based `MonthView` (`Events | Capacity`), `HorizontalTimelineView` (`Timeline` tab)
- [x] P5: Optional Supabase sync architecture (`supabase/schema.sql`, outbox, conflict resolver), hardened Cloudflare Worker proxy (`workers/tempo-proxy/`), foreground reminders & quiet hours, `.github/workflows/ci.yml`, `src/tests/tempo2.test.ts` (39/39 Vitest tests passing), expanded `e2e/tempo.spec.ts`
- [ ] Optional live external deployments (requires user accounts/credentials): Supabase live sync project, Cloudflare Worker deployment, Google Cloud Gmail OAuth client ID
