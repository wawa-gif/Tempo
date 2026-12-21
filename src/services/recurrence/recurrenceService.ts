import { RRule, Weekday } from 'rrule';
import {
  addDays,
  addMinutes,
  endOfDay,
  endOfWeek,
  isAfter,
  isBefore,
  isSameDay,
  parseISO,
  startOfDay,
  startOfWeek,
} from 'date-fns';
import { db } from '@/services/database/db';
import { createId, fromDateKey, setTimeOnDate, toDateKey } from '@/lib/utils';
import type {
  Activity,
  CalendarBlockItem,
  LifeSpace,
  RecurrenceEditScope,
  RecurrenceException,
  RecurrenceRule,
  ScheduledSession,
} from '@/types/domain';

const JS_DAY_TO_RRULE: Record<number, Weekday> = {
  0: RRule.SU,
  1: RRule.MO,
  2: RRule.TU,
  3: RRule.WE,
  4: RRule.TH,
  5: RRule.FR,
  6: RRule.SA,
};

function buildRRule(rule: RecurrenceRule): RRule {
  const startBase = fromDateKey(rule.startDate);
  const startTime = rule.startTime ?? '09:00';
  const dtstart = setTimeOnDate(startBase, startTime);

  const freq =
    rule.frequency === 'daily'
      ? RRule.DAILY
      : rule.frequency === 'monthly'
        ? RRule.MONTHLY
        : RRule.WEEKLY;

  const byweekday =
    rule.frequency === 'weekly' && rule.selectedDays.length > 0
      ? rule.selectedDays.map((d) => JS_DAY_TO_RRULE[d]).filter((w): w is Weekday => Boolean(w))
      : undefined;

  return new RRule({
    freq,
    interval: Math.max(1, rule.interval || 1),
    dtstart,
    byweekday,
    until: rule.endDate ? endOfDay(fromDateKey(rule.endDate)) : undefined,
    count: rule.occurrenceLimit && rule.occurrenceLimit > 0 ? rule.occurrenceLimit : undefined,
  });
}

/**
 * Expands a calendar recurrence rule strictly within [rangeStart, rangeEnd]
 * without generating unbounded future records in the database.
 */
export function expandRecurrenceOccurrences(
  rule: RecurrenceRule,
  activity: Activity,
  spaceColor: string,
  rangeStart: Date,
  rangeEnd: Date,
): CalendarBlockItem[] {
  if (rule.kind !== 'calendar') return [];
  if (activity.archivedAt || activity.status === 'archived') return [];

  const rrule = buildRRule(rule);
  const windowStart = addDays(startOfDay(rangeStart), -1);
  const windowEnd = addDays(endOfDay(rangeEnd), 1);
  const rawDates = rrule.between(windowStart, windowEnd, true);

  const exceptionMap = new Map<string, RecurrenceException>();
  for (const ex of rule.exceptions) {
    exceptionMap.set(ex.date, ex);
  }

  const items: CalendarBlockItem[] = [];
  for (const date of rawDates) {
    const dateKey = toDateKey(date);
    const exception = exceptionMap.get(dateKey);
    if (exception?.action === 'skip') continue;

    let start = setTimeOnDate(date, rule.startTime ?? '09:00');
    let end = addMinutes(start, rule.durationMinutes);
    let title = activity.title;
    let location = activity.location;
    let description = activity.description;
    let status: CalendarBlockItem['status'] =
      activity.status === 'completed' ? 'completed' : 'scheduled';

    if (exception?.action === 'modify') {
      if (exception.overrideStartTime) start = parseISO(exception.overrideStartTime);
      if (exception.overrideEndTime) end = parseISO(exception.overrideEndTime);
      if (exception.overrideTitle !== undefined) title = exception.overrideTitle;
      if (exception.overrideLocation !== undefined) location = exception.overrideLocation;
      if (exception.overrideDescription !== undefined) description = exception.overrideDescription;
    } else if (exception?.action === 'complete') {
      status = 'completed';
      if (exception.overrideStartTime) start = parseISO(exception.overrideStartTime);
      if (exception.overrideEndTime) end = parseISO(exception.overrideEndTime);
    }

    if (isAfter(start, rangeEnd) || isBefore(end, rangeStart)) continue;

    items.push({
      key: `rec_${rule.id}_${dateKey}`,
      kind: 'recurrence',
      activityId: activity.id,
      activity,
      recurrenceRuleId: rule.id,
      recurrenceInstanceDate: dateKey,
      start,
      end,
      isAllDay: Boolean(activity.isAllDay),
      isFixed: activity.schedulingType === 'fixed',
      blocksAvailability: activity.blocksAvailability !== false,
      status,
      title,
      location,
      description,
      spaceColor,
      schedulingType: activity.schedulingType,
    });
  }

  return items;
}

