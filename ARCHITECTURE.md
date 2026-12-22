# Tempo — Architecture

## 1. Core Architectural Philosophy

Tempo is a **local-first, modular, feature-based web application** where business logic lives in pure TypeScript services under `src/services/` and UI views live under `src/features/`.

### Single Source of Truth: Unified Activity System

Most calendars separate "Tasks" and "Events", causing duplicates when time-blocking. Tempo models both through a single `Activity` entity linked to zero, one, or multiple `ScheduledSession` records:

- **`Activity`** owns identity and intent: `title`, `description`, `type`, `status`, `schedulingType`, `priority`, `spaceId`, `categoryId`, `projectId`, `milestoneId`, `estimatedDuration`, `actualDuration`, `deadline`, `energyLevel`, `subtasks`, `recurrenceRuleId`.
- **`ScheduledSession`** owns only *when* a chunk of an activity happens: `activityId`, `startTime`, `endTime`, `timeZone`, `actualDuration`, `status`, `isFixed`, `blocksAvailability`, `recurrenceInstanceDate`, `notes`.
- **Invariant:** `ScheduledSession` never duplicates `title`, `spaceId`, or `projectId` as authoritative fields. All views join sessions with the live `activities` map in real time via Dexie `useLiveQuery`.

This guarantees:
1. Renaming an activity immediately updates every linked calendar block and timeline row.
2. Moving a session never duplicates the parent activity.
3. Deleting a session preserves the parent activity (it can remain scheduled elsewhere or return to Inbox).
4. Completing one session logs progress without prematurely completing a multi-session activity.
5. Completing an activity propagates across Today, Calendar, Inbox, Projects, and Insights.

## 2. Database Schema (Dexie.js / IndexedDB v3)

Database name: `tempo-db` (`src/services/database/db.ts`). Preserves `version(1)` and `version(2)` non-destructively and adds `version(3)`:

| Table | Indexes | Purpose |
| --- | --- | --- |
| `activities` | `id, type, status, schedulingType, priority, spaceId, categoryId, projectId, milestoneId, courseId, deadline, preferredDate, recurrenceRuleId, externalKey, archivedAt, createdAt` | Unified intent records (tasks, events, deadlines, routines, reminders, personal plans) |
| `scheduledSessions` | `id, activityId, startTime, endTime, status, recurrenceInstanceDate` | Concrete time blocks linked to `activities` |
| `lifeSpaces` | `id, sortOrder, archivedAt` | Top-level organizational layers (not isolated calendars) |
| `categories` | `id, spaceId, parentCategoryId` | Nested subcategories inside Life Spaces |
| `projects` | `id, spaceId, status, targetDate` | Long-term projects linking tasks, milestones, and sessions |
| `milestones` | `id, projectId, targetDate, status` | Checkpoints inside a project |
| `recurrenceRules` | `id, activityId, kind` | `rrule` schedules and frequency-based routines with `exceptions` |
| `userPreferences` | `id` (`'default'`) | Themes, hours, protected time, buffer, time zone, density, dashboard sections, reminders, cloud sync config |
| `dailyReflections` | `id` (`YYYY-MM-DD`), `date` | Reflection notes & up to 3 `priorityActivityIds` |
| `focusSessions` | `id, activityId, startedAt` | Actual recorded focus timer sessions |
| `externalConnections` | `id, provider, enabled, lastSyncedAt` | Canvas LMS, Gmail, Google Calendar, Outlook, ICS feed connections (v2) |
| `incomingDeadlines` | `id, connectionId, externalKey, status, detectedAt` | Pending/imported/dismissed external items for deduplication & review (v2) |
| `academicTerms` | `id, isActive, startDate, endDate, archivedAt` | Active & archived academic semesters/terms (v3) |
| `courses` | `id, termId, spaceId, code, archivedAt` | Courses linked to Academic Life Space & Canvas course codes (v3) |
| `activityTemplates` | `id, kind, name` | Editable Quick Capture & Assignment Prep templates (v3) |
| `syncOutbox` | `id, entityType, entityId, updatedAt, syncedAt` | Queued local mutations for optional cloud sync (v3) |
| `syncConflicts` | `id, entityType, entityId, status, detectedAt` | Concurrent edit & delete-vs-edit conflict records (v3) |
| `deliveredReminders` | `id, targetKey, deliveredAt` | Deduplication ledger for foreground reminders (v3) |

### Date & Time Representation

- **Date-only values** (e.g., `startDate`, `targetDate`, `DailyReflection.date`, `recurrenceInstanceDate`): stored as local ISO date strings `YYYY-MM-DD`.
- **Date-only deadlines**: stored with `deadlineHasTime: false` and `YYYY-MM-DD` (or midnight local), never plotted as arbitrary blocking hours.
- **Timed timestamps** (`ScheduledSession.startTime`, `endTime`, `deadline` when `deadlineHasTime: true`): stored as ISO-8601 strings (`new Date().toISOString()`), displayed in the user's configured time zone (defaulting to the browser's `Intl.DateTimeFormat().resolvedOptions().timeZone`).
- **Recurring local clock times**: stored on `RecurrenceRule` as `startDate` (`YYYY-MM-DD`) + `startTime` (`HH:mm`) + `durationMinutes` so occurrences stay pinned to the intended local clock time across DST boundaries.

## 3. Core Services

