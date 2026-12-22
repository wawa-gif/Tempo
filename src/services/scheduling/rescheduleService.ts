import { addDays, addMinutes, differenceInMinutes, isSameDay, startOfDay } from 'date-fns';
import { getDeadlineDate } from '@/lib/utils';
import type { Activity, AvailableSlot, CalendarBlockItem, UserPreferences } from '@/types/domain';
import { findAvailableTimeSlots, findSplitSchedulePlan, type SplitSchedulePlan } from './availabilityService';

export interface RescheduleOption {
  id: 'later_today' | 'tomorrow' | 'next_slot' | 'split' | 'inbox';
  label: string;
  description: string;
  slots?: AvailableSlot[];
  plan?: SplitSchedulePlan;
}

/**
 * Deterministic smart rescheduling assistant.
 * Suggests open slots respecting deadlines, fixed commitments, protected time, and planning hours.
 * Never automatically moves fixed activities or rewrites the user's schedule without confirmation.
 */
export function suggestRescheduleSlots(params: {
  activity: Activity;
  durationMinutes?: number;
  blocks: CalendarBlockItem[];
  preferences: UserPreferences;
  fromDate?: Date;
  maxResults?: number;
}): AvailableSlot[] {
  const {
    activity,
    durationMinutes,
    blocks,
    preferences,
    fromDate = new Date(),
    maxResults = 6,
  } = params;

  const duration = Math.max(15, durationMinutes ?? activity.estimatedDuration ?? 60);
  const startDate = startOfDay(fromDate);
  const deadlineDate = getDeadlineDate(activity.deadline, activity.deadlineHasTime);
  const endDate =
    deadlineDate && deadlineDate.getTime() >= startDate.getTime()
      ? startOfDay(deadlineDate)
      : addDays(startDate, 7);

  // Exclude the activity's own currently selected flexible session when looking for alternatives
  const filteredBlocks = blocks.filter(
    (b) => b.isFixed || b.activityId !== activity.id,
  );

  return findAvailableTimeSlots(
    {
      durationMinutes: duration,
      startDate,
      endDate,
      earliestTime: activity.earliestStart,
      latestTime: activity.latestEnd,
      includeBuffer: true,
      maxResults,
      respectPastTime: true,
      now: fromDate,
    },
    filteredBlocks,
    preferences,
  );
}

/**
 * Builds structured, previewable rescheduling choices:
 * Later today, Tomorrow, Next open slot, Split into smaller sessions, and Move to Inbox.
 */
export function buildRescheduleOptions(params: {
  activity: Activity;
  durationMinutes?: number;
  blocks: CalendarBlockItem[];
  preferences: UserPreferences;
  now?: Date;
}): RescheduleOption[] {
  const { activity, durationMinutes, blocks, preferences, now = new Date() } = params;
  const duration = Math.max(15, durationMinutes ?? activity.estimatedDuration ?? 60);
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  const deadlineDate = getDeadlineDate(activity.deadline, activity.deadlineHasTime);
  const horizonEnd =
    deadlineDate && deadlineDate.getTime() >= today.getTime()
      ? startOfDay(deadlineDate)
      : addDays(today, 7);

  const filteredBlocks = blocks.filter((b) => b.isFixed || b.activityId !== activity.id);

  const options: RescheduleOption[] = [];

  // 1. Later today
  const laterToday = findAvailableTimeSlots(
    {
      durationMinutes: duration,
      startDate: today,
      endDate: today,
      earliestTime: activity.earliestStart,
      latestTime: activity.latestEnd,
      includeBuffer: true,
      maxResults: 1,
      respectPastTime: true,
      now: addMinutes(now, 15),
    },
    filteredBlocks,
    preferences,
  );
  if (laterToday.length > 0) {
    options.push({
      id: 'later_today',
      label: 'Later today',
      description: 'First open window remaining today',
      slots: laterToday,
    });
  }

  // 2. Tomorrow
  const tomorrowSlots = findAvailableTimeSlots(
    {
      durationMinutes: duration,
      startDate: tomorrow,
      endDate: tomorrow,
      earliestTime: activity.earliestStart,
      latestTime: activity.latestEnd,
      includeBuffer: true,
      maxResults: 1,
      respectPastTime: false,
    },
    filteredBlocks,
    preferences,
  );
  if (tomorrowSlots.length > 0) {
    options.push({
      id: 'tomorrow',
      label: 'Tomorrow',
      description: 'Move into tomorrow’s calm opening',
      slots: tomorrowSlots,
    });
  }

  // 3. Next open slot (if different from later today)
  const nextSlots = findAvailableTimeSlots(
    {
      durationMinutes: duration,
      startDate: today,
      endDate: horizonEnd,
      earliestTime: activity.earliestStart,
      latestTime: activity.latestEnd,
      includeBuffer: true,
      maxResults: 3,
      respectPastTime: true,
      now,
    },
    filteredBlocks,
    preferences,
  );
  const distinctNext = nextSlots.find(
    (s) => !isSameDay(s.start, today) && !isSameDay(s.start, tomorrow),
  );
  if (distinctNext) {
    options.push({
      id: 'next_slot',
      label: 'Next balanced slot',
      description: distinctNext.reason || 'Next open window before deadline',
      slots: [distinctNext],
    });
  }

  // 4. Split into smaller sessions (when duration >= 90m)
  if (duration >= 90) {
    const splitPlan = findSplitSchedulePlan(
      {
        durationMinutes: duration,
        startDate: today,
        endDate: horizonEnd,
        earliestTime: activity.earliestStart,
        latestTime: activity.latestEnd,
        minSessionMinutes: 30,
        maxSessionMinutes: Math.min(90, Math.ceil(duration / 2 / 15) * 15),
        breakMinutes: 15,
        allowSplit: true,
        includeBuffer: true,
        respectPastTime: true,
        now,
      },
      filteredBlocks,
      preferences,
    );
    if (splitPlan.sessions.length > 1) {
      options.push({
        id: 'split',
        label: `Split into ${splitPlan.sessions.length} sessions`,
        description: splitPlan.explanation,
        slots: splitPlan.sessions,
        plan: splitPlan,
      });
    }
  }

  // 5. Move back to Inbox (preserves parent activity!)
  options.push({
    id: 'inbox',
    label: 'Return to Inbox',
    description: 'Removes this scheduled block while keeping the parent activity intact.',
  });

  return options;
}

export function getSessionDurationMinutes(startIso: string, endIso: string): number {
  return Math.max(15, differenceInMinutes(new Date(endIso), new Date(startIso)));
}
