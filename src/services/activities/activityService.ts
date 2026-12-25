import { addMinutes, differenceInMinutes, parseISO } from 'date-fns';
import { db } from '@/services/database/db';
import { createId, getDeviceTimeZone, toDateKey } from '@/lib/utils';
import type {
  Activity,
  ActivityStatus,
  ActivityType,
  EnergyLevel,
  PriorityLevel,
  RecurrenceFrequency,
  RecurrenceKind,
  RecurrenceRule,
  ScheduledSession,
  SchedulingType,
  SessionStatus,
  Subtask,
} from '@/types/domain';

export interface CreateActivityInput {
  title: string;
  description?: string;
  location?: string;
  type?: ActivityType;
  status?: ActivityStatus;
  schedulingType?: SchedulingType;
  priority?: PriorityLevel;
  spaceId?: string;
  categoryId?: string;
  projectId?: string;
  milestoneId?: string;
  estimatedDuration?: number;
  deadline?: string;
  deadlineHasTime?: boolean;
  preferredDate?: string;
  earliestStart?: string;
  latestEnd?: string;
  isAllDay?: boolean;
  energyLevel?: EnergyLevel;
  blocksAvailability?: boolean;
  subtasks?: Subtask[];
}

export interface CreateSessionInput {
  activityId: string;
  startTime: Date | string;
  endTime: Date | string;
  timeZone?: string;
  isFixed?: boolean;
  blocksAvailability?: boolean;
  isAllDay?: boolean;
  notes?: string;
  recurrenceInstanceDate?: string;
}

export async function createActivity(input: CreateActivityInput): Promise<Activity> {
  const now = new Date().toISOString();
  const schedulingType: SchedulingType =
    input.schedulingType ?? (input.deadline ? 'deadline' : 'unscheduled');
  const activity: Activity = {
    id: createId('act'),
    title: input.title.trim() || 'Untitled',
    description: input.description,
    location: input.location,
    type: input.type ?? (schedulingType === 'deadline' ? 'deadline' : 'task'),
    status: input.status ?? (schedulingType === 'unscheduled' ? 'backlog' : 'todo'),
    schedulingType,
    priority: input.priority ?? 'none',
    spaceId: input.spaceId,
    categoryId: input.categoryId,
    projectId: input.projectId,
    milestoneId: input.milestoneId,
    estimatedDuration: input.estimatedDuration,
    actualDuration: 0,
    deadline: input.deadline,
    deadlineHasTime: input.deadlineHasTime,
    preferredDate: input.preferredDate,
    earliestStart: input.earliestStart,
    latestEnd: input.latestEnd,
    isAllDay: input.isAllDay,
    energyLevel: input.energyLevel,
    blocksAvailability: input.blocksAvailability ?? schedulingType !== 'tentative',
    subtasks: input.subtasks ?? [],
    createdAt: now,
    updatedAt: now,
  };
  await db.activities.put(activity);
  return activity;
}

export async function updateActivity(
  id: string,
  patch: Partial<Omit<Activity, 'id' | 'createdAt'>>,
): Promise<void> {
  const existing = await db.activities.get(id);
  if (!existing) return;
  const now = new Date().toISOString();
  const updates: Partial<Activity> = { ...patch, updatedAt: now };
  if (patch.status === 'completed' && !existing.completedAt) {
    updates.completedAt = now;
  } else if (patch.status && patch.status !== 'completed') {
    updates.completedAt = undefined;
  }
  await db.activities.update(id, updates);

  // Sync isFixed/blocksAvailability defaults on linked sessions if schedulingType explicitly changed
  if (patch.schedulingType && patch.schedulingType !== existing.schedulingType) {
    const linked = await db.scheduledSessions.where('activityId').equals(id).toArray();
    for (const s of linked) {
      if (patch.schedulingType === 'fixed') {
        await db.scheduledSessions.update(s.id, {
          isFixed: true,
          blocksAvailability: true,
          updatedAt: now,
        });
      } else if (patch.schedulingType === 'flexible') {
        await db.scheduledSessions.update(s.id, {
          isFixed: false,
          blocksAvailability: true,
          updatedAt: now,
        });
      } else if (patch.schedulingType === 'tentative') {
        await db.scheduledSessions.update(s.id, {
          isFixed: false,
          blocksAvailability: patch.blocksAvailability ?? false,
          updatedAt: now,
        });
      }
    }
  }
}