| Service | Path | Responsibility |
| --- | --- | --- |
| Activity CRUD & Undo | `src/services/activities/activityService.ts` | Atomic Dexie transactions for activities, sessions, subtasks, completion, duplication, archive/delete snapshots |
| Quick Capture Parser | `src/services/parsing/quickCaptureParser.ts` | `chrono-node` + deterministic regex parser for duration, deadline keywords, tentative phrasing, and recurrence |
| Recurrence Engine | `src/services/recurrence/recurrenceService.ts` | Expands `RecurrenceRule` within `[rangeStart, rangeEnd]`, supports `single`/`future`/`all` edits using exceptions |
| Availability Engine | `src/services/scheduling/availabilityService.ts` | Merges overlapping busy intervals (interval union — zero double-counting), subtracts protected time & buffers, powers Availability view, Find Time, and Project Deadline Conflict Detection |
| Overlap Layout | `src/services/scheduling/overlapLayout.ts` | Sweep-line connected-component column packer for concurrent sessions in Day/Week grids |
| Workload Engine | `src/services/scheduling/workloadService.ts` | Aggregates committed scheduled hours, estimated unscheduled workload, and free capacity per day and Life Space |
| Smart Rescheduling | `src/services/scheduling/rescheduleService.ts` | Deterministic alternative slot finder respecting deadlines, fixed blocks, protected time, and planning hours |
| Backup & Restore | `src/services/export/backupService.ts` | Versioned JSON schema export, validation, and safe transactional import |
| ICS Import/Export | `src/services/export/icsService.ts` | RFC 5545 `.ics` serializer and parser for interoperability with external calendars |
| External Integrations | `src/services/integrations/` | `proxyFetch.ts` (uses Vite `/api/tempo-fetch` HTTPS proxy), `icsConnector.ts`, `canvasApiConnector.ts`, `emailDeadlineParser.ts`, `gmailConnector.ts` (read-only OAuth), `syncEngine.ts` (idempotent `externalKey` upsert + background auto-sync) |
| Recommendation Engine | `src/services/scheduling/recommendationService.ts` | Deterministic, dependency-aware `What Can I Do Right Now?` ranking with explainable reasons |
| Split Scheduling | `src/services/scheduling/availabilityService.ts` | `findSplitSchedulePlan` balances large durations across days respecting breaks, buffers, protected time, and time-of-day |
| Sync & Conflicts | `src/services/sync/` | `LocalOnlySyncProvider` default, optional `SupabaseSyncProvider`, `syncOutboxService`, and version/timestamp `conflictResolver` |
| Reminders | `src/services/notifications/reminderService.ts` | Foreground-only lead-time evaluator with overnight quiet hours and `deliveredReminders` deduplication |
| Production Proxy Worker | `workers/tempo-proxy/` | Hardened Cloudflare Worker (HTTPS-only, SSRF guard, manual redirect checks, origin/host allowlists, rate limiting, secret redaction) |

## 4. State Management Boundaries

- **Server/DB state**: Dexie `useLiveQuery` hooks in `src/hooks/useLiveData.ts` reactively update every mounted component on any local DB mutation.
- **Ephemeral UI state**: Zustand (`src/stores/uiStore.ts`) tracks active page, calendar view/date, selected Life Space filters, inspector target, quick capture dialog/prefill, Find Time drawer, and mobile sheet states.
- **Focus Timer state**: Zustand (`src/stores/focusStore.ts`) manages active timer ticks and persists finished/cancelled sessions to `focusSessions` + `activities.actualDuration`.
- **Undo Stack**: Zustand (`src/stores/undoStore.ts`) stores reversible mutation closures paired with non-intrusive toast notifications.

## 5. Folder Layout

```text
src/
  app/            App shell, keyboard shortcuts, theme sync, PWA prompt
  components/
    ui/           Radix-based Tempo primitives
    layout/       Desktop sidebar, mobile nav, top header, contextual inspector
    shared/       Scheduling badges, space pills, empty states, undo toast
  features/
    today/        Today dashboard & optional daily reflection
    calendar/     7 calendar views, drag/resize grid, Find Time, recurrence scope
    activities/   Unified activity inspector, linked sessions, smart reschedule
    quick-capture/ Ctrl+K natural-language capture modal/sheet
    inbox/        Frictionless unscheduled capture & triage
    projects/     Projects list, overview, tasks, Kanban, timeline, milestones
    life-spaces/  Sidebar Life Spaces filter & management modal
    routines/     Recurring & frequency-based routines
    insights/     Time distribution, budgets, weekly review, heatmap, energy finder
    focus/        Integrated focus timer bar
    settings/     Themes, planning hours, protected time, backup, ICS, sample data
  hooks/          useLiveData, useKeyboardShortcuts, useMediaQuery
  services/       database, activities, parsing, recurrence, scheduling, export, sync
  stores/         uiStore, focusStore, undoStore
  styles/         tokens.css, themes.css, index.css
  types/          domain.ts
  tests/          Vitest setup & unit/integration suites
e2e/              Playwright end-to-end specs
```

## 6. Technical Risks & Mitigations

- **IndexedDB storage eviction**: Mitigated by explicit backup notice in Settings and one-click JSON export/restore.
- **Browser compatibility for `rrule` & `chrono-node`**: Verified through Vite production builds and unit tests with deterministic reference dates.
- **Overlapping session double-counting**: Prevented by `mergeIntervals()` union logic inside `availabilityService.ts` before subtracting from planning hours.
- **Unbounded recurrence expansion**: Prevented by expanding occurrences strictly over the visible `[rangeStart, rangeEnd]` window and storing edits as targeted exceptions.
