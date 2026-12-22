# Tempo — Engineering Tasks

## Status Summary
Phases 0–8 (Tempo 1.0) and Tempo 2.0 Priorities P0–P5 are implemented, type-checked (`tsc -b`), unit/integration-tested (**9/9 suites, 39/39 Vitest tests**), and built cleanly with route-level code splitting and PWA precaching. Live external services (Supabase cloud sync, Cloudflare Worker deployment, Gmail OAuth) are documented with setup guides and require user credentials/accounts.

## Task Log

| ID | Phase | Task | Status | Notes |
| --- | --- | --- | --- | --- |
| T-01 | 0 | Inspect workspace & create Vite/TS/PWA configs | Done | Node v24.14.0, npm 11.9.0 |
| T-02 | 0 | Install runtime & dev dependencies | Done | 524 packages installed |
| T-03 | 1 | Implement tokens, 5 themes & Radix UI primitives | Done | Matcha default + Midnight/Paper/Ocean/Lavender |
| T-04 | 1 | Implement domain types, Dexie schema, seed & sample data | Done | 10 normalized tables, `isSample` flag |
| T-05 | 1 | Implement `activityService`, Zustand stores, live hooks | Done | Single source of truth invariant |
| T-06 | 1 | Build responsive AppShell, Life Spaces, ActivityInspector | Done | Desktop sidebar + mobile bottom nav + FAB |
| T-07 | 2 | Implement recurrence, availability, overlap, workload, reschedule services | Done | Union-of-intervals calculation |
| T-08 | 2 | Build 7-view Calendar, drag/resize, Availability, Workload, Find Time | Done | Adaptive sleeping-hours collapse |
| T-09 | 3 | Build `quickCaptureParser` + `Ctrl+K` Quick Capture UI | Done | Deterministic local parsing |
| T-10 | 3 | Build Today dashboard & optional Daily Reflection | Done | Explicit free-time slots |
| T-11 | 3 | Build Inbox triage & bulk actions | Done | Energy filtering + bulk organize |
| T-12 | 4 | Build Projects (Overview, Tasks, Kanban, Timeline, Milestones) | Done | Deadline conflict detection |
| T-13 | 4 | Build Routines page & recurrence scope dialog | Done | No streak pressure |
| T-14 | 5 | Build Focus Timer, Insights, JSON Backup & ICS Import/Export | Done | Separate actual vs estimated time |
| T-15 | 5 | Build Settings page (themes, hours, protected time, data) | Done | Storage safety notice |
| T-16 | 6 | Run tsc, Vitest (20/20), PWA build, live browser QA & polish | Done | 0 console errors; Playwright spec authored (`e2e/tempo.spec.ts`) |
| T-17 | 7 | Dexie v2 migration, `externalConnections` & `incomingDeadlines`, secret-safe backup | Done | Preserves v1 backup compatibility |
| T-18 | 7 | Vite `/api/tempo-fetch` HTTPS proxy + Canvas, Gmail, ICS, Email/Syllabus connectors | Done | SSRF-guarded, zero paid AI APIs |
| T-19 | 7 | Idempotent sync engine, Connections page, source badges & cross-view links | Done | Updated with date-span diagnostics & synced items drawer |
| T-20 | 7 | Fix missing future Canvas dates (ICS `VALARM`/`VTODO`/`RRULE`, Canvas pagination, Today/Agenda/Year windows) | Done | 11 integration tests passing (31/31 total) |
| T-21 | 8 | Configure GitHub Pages Actions workflow, dynamic base path & custom CORS proxy UI | Done | Verified `/Tempo/` build & manifest |
| T-22 | 8 | Build interactive 7-step guided tour & `?` Shortcuts / Visual Legend reference | Done | Entry points in sidebar, mobile, Today & Settings |
| T-23 | 9 | P0: `AUDIT.md`, Dexie v3 migration, starter templates, `React.lazy()` code splitting | Done | Entry chunk reduced 762 kB → 686 kB |
| T-24 | 9 | P1: Today 2.0 (`Now / Next / Later`), Quick Capture 2.0, grouped sidebar, Inbox menus | Done | Keyboard-accessible alternatives everywhere |
| T-25 | 9 | P2: `PlanWeekPage` split-pane + capacity ledger, `FindTimeDrawer` split scheduling, `SmartRescheduleModal` | Done | Non-double-counting capacity math |
| T-26 | 9 | P3: `AcademicHubPage`, `AssignmentPrepModal`, Canvas conflict/removal hardening, syllabus review UI | Done | Preserves local notes & sessions |
| T-27 | 9 | P4: Capacity-based `MonthView` (`Open / Light / Moderate / Busy`), `HorizontalTimelineView` | Done | Accessible text + color load badges |
| T-28 | 9 | P5: Optional Supabase sync (`supabase/schema.sql`), `workers/tempo-proxy/`, `ReminderHost`, CI, `tempo2.test.ts` | Done | 39/39 Vitest tests; external deploys pending user creds |
