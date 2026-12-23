import { beforeEach, describe, expect, it } from 'vitest';
import { addDays, addHours, startOfDay } from 'date-fns';
import { db } from '@/services/database/db';
import { buildDefaultPreferences } from '@/services/database/seedDefaults';
import { recommendNextActions } from '@/services/scheduling/recommendationService';
import { findSplitSchedulePlan } from '@/services/scheduling/availabilityService';
import { buildRescheduleOptions } from '@/services/scheduling/rescheduleService';
import {
  markRemovedExternalItems,
  upsertDetectedItems,
} from '@/services/integrations/syncEngine';
import {
  completeActivitiesBatch,
  restoreActivitiesCompletion,
} from '@/services/activities/activityService';
import {
  enqueueSyncChange,
  listPendingOutbox,
  markOutboxSynced,
} from '@/services/sync/syncOutboxService';
import {
  detectSyncConflict,
  recordSyncConflict,
  resolveSyncConflict,
} from '@/services/sync/conflictResolver';
import {
  computeDueReminders,
  isWithinQuietHours,
} from '@/services/notifications/reminderService';
import { parseQuickCapture } from '@/services/parsing/quickCaptureParser';
import type { Activity, CalendarBlockItem, ExternalConnection, ScheduledSession } from '@/types/domain';

function makeActivity(overrides: Partial<Activity> = {}): Activity {
  const now = new Date().toISOString();
  return {
    id: overrides.id ?? 'act_1',
    title: overrides.title ?? 'Task',
    type: overrides.type ?? 'task',
    status: overrides.status ?? 'todo',
    schedulingType: overrides.schedulingType ?? 'unscheduled',
    priority: overrides.priority ?? 'none',
    subtasks: overrides.subtasks ?? [],
    actualDuration: overrides.actualDuration ?? 0,
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
    ...overrides,
  };
}