export async function toggleActivityComplete(id: string): Promise<boolean> {
  const existing = await db.activities.get(id);
  if (!existing) return false;
  const isNowCompleted = existing.status !== 'completed';
  const now = new Date().toISOString();
  await db.activities.update(id, {
    status: isNowCompleted ? 'completed' : 'todo',
    completedAt: isNowCompleted ? now : undefined,
    updatedAt: now,
  });
  return isNowCompleted;
}

export interface BatchCompletionSnapshot {
  activities: { id: string; status: ActivityStatus; completedAt?: string }[];
  sessions: { id: string; status: SessionStatus }[];
}

/**
 * Atomically marks multiple activities and any open linked sessions as completed.
 * Returns a reversible snapshot so 1-click Undo restores exact prior statuses.
 */
export async function completeActivitiesBatch(
  activityIds: string[],
): Promise<BatchCompletionSnapshot> {
  const uniqueIds = Array.from(new Set(activityIds));
  const snapshot: BatchCompletionSnapshot = { activities: [], sessions: [] };
  if (uniqueIds.length === 0) return snapshot;

  const now = new Date().toISOString();

  await db.transaction('rw', [db.activities, db.scheduledSessions], async () => {
    for (const id of uniqueIds) {
      const act = await db.activities.get(id);
      if (!act || act.status === 'completed' || act.status === 'archived') continue;

      snapshot.activities.push({
        id: act.id,
        status: act.status,
        completedAt: act.completedAt,
      });
      await db.activities.update(act.id, {
        status: 'completed',
        completedAt: now,
        updatedAt: now,
      });

      const linked = await db.scheduledSessions.where('activityId').equals(act.id).toArray();
      for (const s of linked) {
        if (s.status === 'scheduled' || s.status === 'in_progress' || s.status === 'missed') {
          snapshot.sessions.push({ id: s.id, status: s.status });
          await db.scheduledSessions.update(s.id, {
            status: 'completed',
            updatedAt: now,
          });
        }
      }
    }
  });

  return snapshot;
}

export async function restoreActivitiesCompletion(
  snapshot: BatchCompletionSnapshot,
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.activities, db.scheduledSessions], async () => {
    for (const a of snapshot.activities) {
      await db.activities.update(a.id, {
        status: a.status,
        completedAt: a.completedAt,
        updatedAt: now,
      });
    }
    for (const s of snapshot.sessions) {
      await db.scheduledSessions.update(s.id, {
        status: s.status,
        updatedAt: now,
      });
    }
  });
}

export type DailyBoardColumn = 'todo' | 'in_progress' | 'completed';

export interface DailyBoardTransitionSnapshot {
  activityId: string;
  previousStatus: ActivityStatus;
  previousCompletedAt?: string;
  sessions: { id: string; status: SessionStatus }[];
}

/**
 * Atomically transitions an activity across the Daily Task Board columns
 * (`todo`, `in_progress`, `completed`) and keeps any linked sessions scheduled
 * on `dateKey` coherent. Returns a reversible snapshot for 1-click Undo.
 */