/**
 * Joins stored ScheduledSession rows AND expanded RecurrenceRule occurrences
 * against the live Activity & LifeSpace tables (single source of truth).
 */
export function materializeCalendarBlocks(params: {
  activities: Activity[];
  sessions: ScheduledSession[];
  rules: RecurrenceRule[];
  spaces: LifeSpace[];
  rangeStart: Date;
  rangeEnd: Date;
  spaceFilterIds?: string[];
  categoryFilterIds?: string[];
}): CalendarBlockItem[] {
  const {
    activities,
    sessions,
    rules,
    spaces,
    rangeStart,
    rangeEnd,
    spaceFilterIds = [],
    categoryFilterIds = [],
  } = params;

  const actMap = new Map<string, Activity>();
  for (const a of activities) {
    if (!a.archivedAt && a.status !== 'archived') {
      actMap.set(a.id, a);
    }
  }

  const spaceMap = new Map<string, LifeSpace>();
  for (const sp of spaces) spaceMap.set(sp.id, sp);

  const passesFilter = (act: Activity): boolean => {
    if (spaceFilterIds.length > 0 && (!act.spaceId || !spaceFilterIds.includes(act.spaceId))) {
      return false;
    }
    if (
      categoryFilterIds.length > 0 &&
      (!act.categoryId || !categoryFilterIds.includes(act.categoryId))
    ) {
      return false;
    }
    return true;
  };

  const blocks: CalendarBlockItem[] = [];

  for (const sess of sessions) {
    const act = actMap.get(sess.activityId);
    if (!act || !passesFilter(act)) continue;
    const start = parseISO(sess.startTime);
    const end = parseISO(sess.endTime);
    if (isAfter(start, rangeEnd) || isBefore(end, rangeStart)) continue;

    const spaceColor = (act.spaceId && spaceMap.get(act.spaceId)?.color) || '#728E6B';
    const status =
      act.status === 'completed' || sess.status === 'completed' ? 'completed' : sess.status;

    blocks.push({
      key: `sess_${sess.id}`,
      kind: 'session',
      activityId: act.id,
      activity: act,
      sessionId: sess.id,
      session: sess,
      start,
      end,
      isAllDay: Boolean(sess.isAllDay || act.isAllDay),
      isFixed: sess.isFixed,
      blocksAvailability: sess.blocksAvailability,
      status,
      title: act.title,
      location: act.location,
      description: sess.notes ?? act.description,
      spaceColor,
      schedulingType: act.schedulingType,
    });
  }

  for (const rule of rules) {
    const act = actMap.get(rule.activityId);
    if (!act || !passesFilter(act)) continue;
    const spaceColor = (act.spaceId && spaceMap.get(act.spaceId)?.color) || '#728E6B';
    blocks.push(...expandRecurrenceOccurrences(rule, act, spaceColor, rangeStart, rangeEnd));
  }

  blocks.sort((a, b) => a.start.getTime() - b.start.getTime());
  return blocks;
}

