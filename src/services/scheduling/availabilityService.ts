import {
  addDays,
  addMinutes,
  differenceInMinutes,
  isAfter,
  isBefore,
  isSameDay,
  max as dateMax,
  min as dateMin,
  startOfDay,
} from 'date-fns';
import { fromDateKey, setTimeOnDate, toDateKey } from '@/lib/utils';
import type {
  Activity,
  AvailableSlot,
  CalendarBlockItem,
  ProtectedTimeBlock,
  TimeInterval,
  UserPreferences,
} from '@/types/domain';

/**
 * Computes the mathematical union of overlapping/adjacent time intervals.
 * Ensures overlapping events are NEVER double-counted when calculating availability.
 */
export function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  const valid = intervals
    .filter((i) => i.end.getTime() > i.start.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  if (valid.length === 0) return [];

  const merged: TimeInterval[] = [{ start: new Date(valid[0]!.start), end: new Date(valid[0]!.end) }];

  for (let i = 1; i < valid.length; i++) {
    const curr = valid[i]!;
    const last = merged[merged.length - 1]!;
    if (curr.start.getTime() <= last.end.getTime()) {
      if (curr.end.getTime() > last.end.getTime()) {
        last.end = new Date(curr.end);
      }
    } else {
      merged.push({ start: new Date(curr.start), end: new Date(curr.end) });
    }
  }
  return merged;
}

/**
 * Clamps intervals strictly inside [windowStart, windowEnd] and returns merged busy intervals.
 */
export function clipAndMergeIntervals(
  intervals: TimeInterval[],
  windowStart: Date,
  windowEnd: Date,
): TimeInterval[] {
  const clipped: TimeInterval[] = [];
  for (const iv of intervals) {
    const s = dateMax([iv.start, windowStart]);
    const e = dateMin([iv.end, windowEnd]);
    if (e.getTime() > s.getTime()) {
      clipped.push({ start: s, end: e });
    }
  }
  return mergeIntervals(clipped);
}

/**
 * Subtracts a set of busy intervals from a window, returning free gaps.
 */
export function subtractIntervals(
  window: TimeInterval,
  busyIntervals: TimeInterval[],
  minMinutes = 0,
): TimeInterval[] {
  const merged = clipAndMergeIntervals(busyIntervals, window.start, window.end);
  const free: TimeInterval[] = [];
  let cursor = new Date(window.start);

  for (const busy of merged) {
    if (busy.start.getTime() > cursor.getTime()) {
      const dur = differenceInMinutes(busy.start, cursor);
      if (dur >= minMinutes) {
        free.push({ start: new Date(cursor), end: new Date(busy.start) });
      }
    }
    if (busy.end.getTime() > cursor.getTime()) {
      cursor = new Date(busy.end);
    }
  }

  if (window.end.getTime() > cursor.getTime()) {
    const dur = differenceInMinutes(window.end, cursor);
    if (dur >= minMinutes) {
      free.push({ start: new Date(cursor), end: new Date(window.end) });
    }
  }

  return free;
}

export function getProtectedIntervalsForDay(
  day: Date,
  protectedTime: ProtectedTimeBlock[],
): TimeInterval[] {
  const dow = day.getDay();
  const intervals: TimeInterval[] = [];
  for (const block of protectedTime) {
    if (!block.enabled || !block.days.includes(dow)) continue;
    const start = setTimeOnDate(day, block.startTime);
    const end = setTimeOnDate(day, block.endTime);
    if (end.getTime() > start.getTime()) {
      intervals.push({ start, end });
    }
  }
  return intervals;
}

export interface DayAvailabilitySummary {
  dateKey: string;
  windowStart: Date;
  windowEnd: Date;
  planningMinutes: number;
  busyMinutes: number;
  protectedMinutes: number;
  availableMinutes: number;
  longestFreeMinutes: number;
  busyIntervals: TimeInterval[];
  protectedIntervals: TimeInterval[];
  freeSlots: AvailableSlot[];
}

