# Changelog

## Tempo 2.0 — Availability-First Personal Planning & Reliability (2026-12-22)

### Daily Experience (Priority 1)
- **Today 2.0 (`Now / Next / Later`)**: Replaced static summary cards with `NowNextLaterHero` (live active block or open free window until next commitment), `NeedsAttentionCard` (top 4 prioritized alerts), `AdaptiveDailyTimeline` (interactive free gaps with `What fits?`, `Protect`, and `Plan`), `WhatCanIDoModal` (deterministic duration/energy-filtered recommendations with explainable reasons), `DailyClosureModal` (`I’m done for today` optional review/carry-forward), and `Customize Today` visibility/order persistence.
- **Quick Capture 2.0**: Explicit `between X and Y` time-window parsing, ambiguous-phrase uncertainty warnings, recent Life Spaces / Projects / Durations quick-pick chips, reusable `quick_capture` templates, and inline `"Save as template"`.
- **Navigation & Friction Reduction**: Grouped desktop sidebar (**Plan / Organize / Space**), added `Plan Week` (`G W`) and `Academic Hub` (`G A`) to sidebar, mobile `More` sheet, and keyboard shortcuts, and added contextual `DropdownMenu` actions on `InboxPage` rows.

### Planning Intelligence (Priority 2)
- **Plan My Week (`src/features/plan/PlanWeekPage.tsx`)**: Split-pane workspace (`Today`, `This week`, `Next week`, `Custom`) with an honest non-double-counting **Workload Capacity Ledger**, drag-and-drop + keyboard-accessible scheduling, and inline split-plan preview.
- **Find Time & Split Scheduling**: Added Single-block vs. Split-across-days mode, preferred time of day (`any | morning | afternoon | evening`), min/max session lengths, break minutes, transparent constraint explanations, and 1-click split booking with Undo.
- **Smart Rescheduling**: Added `SmartRescheduleModal` and `buildRescheduleOptions` (Later today, Tomorrow, Next balanced slot, Split into smaller sessions, Return to Inbox without deleting parent activity).

### Academic Experience (Priority 3)
- **Academic Hub (`src/features/academic/AcademicHubPage.tsx`)**: Term manager (active/archive preserving history), course cards matched by course code, upcoming classes/assignments/exams, remaining coursework vs. 14-day study capacity, and explicit coursework-completion (not grades) display.
- **Assignment Preparation (`AssignmentPrepModal.tsx`)**: 6 editable starter templates (`assignment_prep`) with split-schedule preview before the assignment deadline, wired into `AppShell`, `ActivityInspector`, `PlanWeekPage`, `NeedsAttentionCard`, and `AcademicHubPage`.
- **Canvas Sync Hardening**: Tracks `previousDeadline`, flags `hasDeadlineConflict` when a moved deadline precedes a linked session end time, and marks disappeared feed items with `externalSource.removedAt` while preserving local notes/subtasks/sessions.
- **Enhanced Syllabus Scanner Review**: Inline editable titles/dates, uncertain-date highlighting, duplicate detection against existing activities, and per-row inclusion checkboxes before import.

### Calendar & Visual Experience (Priority 4)
- **Capacity-Based Month View**: `Events | Capacity` toggle showing available/booked time, block/deadline counts, and accessible text + color load badges (`Open`, `Light`, `Moderate`, `Busy`).
- **Horizontal Weekly Timeline**: New `Timeline` calendar tab plotting 7 horizontal day rows along a calibrated time axis with fixed, flexible, protected, clickable open gaps, deadline pins, and current-time line.

### Reliability, Infrastructure & Quality (Priority 5)
- **Dexie v3 Non-Destructive Schema**: Preserves v1 and v2; adds `academicTerms`, `courses`, `activityTemplates`, `syncOutbox`, `syncConflicts`, `deliveredReminders`, and `courseId` index on `activities`.
- **Optional Cloud Sync Architecture**: `syncOutboxService`, `conflictResolver`, `SupabaseSyncProvider`, `supabase/schema.sql` (strict RLS per `auth.uid()`), and Settings UI (`Local-only mode` default; live cloud sync requires user-supplied Supabase credentials and is **not** live-deployed).
- **Hardened Cloudflare Worker Proxy**: Added `workers/tempo-proxy/` with SSRF protection, manual redirect validation, origin/host allowlists, optional bearer token, rate limiting, 15s timeout, 10 MB cap, and secret redaction (not live-deployed).
- **Reminders & Quiet Hours**: Deduplicated foreground reminder host (`ReminderHost`) with configurable lead times, overnight quiet hours, and optional active-tab browser notifications (explicitly does not claim background push delivery).
- **Code Splitting & CI**: Route-level `React.lazy()` splitting reduced main entry chunk from `762.16 kB` (`216.76 kB` gzip) to `686.52 kB` (`204.11 kB` gzip). Added `.github/workflows/ci.yml` and gated `.github/workflows/deploy-pages.yml` on `npm run lint` (`tsc -p tsconfig.app.json --noEmit`).
- **Testing**: Added `src/tests/tempo2.test.ts` (`9/9` suites, `39/39` Vitest tests passing) and expanded `e2e/tempo.spec.ts`.

### Bug Fixes During Tempo 2.0 Verification
- Fixed missing `useActivities()` call and `cn` import in `ConnectionsPage.tsx`.
- Fixed Quick Capture parser uncertainty flag to trigger on ambiguous phrasing (`sometime`, `maybe`, `probably`, `soon`, `later`, `eventually`) even when chrono extracts a coarse date like `"next weekend"`.
- Aligned `ActivityTemplate`, `ReminderPreferences`, `CloudSyncPreferences`, `SyncOutboxEntry`, `SyncConflictRecord`, `DeliveredReminder`, `PriorityLevel`, and `CalendarBlockItem.key` usage across Tempo 2.0 modules for a clean `tsc -b` build.
- Removed unused `src/features/today/DailyReflectionPanel.tsx`.
- Added `"typeRoots": []` to `workers/tempo-proxy/tsconfig.json` for isolated type checking.

---

## Tempo 1.0 (Initial Releases)
- Local-first personal calendar & life management PWA with unified `Activity` + `ScheduledSession` model, 5 themes, Today, 7-view Calendar, `Ctrl+K` Quick Capture, Inbox, Projects, Routines, Insights, Focus Timer, Connections (Canvas `.ics`/API, Gmail OAuth, ICS feeds, syllabus scanner), GitHub Pages deployment, and 7-step Interactive Tutorial.
