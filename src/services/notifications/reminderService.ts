import { differenceInMinutes, format, parseISO } from 'date-fns';
import { db } from '@/services/database/db';
import { createId, getDeadlineDate } from '@/lib/utils';
import type { Activity, ReminderPreferences, ScheduledSession, UserPreferences } from '@/types/domain';

export interface DueReminderCandidate {
  targetKey: string;
  kind: 'event' | 'deadline';
  activityId: string;
  title: string;
  body: string;
}

export function isWithinQuietHours(now: Date, quietHours?: { start: string; end: string }): boolean {
  if (!quietHours) return false;
  const [sh, sm] = quietHours.start.split(':').map(Number);
  const [eh, em] = quietHours.end.split(':').map(Number);
  const startMin = (sh ?? 22) * 60 + (sm ?? 0);
  const endMin = (eh ?? 7) * 60 + (em ?? 0);
  const curMin = now.getHours() * 60 + now.getMinutes();

  if (startMin <= endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Overnight quiet window (e.g. 22:00 – 07:00)
  return curMin >= startMin || curMin < endMin;
}

export function computeDueReminders(params: {
  activities: Activity[];
  sessions: ScheduledSession[];
  reminders: ReminderPreferences;
  deliveredKeys: Set<string>;
  now?: Date;
}): DueReminderCandidate[] {
  const { activities, sessions, reminders, deliveredKeys, now = new Date() } = params;
  if (!reminders.enabled) return [];
  if (isWithinQuietHours(now, reminders.quietHours)) return [];

  const actMap = new Map(activities.map((a) => [a.id, a]));
  const due: DueReminderCandidate[] = [];

  for (const s of sessions) {
    if (s.status !== 'scheduled' || s.isAllDay) continue;
    const act = actMap.get(s.activityId);
    if (!act || act.status === 'completed' || act.status === 'archived') continue;
    const start = parseISO(s.startTime);
    const minsUntil = differenceInMinutes(start, now);
    const lead = act.reminderMinutesBefore ?? reminders.eventLeadMinutes;
    if (minsUntil >= 0 && minsUntil <= lead) {
      const key = `event:${s.id}:${s.startTime}`;
      if (!deliveredKeys.has(key)) {
        due.push({
          targetKey: key,
          kind: 'event',
          activityId: act.id,
          title: `Up next: ${act.title}`,
          body: minsUntil <= 1 ? 'Starting right now' : `Starts in ${minsUntil} min (${format(start, 'p')})`,
        });
      }
    }
  }

  const leadMinutes = reminders.deadlineLeadHours * 60;
  for (const act of activities) {
    if (!act.deadline || act.status === 'completed' || act.status === 'archived') continue;
    const dl = getDeadlineDate(act.deadline, act.deadlineHasTime);
    if (!dl) continue;
    const minsUntil = differenceInMinutes(dl, now);
    if (minsUntil >= 0 && minsUntil <= leadMinutes) {
      const key = `deadline:${act.id}:${act.deadline}`;
      if (!deliveredKeys.has(key)) {
        const hrs = Math.round(minsUntil / 60);
        due.push({
          targetKey: key,
          kind: 'deadline',
          activityId: act.id,
          title: `Deadline approaching: ${act.title}`,
          body:
            minsUntil < 60
              ? `Due in ${Math.max(1, minsUntil)} min`
              : `Due in about ${hrs} hour${hrs === 1 ? '' : 's'}`,
        });
      }
    }
  }

  return due;
}

export async function deliverReminders(
  candidates: DueReminderCandidate[],
  preferences: UserPreferences,
  onInAppToast: (candidate: DueReminderCandidate) => void,
): Promise<number> {
  const now = new Date().toISOString();
  let count = 0;
  for (const c of candidates) {
    await db.deliveredReminders.put({
      id: createId('rem'),
      targetKey: c.targetKey,
      kind: c.kind,
      deliveredAt: now,
    });
    onInAppToast(c);

    // Active-tab browser notification ONLY when permitted (never claims background push delivery)
    if (
      preferences.reminders?.browserNotifications &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted'
    ) {
      try {
        new Notification(c.title, { body: c.body, tag: c.targetKey });
      } catch {
        // Gracefully ignore restricted notification contexts
      }
    }
    count++;
  }
  return count;
}
