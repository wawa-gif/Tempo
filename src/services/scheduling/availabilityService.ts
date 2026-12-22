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

export type TimeOfDayPreference = 'any' | 'morning' | 'afternoon' | 'evening';

export interface FindTimeQuery {
  durationMinutes: number;
  startDate: Date;
  endDate: Date;
  earliestTime?: string; // HH:mm
  latestTime?: string; // HH:mm
  preferredTimeOfDay?: TimeOfDayPreference;
  preferredDays?: number[]; // 0..6
  minSessionMinutes?: number;
  maxSessionMinutes?: number;
  breakMinutes?: number;
  allowSplit?: boolean;
  includeBuffer?: boolean;
  maxResults?: number;
  respectPastTime?: boolean;
  now?: Date;
}

export interface SplitSchedulePlan {
  satisfied: boolean;
  mode: 'contiguous' | 'split' | 'partial' | 'none';
  sessions: AvailableSlot[];
  totalAllocatedMinutes: number;
  remainingMinutes: number;
  explanation: string;
}

function getEffectiveTimeBounds(
  earliestTime?: string,
  latestTime?: string,
  preferredTimeOfDay: TimeOfDayPreference = 'any',
): { earliest?: string; latest?: string } {
  const todBounds: Record<TimeOfDayPreference, { s?: string; e?: string }> = {
    any: {},
    morning: { s: '06:00', e: '12:00' },
    afternoon: { s: '12:00', e: '17:30' },
    evening: { s: '17:00', e: '22:00' },
  };
  const b = todBounds[preferredTimeOfDay];
  let earliest = earliestTime;
  let latest = latestTime;
  if (b.s && (!earliest || b.s > earliest)) earliest = b.s;
  if (b.e && (!latest || b.e < latest)) latest = b.e;
  return { earliest, latest };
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
    preferredTimeOfDay = 'any',
    preferredDays,
    includeBuffer = true,
    maxResults = 10,
    respectPastTime = true,
    now = new Date(),
  } = query;

  const bounds = getEffectiveTimeBounds(earliestTime, latestTime, preferredTimeOfDay);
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

    const earliest = bounds.earliest ? setTimeOnDate(day, bounds.earliest) : daySummary.windowStart;
    const latest = bounds.latest ? setTimeOnDate(day, bounds.latest) : daySummary.windowEnd;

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

/**
 * Splits a larger duration across multiple balanced sessions (or uses a single contiguous block
 * when one fits within `maxSessionMinutes`). Explains constraints transparently if unsatisfied.
 */
