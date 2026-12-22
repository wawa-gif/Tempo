# Migration Guide — Tempo 1.0 to 2.0

Tempo 2.0 upgrades the local IndexedDB database (`tempo-db`) from schema **v2 → v3** non-destructively. Existing users keep all activities, scheduled sessions, life spaces, categories, projects, milestones, recurrence rules, reflections, focus history, external connections, and preferences.

## Schema Changes (Dexie v3)

Preserves `version(1)` and `version(2)` verbatim and adds `version(3)`:

- **New index on `activities`**: `courseId`
- **New tables**:
  - `academicTerms` (`id, isActive, startDate, endDate, archivedAt`)
  - `courses` (`id, termId, spaceId, code, archivedAt`)
  - `activityTemplates` (`id, kind, name`)
  - `syncOutbox` (`id, entityType, entityId, updatedAt, syncedAt`)
  - `syncConflicts` (`id, entityType, entityId, status, detectedAt`)
  - `deliveredReminders` (`id, targetKey, deliveredAt`)

All newly added fields on existing records (`courseId`, `termId`, `dependsOnActivityIds`, `reminderMinutesBefore`, `version`, `deletedAt`, `dashboardSections`, `recentSpaceIds`, `recentProjectIds`, `recentDurations`, `reminders`, `cloudSync`, `previousDeadline`, `removedAt`, `hasDeadlineConflict`) are optional with safe defaults.

## Starter Templates

On first load after upgrade, `ensureSeeded()` inserts 8 editable starter templates (`6` assignment preparation templates and `2` quick capture templates) only if `activityTemplates` is empty. Existing user records are never modified or overwritten.

## JSON Backup Compatibility

- Tempo 2.0 exports include `academicTerms`, `courses`, and `activityTemplates`.
- Tempo 1.0 backups restore cleanly into Tempo 2.0 (missing v3 arrays default to empty).
- Sensitive credentials (`canvasToken`, `cloudSync.supabaseAnonKey`) are automatically stripped from exported JSON backups.

## Recommended Upgrade Safety

Even though migrations are non-destructive, export a JSON backup before upgrading or switching browsers via **Settings → Export JSON Backup**. Clearing browser site storage will erase local IndexedDB data.