export async function setDailyBoardTaskStatus(
  activityId: string,
  targetColumn: DailyBoardColumn,
  dateKey: string,
): Promise<DailyBoardTransitionSnapshot | null> {
  const now = new Date().toISOString();
  let snapshot: DailyBoardTransitionSnapshot | null = null;

  await db.transaction('rw', [db.activities, db.scheduledSessions], async () => {
    const act = await db.activities.get(activityId);
    if (!act) return;

    const linked = await db.scheduledSessions.where('activityId').equals(activityId).toArray();
    const daySessions = linked.filter((s) => toDateKey(parseISO(s.startTime)) === dateKey);

    const pendingSessionUpdates: { id: string; previous: SessionStatus; next: SessionStatus }[] = [];
    for (const s of daySessions) {
      if (
        targetColumn === 'completed' &&
        (s.status === 'scheduled' || s.status === 'in_progress' || s.status === 'missed')
      ) {
        pendingSessionUpdates.push({ id: s.id, previous: s.status, next: 'completed' });
      } else if (
        targetColumn === 'in_progress' &&
        (s.status === 'scheduled' || s.status === 'completed' || s.status === 'missed')
      ) {
        pendingSessionUpdates.push({ id: s.id, previous: s.status, next: 'in_progress' });
      } else if (
        targetColumn === 'todo' &&
        (s.status === 'in_progress' || s.status === 'completed')
      ) {
        pendingSessionUpdates.push({ id: s.id, previous: s.status, next: 'scheduled' });
      }
    }

    if (act.status === targetColumn && pendingSessionUpdates.length === 0) {
      return;
    }

    snapshot = {
      activityId,
      previousStatus: act.status,
      previousCompletedAt: act.completedAt,
      sessions: pendingSessionUpdates.map((u) => ({ id: u.id, status: u.previous })),
    };

    if (act.status !== targetColumn) {
      await db.activities.update(activityId, {
        status: targetColumn,
        completedAt: targetColumn === 'completed' ? now : undefined,
        updatedAt: now,
      });
    }

    for (const u of pendingSessionUpdates) {
      await db.scheduledSessions.update(u.id, {
        status: u.next,
        updatedAt: now,
      });
    }
  });

  return snapshot;
}

export async function restoreDailyBoardTaskStatus(
  snapshot: DailyBoardTransitionSnapshot,
): Promise<void> {
  const now = new Date().toISOString();
  await db.transaction('rw', [db.activities, db.scheduledSessions], async () => {
    await db.activities.update(snapshot.activityId, {
      status: snapshot.previousStatus,
      completedAt: snapshot.previousCompletedAt,
      updatedAt: now,
    });
    for (const s of snapshot.sessions) {
      await db.scheduledSessions.update(s.id, {
        status: s.status,
        updatedAt: now,
      });
    }
  });
}

export async function createScheduledSession(input: CreateSessionInput): Promise<ScheduledSession> {
  const activity = await db.activities.get(input.activityId);
  const now = new Date().toISOString();
  const startIso = typeof input.startTime === 'string' ? input.startTime : input.startTime.toISOString();
  const endIso = typeof input.endTime === 'string' ? input.endTime : input.endTime.toISOString();

  const session: ScheduledSession = {
    id: createId('sess'),
    activityId: input.activityId,
    startTime: startIso,
    endTime: endIso,
    timeZone: input.timeZone ?? getDeviceTimeZone(),
    status: 'scheduled',
    isFixed: input.isFixed ?? activity?.schedulingType === 'fixed',
    blocksAvailability:
      input.blocksAvailability ??
      (activity?.schedulingType === 'tentative' ? Boolean(activity.blocksAvailability) : true),
    isAllDay: input.isAllDay ?? false,
    notes: input.notes,
    recurrenceInstanceDate: input.recurrenceInstanceDate,
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', db.scheduledSessions, db.activities, async () => {
    await db.scheduledSessions.put(session);
    if (activity && activity.schedulingType === 'unscheduled') {
      await db.activities.update(activity.id, {
        schedulingType: session.isFixed ? 'fixed' : 'flexible',
        status: activity.status === 'backlog' ? 'todo' : activity.status,
        updatedAt: now,
      });
    }
  });

  return session;
}