export function findSplitSchedulePlan(
  query: FindTimeQuery,
  blocks: CalendarBlockItem[],
  preferences: UserPreferences,
): SplitSchedulePlan {
  const {
    durationMinutes,
    startDate,
    endDate,
    earliestTime,
    latestTime,
    preferredTimeOfDay = 'any',
    preferredDays,
    minSessionMinutes = 30,
    maxSessionMinutes = 120,
    breakMinutes = 15,
    allowSplit = true,
    includeBuffer = true,
    respectPastTime = true,
    now = new Date(),
  } = query;

  const totalNeeded = Math.max(15, Math.round(durationMinutes));
  const minChunk = Math.max(15, minSessionMinutes);
  const maxChunk = Math.max(minChunk, maxSessionMinutes);

  // Try single contiguous fit first if it obeys maxSessionMinutes
  if (totalNeeded <= maxChunk) {
    const contiguous = findAvailableTimeSlots(
      { ...query, durationMinutes: totalNeeded, maxResults: 1 },
      blocks,
      preferences,
    );
    if (contiguous.length > 0) {
      return {
        satisfied: true,
        mode: 'contiguous',
        sessions: [contiguous[0]!],
        totalAllocatedMinutes: totalNeeded,
        remainingMinutes: 0,
        explanation: `Fits cleanly in one ${totalNeeded}m uninterrupted window.`,
      };
    }
  }

  if (!allowSplit) {
    return {
      satisfied: false,
      mode: 'none',
      sessions: [],
      totalAllocatedMinutes: 0,
      remainingMinutes: totalNeeded,
      explanation: `No single uninterrupted ${totalNeeded}m block is free in this range. Enable split scheduling or widen your dates.`,
    };
  }

  const bounds = getEffectiveTimeBounds(earliestTime, latestTime, preferredTimeOfDay);
  const sessions: AvailableSlot[] = [];
  let remaining = totalNeeded;
  let day = startOfDay(startDate);
  const lastDay = startOfDay(endDate);
  let daysChecked = 0;

  // First pass: at most 1 balanced chunk per day so work spreads calmly across the week
  const perDayUsed = new Set<string>();
  const dayGapMap = new Map<string, AvailableSlot[]>();

  while (!isAfter(day, lastDay) && daysChecked < 90) {
    daysChecked++;
    if (preferredDays && preferredDays.length > 0 && !preferredDays.includes(day.getDay())) {
      day = addDays(day, 1);
      continue;
    }

    const summary = calculateDayAvailability({
      day,
      blocks,
      preferences,
      includeTravelBuffer: includeBuffer,
      includeTentative: false,
      minSlotMinutes: minChunk,
    });
    const earliest = bounds.earliest ? setTimeOnDate(day, bounds.earliest) : summary.windowStart;
    const latest = bounds.latest ? setTimeOnDate(day, bounds.latest) : summary.windowEnd;

    const validSlots: AvailableSlot[] = [];
    for (const slot of summary.freeSlots) {
      let s = dateMax([slot.start, earliest]);
      const e = dateMin([slot.end, latest]);
      if (respectPastTime && isSameDay(day, now) && isBefore(s, now)) {
        const mins = now.getHours() * 60 + now.getMinutes();
        s = addMinutes(startOfDay(now), Math.ceil(mins / 15) * 15);
      }
      const dur = differenceInMinutes(e, s);
      if (dur >= minChunk) {
        validSlots.push({
          start: s,
          end: e,
          durationMinutes: dur,
          dateKey: toDateKey(day),
        });
      }
    }
    if (validSlots.length > 0) {
      dayGapMap.set(toDateKey(day), validSlots);
    }
    day = addDays(day, 1);
  }

  for (const [dateKey, gaps] of dayGapMap.entries()) {
    if (remaining <= 0) break;
    const gap = gaps[0]!;
    const alloc = Math.min(remaining, maxChunk, gap.durationMinutes);
    const roundedAlloc = alloc === remaining ? alloc : Math.floor(alloc / 15) * 15;
    if (roundedAlloc < minChunk && roundedAlloc < remaining) continue;
    const end = addMinutes(gap.start, roundedAlloc);
    sessions.push({
      start: gap.start,
      end,
      durationMinutes: roundedAlloc,
      dateKey,
      reason: `Balanced daily chunk (${roundedAlloc}m)`,
    });
    remaining -= roundedAlloc;
    perDayUsed.add(dateKey);
  }

  // Second pass: if still remaining, allocate extra chunks respecting breakMinutes inside gaps
  if (remaining > 0) {
    for (const [dateKey, gaps] of dayGapMap.entries()) {
      if (remaining <= 0) break;
      for (const gap of gaps) {
        if (remaining <= 0) break;
        const alreadyOnGap = sessions.filter(
          (s) =>
            s.dateKey === dateKey &&
            s.start.getTime() >= gap.start.getTime() &&
            s.end.getTime() <= gap.end.getTime(),
        );
        let cursor = gap.start;
        if (alreadyOnGap.length > 0) {
          const last = alreadyOnGap[alreadyOnGap.length - 1]!;
          cursor = addMinutes(last.end, breakMinutes);
        }
        while (remaining > 0) {
          const avail = differenceInMinutes(gap.end, cursor);
          if (avail < Math.min(minChunk, remaining)) break;
          const alloc = Math.min(remaining, maxChunk, avail);
          const end = addMinutes(cursor, alloc);
          sessions.push({
            start: cursor,
            end,
            durationMinutes: alloc,
            dateKey,
            reason: `Extra session (${breakMinutes}m break before)`,
          });
          remaining -= alloc;
          cursor = addMinutes(end, breakMinutes);
        }
      }
    }
  }

  sessions.sort((a, b) => a.start.getTime() - b.start.getTime());
  const allocated = totalNeeded - Math.max(0, remaining);

  if (sessions.length === 0) {
    return {
      satisfied: false,
      mode: 'none',
      sessions: [],
      totalAllocatedMinutes: 0,
      remainingMinutes: totalNeeded,
      explanation: `No open window of at least ${minChunk}m was found between ${toDateKey(startDate)} and ${toDateKey(endDate)}. Check protected time, time-of-day filters, or extend the deadline window.`,
    };
  }

  if (remaining > 0) {
    return {
      satisfied: false,
      mode: 'partial',
      sessions,
      totalAllocatedMinutes: allocated,
      remainingMinutes: remaining,
      explanation: `Only ${allocated}m of ${totalNeeded}m fits before ${toDateKey(endDate)} (${remaining}m short). Try lowering min session size, adjusting protected time, or extending the window.`,
    };
  }

  return {
    satisfied: true,
    mode: sessions.length === 1 ? 'contiguous' : 'split',
    sessions,
    totalAllocatedMinutes: allocated,
    remainingMinutes: 0,
    explanation: `Split across ${sessions.length} session${sessions.length === 1 ? '' : 's'} respecting breaks, buffers, and protected time.`,
  };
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
