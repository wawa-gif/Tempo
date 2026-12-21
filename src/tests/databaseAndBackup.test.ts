import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/services/database/db';
import {
  createActivity,
  createScheduledSession,
  deleteScheduledSession,
  toggleSessionComplete,
  updateActivity,
} from '@/services/activities/activityService';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { exportTempoBackup, restoreTempoBackup } from '@/services/export/backupService';
import { parseIcsText, serializeToIcs } from '@/services/export/icsService';

describe('database, unified activity model, backup & ICS', () => {
  beforeEach(async () => {
    await Promise.all([
      db.activities.clear(),
      db.scheduledSessions.clear(),
      db.lifeSpaces.clear(),
      db.categories.clear(),
      db.projects.clear(),
      db.milestones.clear(),
      db.recurrenceRules.clear(),
      db.userPreferences.clear(),
      db.dailyReflections.clear(),
      db.focusSessions.clear(),
    ]);
  });

  it('links 3 sessions to 1 parent activity; renaming updates all; completing 1 does not finish parent (Scenario 3)', async () => {
    const act = await createActivity({
      title: 'Finish portfolio website',
      estimatedDuration: 360,
      schedulingType: 'flexible',
    });

    const s1 = await createScheduledSession({
      activityId: act.id,
      startTime: new Date(2026, 2, 23, 14, 0),
      endTime: new Date(2026, 2, 23, 16, 0),
    });
    await createScheduledSession({
      activityId: act.id,
      startTime: new Date(2026, 2, 25, 13, 0),
      endTime: new Date(2026, 2, 25, 15, 0),
    });
    await createScheduledSession({
      activityId: act.id,
      startTime: new Date(2026, 2, 27, 15, 0),
      endTime: new Date(2026, 2, 27, 17, 0),
    });

    // Rename parent
    await updateActivity(act.id, { title: 'Launch portfolio v2' });

    const blocks = materializeCalendarBlocks({
      activities: await db.activities.toArray(),
      sessions: await db.scheduledSessions.toArray(),
      rules: [],
      spaces: [],
      rangeStart: new Date(2026, 2, 22),
      rangeEnd: new Date(2026, 2, 28),
    });
    expect(blocks).toHaveLength(3);
    expect(blocks.every((b) => b.title === 'Launch portfolio v2')).toBe(true);

    // Complete one session
    await toggleSessionComplete(s1.id);
    const reloaded = (await db.activities.get(act.id))!;
    expect(reloaded.status).not.toBe('completed');
    expect(reloaded.actualDuration).toBe(120);

    // Deleting a session keeps parent activity
    await deleteScheduledSession(s1.id);
    expect(await db.activities.get(act.id)).toBeDefined();
    expect(await db.scheduledSessions.where('activityId').equals(act.id).count()).toBe(2);
  });

  it('round-trips JSON backup and restore cleanly', async () => {
    const act = await createActivity({ title: 'Study physics', estimatedDuration: 90 });
    await createScheduledSession({
      activityId: act.id,
      startTime: new Date(2026, 2, 24, 10, 0),
      endTime: new Date(2026, 2, 24, 11, 30),
    });

    const backup = await exportTempoBackup();
    await db.activities.clear();
    await db.scheduledSessions.clear();

    const stats = await restoreTempoBackup(backup, 'replace');
    expect(stats.activities).toBe(1);
    expect(stats.sessions).toBe(1);
    expect((await db.activities.get(act.id))?.title).toBe('Study physics');
  });

  it('serializes and parses RFC 5545 ICS events', async () => {
    const act = await createActivity({ title: 'Advisor Meeting', location: 'Room 302' });
    const sess = await createScheduledSession({
      activityId: act.id,
      startTime: new Date('2026-03-24T14:00:00.000Z'),
      endTime: new Date('2026-03-24T15:00:00.000Z'),
    });

    const ics = serializeToIcs([act], [sess]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Advisor Meeting');
    const parsed = parseIcsText(ics);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]!.summary).toBe('Advisor Meeting');
    expect(parsed[0]!.location).toBe('Room 302');
  });
});