export function calculateDayAvailability(params: {
  day: Date;
  blocks: CalendarBlockItem[];
  preferences: UserPreferences;
  includeTravelBuffer?: boolean;
  includeTentative?: boolean;
  minSlotMinutes?: number;
  excludeActivityId?: string;
}): DayAvailabilitySummary {
  const {
    day,
    blocks,
    preferences,
    includeTravelBuffer = false,
    includeTentative = false,
    minSlotMinutes = 15,
    excludeActivityId,
  } = params;

  const base = startOfDay(day);
  const windowStart = setTimeOnDate(base, preferences.planningHours.start);
  const windowEnd = setTimeOnDate(base, preferences.planningHours.end);
  const planningMinutes = Math.max(0, differenceInMinutes(windowEnd, windowStart));
  const buffer = includeTravelBuffer ? Math.max(0, preferences.travelBufferMinutes) : 0;

  const eventIntervals: TimeInterval[] = [];
  for (const b of blocks) {
    if (b.isAllDay || b.status === 'cancelled') continue;
    if (excludeActivityId && b.activityId === excludeActivityId) continue;
    if (b.schedulingType === 'tentative' && !includeTentative && !b.blocksAvailability) continue;
    if (!b.blocksAvailability && b.schedulingType !== 'fixed' && !includeTentative) continue;

    eventIntervals.push({
      start: addMinutes(b.start, -buffer),
      end: addMinutes(b.end, buffer),
    });
  }

  const protectedIntervals = clipAndMergeIntervals(
    getProtectedIntervalsForDay(base, preferences.protectedTime),
    windowStart,
    windowEnd,
  );
  const busyIntervals = clipAndMergeIntervals(eventIntervals, windowStart, windowEnd);
  const combinedBusy = clipAndMergeIntervals(
    [...busyIntervals, ...protectedIntervals],
    windowStart,
    windowEnd,
  );

  const busyMinutes = busyIntervals.reduce(
    (sum, iv) => sum + Math.max(0, differenceInMinutes(iv.end, iv.start)),
    0,
  );
  const protectedMinutes = protectedIntervals.reduce(
    (sum, iv) => sum + Math.max(0, differenceInMinutes(iv.end, iv.start)),
    0,
  );
  const totalOccupied = combinedBusy.reduce(
    (sum, iv) => sum + Math.max(0, differenceInMinutes(iv.end, iv.start)),
    0,
  );
  const availableMinutes = Math.max(0, planningMinutes - totalOccupied);

  const rawFree = subtractIntervals({ start: windowStart, end: windowEnd }, combinedBusy, minSlotMinutes);
  const dateKey = toDateKey(base);
  const freeSlots: AvailableSlot[] = rawFree.map((iv) => ({
    start: iv.start,
    end: iv.end,
    durationMinutes: differenceInMinutes(iv.end, iv.start),
    dateKey,
  }));

  const longestFreeMinutes = freeSlots.reduce((max, s) => Math.max(max, s.durationMinutes), 0);

  return {
    dateKey,
    windowStart,
    windowEnd,
    planningMinutes,
    busyMinutes,
    protectedMinutes,
    availableMinutes,
    longestFreeMinutes,
    busyIntervals,
    protectedIntervals,
    freeSlots,
  };
}

export interface FindTimeQuery {
  durationMinutes: number;
  startDate: Date;
  endDate: Date;
  earliestTime?: string; // HH:mm
  latestTime?: string; // HH:mm
  preferredDays?: number[]; // 0..6
  includeBuffer?: boolean;
  maxResults?: number;
  respectPastTime?: boolean;
  now?: Date;
}

/**
 * Deterministic Find Time search.
 * Never fills the entire schedule; surfaces ranked candidate free windows so the user chooses.
 */
