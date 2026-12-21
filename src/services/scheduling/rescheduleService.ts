import { addDays, startOfDay } from 'date-fns';
import { getDeadlineDate } from '@/lib/utils';
import type { Activity, AvailableSlot, CalendarBlockItem, UserPreferences } from '@/types/domain';
import { findAvailableTimeSlots } from './availabilityService';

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
    },
    filteredBlocks,
    preferences,
  );
}