export async function updateScheduledSession(
  id: string,
  patch: Partial<Omit<ScheduledSession, 'id' | 'activityId' | 'createdAt'>>,
): Promise<void> {
  await db.scheduledSessions.update(id, {
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * Completes a single session, recording actual duration onto the session AND parent activity
 * WITHOUT automatically marking the entire parent activity complete.
 */
export async function toggleSessionComplete(sessionId: string): Promise<boolean> {
  const session = await db.scheduledSessions.get(sessionId);
  if (!session) return false;
  const now = new Date().toISOString();
  const isNowCompleted = session.status !== 'completed';
  const plannedMinutes = Math.max(
    1,
    differenceInMinutes(parseISO(session.endTime), parseISO(session.startTime)),
  );
  const delta = session.actualDuration ?? plannedMinutes;

  await db.transaction('rw', db.scheduledSessions, db.activities, async () => {
    await db.scheduledSessions.update(sessionId, {
      status: isNowCompleted ? 'completed' : 'scheduled',
      actualDuration: isNowCompleted ? delta : session.actualDuration,
      updatedAt: now,
    });
    const act = await db.activities.get(session.activityId);
    if (act) {
      const nextActual = Math.max(
        0,
        (act.actualDuration ?? 0) + (isNowCompleted ? delta : -delta),
      );
      await db.activities.update(act.id, {
        actualDuration: nextActual,
        updatedAt: now,
      });
    }
  });

  return isNowCompleted;
}

export async function deleteScheduledSession(sessionId: string): Promise<ScheduledSession | undefined> {
  const existing = await db.scheduledSessions.get(sessionId);
  if (!existing) return undefined;
  await db.scheduledSessions.delete(sessionId);
  return existing;
}

export async function restoreScheduledSession(session: ScheduledSession): Promise<void> {
  await db.scheduledSessions.put(session);
}

export async function moveScheduledSession(
  sessionId: string,
  newStart: Date,
  newEnd?: Date,
): Promise<ScheduledSession | undefined> {
  const existing = await db.scheduledSessions.get(sessionId);
  if (!existing) return undefined;
  const oldDur = Math.max(
    15,
    differenceInMinutes(parseISO(existing.endTime), parseISO(existing.startTime)),
  );
  const computedEnd = newEnd ?? addMinutes(newStart, oldDur);
  await db.scheduledSessions.update(sessionId, {
    startTime: newStart.toISOString(),
    endTime: computedEnd.toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return existing;
}

export async function duplicateActivity(id: string): Promise<Activity | undefined> {
  const existing = await db.activities.get(id);
  if (!existing) return undefined;
  const now = new Date().toISOString();
  const copy: Activity = {
    ...existing,
    id: createId('act'),
    title: `${existing.title} (copy)`,
    status: existing.status === 'completed' ? 'todo' : existing.status,
    actualDuration: 0,
    completedAt: undefined,
    recurrenceRuleId: undefined,
    subtasks: existing.subtasks.map((s) => ({ ...s, id: createId('st'), completed: false })),
    isSample: false,
    createdAt: now,
    updatedAt: now,
  };
  await db.activities.put(copy);
  return copy;
}

export async function archiveActivity(id: string): Promise<Activity | undefined> {
  const existing = await db.activities.get(id);
  if (!existing) return undefined;
  const now = new Date().toISOString();
  await db.activities.update(id, {
    status: 'archived',
    archivedAt: now,
    updatedAt: now,
  });
  return existing;
}

export async function restoreActivitySnapshot(
  activity: Activity,
  sessions: ScheduledSession[] = [],
  rule?: RecurrenceRule,
): Promise<void> {
  await db.transaction(
    'rw',
    db.activities,
    db.scheduledSessions,
    db.recurrenceRules,
    async () => {
      await db.activities.put(activity);
      if (sessions.length > 0) await db.scheduledSessions.bulkPut(sessions);
      if (rule) await db.recurrenceRules.put(rule);
    },
  );
}

export async function deleteActivityPermanently(id: string): Promise<{
  activity?: Activity;
  sessions: ScheduledSession[];
  rule?: RecurrenceRule;
}> {
  const activity = await db.activities.get(id);
  const sessions = await db.scheduledSessions.where('activityId').equals(id).toArray();
  const rule = activity?.recurrenceRuleId
    ? await db.recurrenceRules.get(activity.recurrenceRuleId)
    : undefined;

  await db.transaction(
    'rw',
    db.activities,
    db.scheduledSessions,
    db.recurrenceRules,
    db.dailyReflections,
    async () => {
      await db.activities.delete(id);
      await db.scheduledSessions.where('activityId').equals(id).delete();
      if (rule) await db.recurrenceRules.delete(rule.id);

      const reflections = await db.dailyReflections.toArray();
      for (const ref of reflections) {
        if (
          ref.priorityActivityIds.includes(id) ||
          ref.tomorrowPriorityIds.includes(id)
        ) {
          await db.dailyReflections.update(ref.id, {
            priorityActivityIds: ref.priorityActivityIds.filter((pid) => pid !== id),
            tomorrowPriorityIds: ref.tomorrowPriorityIds.filter((pid) => pid !== id),
            updatedAt: new Date().toISOString(),
          });
        }
      }
    },
  );

  return { activity, sessions, rule };
}

export async function createActivityWithRecurrence(
  input: CreateActivityInput,
  ruleInput: {
    kind: RecurrenceKind;
    frequency: RecurrenceFrequency;
    interval: number;
    selectedDays: number[];
    timesPerPeriod?: number;
    startDate: string;
    startTime?: string;
    durationMinutes: number;
    endDate?: string;
    occurrenceLimit?: number;
  },
): Promise<{ activity: Activity; rule: RecurrenceRule }> {
  const now = new Date().toISOString();
  const actId = createId('act');
  const ruleId = createId('rule');

  const activity: Activity = {
    id: actId,
    title: input.title.trim() || 'Routine',
    description: input.description,
    location: input.location,
    type: input.type ?? 'routine',
    status: 'todo',
    schedulingType: ruleInput.kind === 'frequency' ? 'frequency' : input.schedulingType ?? 'fixed',
    priority: input.priority ?? 'none',
    spaceId: input.spaceId,
    categoryId: input.categoryId,
    projectId: input.projectId,
    estimatedDuration: ruleInput.durationMinutes,
    actualDuration: 0,
    energyLevel: input.energyLevel,
    recurrenceRuleId: ruleId,
    blocksAvailability: ruleInput.kind === 'calendar',
    subtasks: [],
    createdAt: now,
    updatedAt: now,
  };

  const rule: RecurrenceRule = {
    id: ruleId,
    activityId: actId,
    kind: ruleInput.kind,
    frequency: ruleInput.frequency,
    interval: Math.max(1, ruleInput.interval),
    selectedDays: ruleInput.selectedDays,
    timesPerPeriod: ruleInput.timesPerPeriod,
    startDate: ruleInput.startDate || toDateKey(new Date()),
    startTime: ruleInput.startTime,
    durationMinutes: Math.max(5, ruleInput.durationMinutes),
    endDate: ruleInput.endDate,
    occurrenceLimit: ruleInput.occurrenceLimit,
    exceptions: [],
    completedDates: [],
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction('rw', db.activities, db.recurrenceRules, async () => {
    await db.activities.put(activity);
    await db.recurrenceRules.put(rule);
  });

  return { activity, rule };
}

export async function toggleDailyPriority(dateKey: string, activityId: string): Promise<'added' | 'removed' | 'limit'> {
  const now = new Date().toISOString();
  const existing = await db.dailyReflections.get(dateKey);
  const currentIds = existing?.priorityActivityIds ?? [];
  if (currentIds.includes(activityId)) {
    const next = currentIds.filter((id) => id !== activityId);
    await db.dailyReflections.put({
      id: dateKey,
      date: dateKey,
      notes: existing?.notes ?? '',
      priorityActivityIds: next,
      tomorrowPriorityIds: existing?.tomorrowPriorityIds ?? [],
      mood: existing?.mood,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
    return 'removed';
  }
  if (currentIds.length >= 3) {
    return 'limit';
  }
  await db.dailyReflections.put({
    id: dateKey,
    date: dateKey,
    notes: existing?.notes ?? '',
    priorityActivityIds: [...currentIds, activityId],
    tomorrowPriorityIds: existing?.tomorrowPriorityIds ?? [],
    mood: existing?.mood,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  });
  return 'added';
}

export async function addSubtask(activityId: string, title: string): Promise<void> {
  const act = await db.activities.get(activityId);
  if (!act || !title.trim()) return;
  await updateActivity(activityId, {
    subtasks: [...act.subtasks, { id: createId('st'), title: title.trim(), completed: false }],
  });
}

export async function toggleSubtask(activityId: string, subtaskId: string): Promise<void> {
  const act = await db.activities.get(activityId);
  if (!act) return;
  await updateActivity(activityId, {
    subtasks: act.subtasks.map((s) =>
      s.id === subtaskId ? { ...s, completed: !s.completed } : s,
    ),
  });
}

export async function deleteSubtask(activityId: string, subtaskId: string): Promise<void> {
  const act = await db.activities.get(activityId);
  if (!act) return;
  await updateActivity(activityId, {
    subtasks: act.subtasks.filter((s) => s.id !== subtaskId),
  });
}
