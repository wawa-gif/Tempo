# Tempo — Engineering Tasks

## Status Summary
All Phases 0–6 implementation tasks are complete, built, tested, and verified in a live browser across desktop (`1440×900`) and mobile (`390×844`) viewports.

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