export function getFrequencyProgress(
  rule: RecurrenceRule,
  referenceDate: Date,
  weekStartsOn: 0 | 1 = 1,
): { completedCount: number; targetCount: number; datesInPeriod: string[] } {
  const targetCount = rule.timesPerPeriod ?? 3;
  const completed = rule.completedDates ?? [];

  if (rule.frequency === 'daily') {
    const key = toDateKey(referenceDate);
    const hit = completed.includes(key);
    return { completedCount: hit ? 1 : 0, targetCount: 1, datesInPeriod: hit ? [key] : [] };
  }

  if (rule.frequency === 'monthly') {
    const prefix = toDateKey(referenceDate).slice(0, 7);
    const hits = completed.filter((d) => d.startsWith(prefix));
    return { completedCount: hits.length, targetCount, datesInPeriod: hits };
  }

  const ws = startOfWeek(referenceDate, { weekStartsOn });
  const we = endOfWeek(referenceDate, { weekStartsOn });
  const hits = completed.filter((d) => {
    const parsed = fromDateKey(d);
    return (
      (isSameDay(parsed, ws) || isAfter(parsed, ws)) &&
      (isSameDay(parsed, we) || isBefore(parsed, we))
    );
  });
  return { completedCount: hits.length, targetCount, datesInPeriod: hits };
}

export async function logFrequencyCompletion(
  ruleId: string,
  dateKey = toDateKey(new Date()),
): Promise<boolean> {
  const rule = await db.recurrenceRules.get(ruleId);
  if (!rule) return false;
  const current = rule.completedDates ?? [];
  const exists = current.includes(dateKey);
  const next = exists ? current.filter((d) => d !== dateKey) : [...current, dateKey].sort();
  const now = new Date().toISOString();

  await db.transaction('rw', db.recurrenceRules, db.activities, async () => {
    await db.recurrenceRules.update(ruleId, {
      completedDates: next,
      updatedAt: now,
    });
    const act = await db.activities.get(rule.activityId);
    if (act) {
      const delta = rule.durationMinutes || act.estimatedDuration || 30;
      await db.activities.update(act.id, {
        actualDuration: Math.max(0, (act.actualDuration ?? 0) + (exists ? -delta : delta)),
        updatedAt: now,
      });
    }
  });
  return !exists;
}

