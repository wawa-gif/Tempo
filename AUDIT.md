# Tempo 2.0 — Repository Audit

**Date:** 2026-12-22  
**Baseline:** `tsc --noEmit` exit `0` · Vitest `8/8` suites (`32/32` tests) · `vite build` exit `0` (PWA precache `13` entries, `1184.76 KiB`).

This audit documents concrete technical, UX, architectural, and reliability gaps identified before beginning Tempo 2.0 implementation.

## Findings Summary

| ID | Severity | Area | Affected Files | Issue | Proposed Fix | Priority |
| --- | --- | --- | --- | --- | --- | --- |
| A-01 | High | Today UX | `src/features/today/TodayPage.tsx` (883L) | Dashboard is card/metric heavy rather than decision-first (`Now / Next / Later`); lacks "Needs Your Attention", "What can I do right now?", "Protect this time", and "I'm done for today" closure. | Refactor into modular `NowNextLaterHero`, `NeedsAttentionCard`, `WhatCanIDoModal`, `AdaptiveDailyTimeline`, and `DailyClosureModal` with customizable/reorderable sections. | P1 |
| A-02 | High | Performance | `src/app/App.tsx` | All feature pages are statically imported, pushing the primary JS chunk to **762 kB** (`216 kB` gzip) and triggering Vite's chunk warning. | Convert secondary pages to `React.lazy()` + `<Suspense>` route-level code splitting. | P0 |
| A-03 | High | Planning | `src/features/calendar/`, `src/services/scheduling/availabilityService.ts` | No unified **Plan My Week** split-pane workspace; `FindTimeDrawer` supports contiguous slots only (no split scheduling across days) and does not explain why no schedule fits when constrained. | Add `findSplitSchedulePlan` + constraint explanations, upgrade `FindTimeDrawer` & `rescheduleService`, and build `PlanWeekPage` with drag-and-drop + keyboard scheduling. | P2 |
| A-04 | High | Academic | `src/services/integrations/syncEngine.ts`, `src/features/connections/ConnectionsPage.tsx` (1188L) | No Academic Hub (terms/courses); Canvas sync updates moved deadlines silently without warning about conflicting linked sessions; removed Canvas assignments are not flagged; no Assignment Preparation Planner; syllabus scanner imports without duplicate detection or uncertain-date review. | Add Dexie v3 `academicTerms` + `courses` + `activityTemplates`, build `AcademicHubPage` and `AssignmentPrepModal`, harden `syncEngine` for moved/removed records, and upgrade syllabus review UI. | P3 |
| A-05 | High | Prod Proxy | `vite.config.ts`, `src/services/integrations/proxyFetch.ts` | `/api/tempo-fetch` only runs in Vite dev/preview middleware; GitHub Pages is static hosting so live Canvas/ICS feeds hit browser CORS unless a user supplies a custom proxy. | Ship a hardened, allowlisted, rate-limited Cloudflare Worker template (`workers/tempo-proxy/`) with SSRF/redirect guards and deployment guide (`INTEGRATIONS_SETUP.md`). | P5 |
| A-06 | Medium | Cloud Sync | `src/services/sync/syncAdapter.ts` | `syncAdapter.ts` is currently a local-only stub with no outbox queue, record versioning, conflict detection, or optional Supabase provider. | Implement `syncOutboxService`, `conflictResolver`, `supabaseSyncProvider`, `supabase/schema.sql` (RLS), and Settings UI while keeping local-only IndexedDB primary. | P5 |
| A-07 | Medium | Quick Capture | `src/services/parsing/quickCaptureParser.ts`, `src/features/quick-capture/QuickCaptureDialog.tsx` | Missing time-window syntax (`between 4 PM and 8 PM`), explicit uncertainty flag for ambiguous inputs, recent spaces/projects/durations, and reusable activity templates. | Upgrade deterministic parser (`time_window`, `uncertain`) and add recent quick-picks + template save/apply in Quick Capture. | P1 |
| A-08 | Medium | Calendar Views | `src/features/calendar/MonthView.tsx`, `src/features/calendar/CalendarPage.tsx` | Month view only shows raw event chips (no Capacity mode); no Horizontal Weekly Timeline to compare availability across days at a glance. | Add `Events | Capacity` toggle on `MonthView` and new `HorizontalTimelineView` (`calendarView === 'timeline'`). | P4 |
| A-09 | Medium | Notifications | Missing module | No configurable in-app or active-tab reminder engine with quiet hours and deduplication. | Add `reminderService` + `deliveredReminders` table + `ReminderHost` + Settings configuration (explicitly distinguishing active-tab notifications vs background push). | P5 |
| A-10 | Medium | CI & Quality | `package.json`, `.github/workflows/deploy-pages.yml` | No PR CI workflow (`ci.yml`), no `lint` check script, and `e2e/tempo.spec.ts` only covers 2 baseline scenarios. | Add `.github/workflows/ci.yml`, `lint` check script, expand Vitest & Playwright suites covering Tempo 2.0 workflows. | P5 |
| A-11 | Low | Maintainability | `ConnectionsPage.tsx` (1188L), `ActivityInspector.tsx` (939L), `TimeGridView.tsx` (898L), `TodayPage.tsx` (883L) | Large monolithic UI files reduce readability and increase change risk. | Extract focused subcomponents cleanly during Tempo 2.0 refactors (starting with `TodayPage` decomposition). | P1–P4 |
| A-12 | Low | Navigation | `src/components/layout/DesktopSidebar.tsx` | Flat primary navigation list grows crowded when adding `Plan Week` and `Academic`. | Group sidebar nav into 3 clean editorial sections: **Plan**, **Organize**, and **Space**. | P1 |
| A-13 | Low | Accessibility | `src/features/today/`, `src/features/inbox/` | Drag-and-drop and inline actions need consistent keyboard-accessible `DropdownMenu` alternatives and mobile touch targets (`>= 44px` on key actions). | Add contextual action menus (`DropdownMenu`) on timeline/inbox/backlog rows and audit `360px`–`1440px` layouts. | P1 |

## What Already Works Well (Preserve)
- Unified `Activity` + `ScheduledSession` single-source-of-truth architecture (no duplicated task/event records).
- Interval-union availability engine (`mergeIntervals`) never double-counts overlapping events.
- 5 cohesive themes (`matcha`, `midnight`, `paper`, `ocean`, `lavender`), typography tokens, and `reducedMotion` support.
- `chrono-node` + `rrule` local parsing and recurrence exceptions (`single`, `future`, `all`).
- Dexie v1 → v2 migration, secret-safe JSON backups, RFC 5545 `.ics` import/export, interactive 7-step tutorial, and GitHub Pages automated deployment workflow.