describe('Tempo 2.0 Planning Intelligence & Reliability', () => {
  beforeEach(async () => {
    await Promise.all([
      db.activities.clear(),
      db.scheduledSessions.clear(),
      db.externalConnections.clear(),
      db.incomingDeadlines.clear(),
      db.syncOutbox.clear(),
      db.syncConflicts.clear(),
      db.deliveredReminders.clear(),
      db.academicTerms.clear(),
      db.courses.clear(),
    ]);
  });

  it('scores recommended next actions deterministically and respects dependencies', () => {
    const now = new Date('2026-12-22T10:00:00');
    const blocker = makeActivity({
      id: 'act_blocker',
      title: 'Collect dataset',
      status: 'todo',
      estimatedDuration: 30,
      priority: 'medium',
    });
    const blocked = makeActivity({
      id: 'act_blocked',
      title: 'Train model',
      status: 'todo',
      estimatedDuration: 30,
      priority: 'high',
      deadline: '2026-12-22T18:00:00',
      deadlineHasTime: true,
      dependsOnActivityIds: ['act_blocker'],
    });
    const urgentReady = makeActivity({
      id: 'act_ready',
      title: 'Submit lab draft',
      status: 'todo',
      estimatedDuration: 30,
      priority: 'high',
      energyLevel: 'medium',
      deadline: '2026-12-23T12:00:00',
      deadlineHasTime: true,
    });

    const recs = recommendNextActions({
      activities: [blocker, blocked, urgentReady],
      availableMinutes: 45,
      energyFilter: 'medium',
      now,
    });

    expect(recs.some((r) => r.activity.id === 'act_blocked')).toBe(false);
    expect(recs[0]?.activity.id).toBe('act_ready');
    expect(recs[0]?.reasons.length).toBeGreaterThan(0);
  });

  it('splits large effort across days and explains unsatisfied constraints', () => {
    const prefs = buildDefaultPreferences();
    prefs.planningHours = { start: '09:00', end: '17:00' };
    prefs.protectedTime = [];
    const base = startOfDay(new Date('2026-12-22T00:00:00'));

    const plan = findSplitSchedulePlan(
      {
        durationMinutes: 360,
        startDate: base,
        endDate: addDays(base, 4),
        minSessionMinutes: 60,
        maxSessionMinutes: 120,
        allowSplit: true,
        includeBuffer: false,
        respectPastTime: false,
        now: base,
      },
      [],
      prefs,
    );

    expect(plan.satisfied).toBe(true);
    expect(plan.mode).toBe('split');
    expect(plan.totalAllocatedMinutes).toBe(360);
    expect(plan.sessions.length).toBe(3);

    // Tight block covering whole day should return honest constraint explanation
    const busyBlock: CalendarBlockItem = {
      key: 'busy_1',
      kind: 'session',
      activityId: 'act_busy',
      activity: makeActivity({ id: 'act_busy', schedulingType: 'fixed' }),
      start: new Date('2026-12-22T08:00:00'),
      end: new Date('2026-12-22T18:00:00'),
      isAllDay: false,
      isFixed: true,
      blocksAvailability: true,
      status: 'scheduled',
      title: 'All day workshop',
      spaceColor: '#728E6B',
      schedulingType: 'fixed',
    };
    const impossible = findSplitSchedulePlan(
      {
        durationMinutes: 120,
        startDate: base,
        endDate: base,
        allowSplit: false,
        includeBuffer: false,
        respectPastTime: false,
        now: base,
      },
      [busyBlock],
      prefs,
    );
    expect(impossible.satisfied).toBe(false);
    expect(impossible.explanation.toLowerCase()).toContain('no single');
  });

  it('generates safe reschedule options preserving parent activity', () => {
    const prefs = buildDefaultPreferences();
    prefs.protectedTime = [];
    const now = new Date('2026-12-22T10:00:00');
    const act = makeActivity({
      id: 'act_flex',
      title: 'Draft essay',
      schedulingType: 'flexible',
      estimatedDuration: 60,
    });

    const options = buildRescheduleOptions({
      activity: act,
      durationMinutes: 60,
      blocks: [],
      preferences: prefs,
      now,
    });

    expect(options.length).toBeGreaterThanOrEqual(2);
    expect(options.some((o) => o.id === 'inbox')).toBe(true);
    expect(options.some((o) => (o.slots?.length ?? 0) > 0)).toBe(true);
  });

  it('flags time windows and uncertain phrases in Quick Capture parser', () => {
    const win = parseQuickCapture('Exercise between 4 PM and 8 PM tomorrow');
    expect(win.schedulingType).toBe('time_window');
    expect(win.earliestStart).toBe('16:00');
    expect(win.latestEnd).toBe('20:00');

    const amb = parseQuickCapture('Meet Alex sometime next weekend');
    expect(amb.uncertain).toBe(true);
  });

  it('detects moved-deadline conflicts and marks removed external records without deleting local work', async () => {
    const now = new Date().toISOString();
    const conn: ExternalConnection = {
      id: 'conn_canvas_test',
      provider: 'canvas_api',
      name: 'Canvas',
      enabled: true,
      autoImportDeadlines: true,
      syncIntervalMinutes: 60,
      config: {},
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);

    // Initial import
    await upsertDetectedItems(conn, [
      {
        externalId: 'assign_101',
        title: 'ML Homework',
        kind: 'deadline',
        deadline: '2026-12-28T23:59:00Z',
        deadlineHasTime: true,
        confidence: 'high',
      },
    ]);
    const imported = await db.activities.where('externalKey').equals('conn_canvas_test:assign_101').first();
    expect(imported).toBeDefined();

    // Add local note + linked study session ending Dec 27
    await db.activities.update(imported!.id, { description: 'Keep my local notes!' });
    await db.scheduledSessions.put({
      id: 'sess_ml_1',
      activityId: imported!.id,
      startTime: '2026-12-27T14:00:00Z',
      endTime: '2026-12-27T16:00:00Z',
      timeZone: 'UTC',
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      createdAt: now,
      updatedAt: now,
    });

    // External deadline moves EARLIER to Dec 26 -> should flag conflict & preserve local note!
    await upsertDetectedItems(conn, [
      {
        externalId: 'assign_101',
        title: 'ML Homework',
        kind: 'deadline',
        deadline: '2026-12-26T23:59:00Z',
        deadlineHasTime: true,
        confidence: 'high',
      },
    ]);
    const updated = await db.activities.get(imported!.id);
    expect(updated?.description).toBe('Keep my local notes!');
    expect(updated?.externalSource?.previousDeadline).toBe('2026-12-28T23:59:00Z');
    expect(updated?.externalSource?.hasDeadlineConflict).toBe(true);

    // External feed drops the item -> mark removedAt, never delete local activity
    const removedCount = await markRemovedExternalItems(conn.id, new Set());
    expect(removedCount).toBe(1);
    const afterRemove = await db.activities.get(imported!.id);
    expect(afterRemove?.externalSource?.removedAt).toBeDefined();
    expect(afterRemove?.description).toBe('Keep my local notes!');
  });

  it('coalesces sync outbox, detects conflicts, and resolves winners explicitly', async () => {
    await enqueueSyncChange({
      entityType: 'activity',
      entityId: 'act_sync',
      operation: 'upsert',
      version: 1,
      payload: { id: 'act_sync', title: 'v1' },
    });
    await enqueueSyncChange({
      entityType: 'activity',
      entityId: 'act_sync',
      operation: 'upsert',
      version: 2,
      payload: { id: 'act_sync', title: 'v2' },
    });
    const pending = await listPendingOutbox();
    expect(pending).toHaveLength(1);
    expect(pending[0]?.recordVersion).toBe(2);

    await markOutboxSynced([pending[0]!.id]);
    expect(await listPendingOutbox()).toHaveLength(0);

    const check = detectSyncConflict(
      { id: 'act_sync', version: 2, updatedAt: '2026-12-22T12:00:00Z' },
      { id: 'act_sync', version: 3, updatedAt: '2026-12-22T12:05:00Z' },
      '2026-12-22T11:00:00Z',
    );
    expect(check.hasConflict).toBe(true);

    const delCheck = detectSyncConflict(
      { id: 'act_sync', version: 2, updatedAt: '2026-12-22T12:00:00Z', deletedAt: '2026-12-22T12:00:00Z' },
      { id: 'act_sync', version: 3, updatedAt: '2026-12-22T12:05:00Z' },
      '2026-12-22T11:00:00Z',
    );
    expect(delCheck.hasConflict).toBe(true);

    const conflict = await recordSyncConflict({
      entityType: 'activity',
      entityId: 'act_sync',
      localSnapshot: makeActivity({ id: 'act_sync', title: 'Local title', version: 2 }) as unknown as Record<string, unknown>,
      remoteSnapshot: makeActivity({ id: 'act_sync', title: 'Remote title', version: 3 }) as unknown as Record<string, unknown>,
      reason: 'Concurrent edit',
    });
    await resolveSyncConflict(conflict.id, 'remote');
    const resolved = await db.activities.get('act_sync');
    expect(resolved?.title).toBe('Remote title');
  });

  it('respects quiet hours and deduplicates reminder candidates', () => {
    expect(isWithinQuietHours(new Date('2026-12-22T23:30:00'), { start: '22:00', end: '07:00' })).toBe(true);
    expect(isWithinQuietHours(new Date('2026-12-22T14:00:00'), { start: '22:00', end: '07:00' })).toBe(false);

    const now = new Date('2026-12-22T10:00:00');
    const act = makeActivity({
      id: 'act_rem',
      title: 'Team standup',
      deadline: addHours(now, 4).toISOString(),
      deadlineHasTime: true,
    });
    const sess: ScheduledSession = {
      id: 'sess_rem',
      activityId: act.id,
      startTime: new Date(now.getTime() + 10 * 60_000).toISOString(),
      endTime: new Date(now.getTime() + 40 * 60_000).toISOString(),
      timeZone: 'UTC',
      status: 'scheduled',
      isFixed: true,
      blocksAvailability: true,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };
    const prefs = {
      enabled: true,
      eventLeadMinutes: 15,
      deadlineLeadHours: 24,
      browserNotifications: false,
      quietHours: { start: '22:00', end: '07:00' },
    };

    const first = computeDueReminders({
      activities: [act],
      sessions: [sess],
      reminders: prefs,
      deliveredKeys: new Set(),
      now,
    });
    expect(first).toHaveLength(2);

    const second = computeDueReminders({
      activities: [act],
      sessions: [sess],
      reminders: prefs,
      deliveredKeys: new Set(first.map((f) => f.targetKey)),
      now,
    });
    expect(second).toHaveLength(0);
  });

  it('batch-completes multiple activities and open linked sessions atomically with exact Undo', async () => {
    const now = new Date().toISOString();
    const a1 = makeActivity({ id: 'act_qc_1', title: 'Lab 1', status: 'todo', deadline: '2026-12-20' });
    const a2 = makeActivity({ id: 'act_qc_2', title: 'Lab 2', status: 'in_progress', deadline: '2026-12-21' });
    const s1: ScheduledSession = {
      id: 'sess_qc_1',
      activityId: 'act_qc_1',
      startTime: '2026-12-20T10:00:00Z',
      endTime: '2026-12-20T11:00:00Z',
      timeZone: 'UTC',
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      createdAt: now,
      updatedAt: now,
    };
    await db.activities.bulkPut([a1, a2]);
    await db.scheduledSessions.put(s1);

    const snap = await completeActivitiesBatch(['act_qc_1', 'act_qc_2']);
    expect(snap.activities).toHaveLength(2);
    expect(snap.sessions).toHaveLength(1);

    expect((await db.activities.get('act_qc_1'))?.status).toBe('completed');
    expect((await db.activities.get('act_qc_2'))?.status).toBe('completed');
    expect((await db.scheduledSessions.get('sess_qc_1'))?.status).toBe('completed');

    // Undo restores exact previous states
    await restoreActivitiesCompletion(snap);
    expect((await db.activities.get('act_qc_1'))?.status).toBe('todo');
    expect((await db.activities.get('act_qc_2'))?.status).toBe('in_progress');
    expect((await db.scheduledSessions.get('sess_qc_1'))?.status).toBe('scheduled');
  });
});