export async function applyRecurrenceOccurrenceEdit(params: {
  ruleId: string;
  instanceDate: string; // YYYY-MM-DD
  scope: RecurrenceEditScope;
  patch: {
    start?: Date;
    end?: Date;
    title?: string;
    location?: string;
    description?: string;
    delete?: boolean;
    toggleComplete?: boolean;
  };
}): Promise<void> {
  const { ruleId, instanceDate, scope, patch } = params;
  const rule = await db.recurrenceRules.get(ruleId);
  if (!rule) return;
  const now = new Date().toISOString();

  if (scope === 'single') {
    const others = rule.exceptions.filter((e) => e.date !== instanceDate);
    const existing = rule.exceptions.find((e) => e.date === instanceDate);

    if (patch.delete) {
      await db.recurrenceRules.update(ruleId, {
        exceptions: [...others, { date: instanceDate, action: 'skip' }],
        updatedAt: now,
      });
      return;
    }

    if (patch.toggleComplete) {
      const isNowDone = existing?.action !== 'complete';
      const nextEx: RecurrenceException = isNowDone
        ? {
            ...existing,
            date: instanceDate,
            action: 'complete',
            completedAt: now,
            actualDuration: rule.durationMinutes,
          }
        : {
            ...existing,
            date: instanceDate,
            action: 'modify',
            completedAt: undefined,
          };
      await db.recurrenceRules.update(ruleId, {
        exceptions: isNowDone || existing?.overrideStartTime ? [...others, nextEx] : others,
        updatedAt: now,
      });
      return;
    }

    const updatedEx: RecurrenceException = {
      ...existing,
      date: instanceDate,
      action: 'modify',
      overrideStartTime: patch.start ? patch.start.toISOString() : existing?.overrideStartTime,
      overrideEndTime: patch.end ? patch.end.toISOString() : existing?.overrideEndTime,
      overrideTitle: patch.title ?? existing?.overrideTitle,
      overrideLocation: patch.location ?? existing?.overrideLocation,
      overrideDescription: patch.description ?? existing?.overrideDescription,
    };
    await db.recurrenceRules.update(ruleId, {
      exceptions: [...others, updatedEx],
      updatedAt: now,
    });
    return;
  }

  if (scope === 'all') {
    if (patch.delete) {
      await db.transaction('rw', db.recurrenceRules, db.activities, async () => {
        await db.recurrenceRules.delete(ruleId);
        await db.activities.delete(rule.activityId);
      });
      return;
    }

    const nextStartTime = patch.start
      ? `${String(patch.start.getHours()).padStart(2, '0')}:${String(patch.start.getMinutes()).padStart(2, '0')}`
      : rule.startTime;
    const nextDuration =
      patch.start && patch.end
        ? Math.max(15, Math.round((patch.end.getTime() - patch.start.getTime()) / 60000))
        : rule.durationMinutes;

    await db.transaction('rw', db.recurrenceRules, db.activities, async () => {
      await db.recurrenceRules.update(ruleId, {
        startTime: nextStartTime,
        durationMinutes: nextDuration,
        updatedAt: now,
      });
      const actPatch: Partial<Activity> = { updatedAt: now };
      if (patch.title !== undefined) actPatch.title = patch.title;
      if (patch.location !== undefined) actPatch.location = patch.location;
      if (patch.description !== undefined) actPatch.description = patch.description;
      if (patch.start && patch.end) actPatch.estimatedDuration = nextDuration;
      await db.activities.update(rule.activityId, actPatch);
    });
    return;
  }

  // scope === 'future': cap the existing rule the day before instanceDate, and create a new rule starting at instanceDate
  const prevEndDate = toDateKey(addDays(fromDateKey(instanceDate), -1));
  if (patch.delete) {
    await db.recurrenceRules.update(ruleId, {
      endDate: prevEndDate,
      exceptions: rule.exceptions.filter((e) => e.date < instanceDate),
      updatedAt: now,
    });
    return;
  }

  const origAct = await db.activities.get(rule.activityId);
  if (!origAct) return;
  const newActId = createId('act');
  const newRuleId = createId('rule');
  const nextStartTime = patch.start
    ? `${String(patch.start.getHours()).padStart(2, '0')}:${String(patch.start.getMinutes()).padStart(2, '0')}`
    : rule.startTime;
  const nextDuration =
    patch.start && patch.end
      ? Math.max(15, Math.round((patch.end.getTime() - patch.start.getTime()) / 60000))
      : rule.durationMinutes;

  await db.transaction('rw', db.recurrenceRules, db.activities, async () => {
    await db.recurrenceRules.update(ruleId, {
      endDate: prevEndDate,
      exceptions: rule.exceptions.filter((e) => e.date < instanceDate),
      updatedAt: now,
    });

    await db.activities.put({
      ...origAct,
      id: newActId,
      title: patch.title ?? origAct.title,
      location: patch.location ?? origAct.location,
      description: patch.description ?? origAct.description,
      estimatedDuration: nextDuration,
      recurrenceRuleId: newRuleId,
      createdAt: now,
      updatedAt: now,
    });

    await db.recurrenceRules.put({
      ...rule,
      id: newRuleId,
      activityId: newActId,
      startDate: instanceDate,
      startTime: nextStartTime,
      durationMinutes: nextDuration,
      exceptions: [],
      createdAt: now,
      updatedAt: now,
    });
  });
}

export function formatRecurrenceSummary(rule?: RecurrenceRule): string {
  if (!rule) return 'Does not repeat';
  if (rule.kind === 'frequency') {
    const unit =
      rule.frequency === 'daily' ? 'day' : rule.frequency === 'monthly' ? 'month' : 'week';
    const times = rule.timesPerPeriod ?? 1;
    return `${times}× per ${unit}`;
  }
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  if (rule.frequency === 'daily') {
    return rule.interval === 1 ? 'Every day' : `Every ${rule.interval} days`;
  }
  if (rule.frequency === 'monthly') {
    return rule.interval === 1 ? 'Every month' : `Every ${rule.interval} months`;
  }
  const days =
    rule.selectedDays.length > 0
      ? [...rule.selectedDays]
          .sort((a, b) => a - b)
          .map((d) => dayNames[d])
          .join(', ')
      : 'weekly';
  return rule.interval === 1 ? `Weekly · ${days}` : `Every ${rule.interval} wks · ${days}`;
}