export function findAvailableTimeSlots(
  query: FindTimeQuery,
  blocks: CalendarBlockItem[],
  preferences: UserPreferences,
): AvailableSlot[] {
  const {
    durationMinutes,
    startDate,
    endDate,
    earliestTime,
    latestTime,
    preferredDays,
    includeBuffer = true,
    maxResults = 10,
    respectPastTime = true,
    now = new Date(),
  } = query;

  const required = Math.max(15, durationMinutes);
  const results: AvailableSlot[] = [];
  let day = startOfDay(startDate);
  const lastDay = startOfDay(endDate);

  while (!isAfter(day, lastDay) && results.length < maxResults * 2) {
    if (preferredDays && preferredDays.length > 0 && !preferredDays.includes(day.getDay())) {
      day = addDays(day, 1);
      continue;
    }

    const daySummary = calculateDayAvailability({
      day,
      blocks,
      preferences,
      includeTravelBuffer: includeBuffer,
      includeTentative: false,
      minSlotMinutes: required,
    });

    const earliest = earliestTime ? setTimeOnDate(day, earliestTime) : daySummary.windowStart;
    const latest = latestTime ? setTimeOnDate(day, latestTime) : daySummary.windowEnd;

    for (const slot of daySummary.freeSlots) {
      let s = dateMax([slot.start, earliest]);
      const e = dateMin([slot.end, latest]);

      if (respectPastTime && isSameDay(day, now) && isBefore(s, now)) {
        // Round up to next quarter hour
        const mins = now.getHours() * 60 + now.getMinutes();
        const rounded = Math.ceil(mins / 15) * 15;
        s = addMinutes(startOfDay(now), rounded);
      }

      const fitMinutes = differenceInMinutes(e, s);
      if (fitMinutes >= required) {
        const candidateEnd = addMinutes(s, required);
        const isBufferRoom = fitMinutes >= required + 30;
        const startHour = s.getHours();
        // Slight preference for balanced daytime blocks rather than edge-of-day packing
        const daytimeScore = startHour >= 9 && startHour <= 17 ? 10 : 5;
        results.push({
          start: s,
          end: candidateEnd,
          durationMinutes: required,
          dateKey: toDateKey(day),
          score: daytimeScore + (isBufferRoom ? 4 : 0),
          reason: isBufferRoom
            ? `Leaves ${fitMinutes - required}m breathing room`
            : 'Exact open window',
        });
      }
    }
    day = addDays(day, 1);
  }

  return results
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, maxResults);
}

export interface ProjectConflictReport {
  hasConflict: boolean;
  remainingWorkMinutes: number;
  availableMinutesBeforeTarget: number;
  shortfallMinutes: number;
  daysLeft: number;
}

/**
 * Compares estimated remaining project workload against real available planning time before targetDate.
 */
export function detectProjectDeadlineConflict(params: {
  targetDate?: string;
  activities: Activity[];
  blocks: CalendarBlockItem[];
  preferences: UserPreferences;
  now?: Date;
}): ProjectConflictReport {
  const { targetDate, activities, blocks, preferences, now = new Date() } = params;

  const remainingWorkMinutes = activities
    .filter((a) => a.status !== 'completed' && a.status !== 'archived' && !a.archivedAt)
    .reduce((sum, a) => {
      const est = a.estimatedDuration ?? 0;
      const done = Math.min(est, a.actualDuration ?? 0);
      return sum + Math.max(0, est - done);
    }, 0);

  if (!targetDate) {
    return {
      hasConflict: false,
      remainingWorkMinutes,
      availableMinutesBeforeTarget: 0,
      shortfallMinutes: 0,
      daysLeft: 0,
    };
  }

  const end = fromDateKey(targetDate);
  const start = startOfDay(now);
  let daysLeft = 0;
  let availableMinutes = 0;

  let cursor = start;
  while (!isAfter(cursor, end) && daysLeft < 180) {
    const summary = calculateDayAvailability({
      day: cursor,
      blocks,
      preferences,
      includeTravelBuffer: false,
      includeTentative: false,
      minSlotMinutes: 15,
    });
    if (isSameDay(cursor, now)) {
      const afterNow = summary.freeSlots.reduce((acc, s) => {
        const sStart = dateMax([s.start, now]);
        return acc + Math.max(0, differenceInMinutes(s.end, sStart));
      }, 0);
      availableMinutes += afterNow;
    } else {
      availableMinutes += summary.availableMinutes;
    }
    daysLeft++;
    cursor = addDays(cursor, 1);
  }

  const shortfallMinutes = Math.max(0, remainingWorkMinutes - availableMinutes);
  return {
    hasConflict: remainingWorkMinutes > 0 && shortfallMinutes > 0,
    remainingWorkMinutes,
    availableMinutesBeforeTarget: availableMinutes,
    shortfallMinutes,
    daysLeft,
  };
}
