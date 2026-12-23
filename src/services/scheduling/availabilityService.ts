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
import {
  fromDateKey,
  minutesToHHMM,
  setTimeOnDate,
  toDateKey,
  toMinutesFromMidnight,
} from '@/lib/utils';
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
  windowStartOverride?: Date;
  windowEndOverride?: Date;
}): DayAvailabilitySummary {
  const {
    day,
    blocks,
    preferences,
    includeTravelBuffer = false,
    includeTentative = false,
    minSlotMinutes = 15,
    excludeActivityId,
    windowStartOverride,
    windowEndOverride,
  } = params;

  const base = startOfDay(day);
  const windowStart = windowStartOverride ?? setTimeOnDate(base, preferences.planningHours.start);
  const windowEnd = windowEndOverride ?? setTimeOnDate(base, preferences.planningHours.end);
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

export const TIME_OF_DAY_RANGES: Record<
  Exclude<TimeOfDayPreference, 'any'>,
  { start: string; end: string; label: string }
> = {
  morning: { start: '07:00', end: '12:00', label: 'Morning' },
  afternoon: { start: '12:00', end: '17:30', label: 'Afternoon' },
  evening: { start: '17:00', end: '22:00', label: 'Evening' },
};

function getEffectiveTimeBounds(
  earliestTime?: string,
  latestTime?: string,
  preferredTimeOfDay: TimeOfDayPreference = 'any',
): { earliest?: string; latest?: string } {
  let earliestMin = earliestTime ? toMinutesFromMidnight(earliestTime) : undefined;
  let latestMin = latestTime ? toMinutesFromMidnight(latestTime) : undefined;

  if (preferredTimeOfDay !== 'any') {
    const range = TIME_OF_DAY_RANGES[preferredTimeOfDay];
    const rStart = toMinutesFromMidnight(range.start);
    const rEnd = toMinutesFromMidnight(range.end);
    earliestMin = earliestMin === undefined ? rStart : Math.max(earliestMin, rStart);
    latestMin = latestMin === undefined ? rEnd : Math.min(latestMin, rEnd);
  }

  return {
    earliest: earliestMin !== undefined ? minutesToHHMM(earliestMin) : undefined,
    latest: latestMin !== undefined ? minutesToHHMM(latestMin) : undefined,
  };
}

function roundUpToQuarterHour(date: Date): Date {
  const mins = date.getHours() * 60 + date.getMinutes();
  const rounded = Math.ceil(mins / 15) * 15;
  return addMinutes(startOfDay(date), rounded);
}

/**
 * Deterministic Find Time search.
 * Never fills the entire schedule; surfaces balanced, well-spaced candidate free windows
 * across Morning, Afternoon, and Evening so suggestions aren't pinned to 7:00 AM.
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
  if (
    bounds.earliest &&
    bounds.latest &&
    toMinutesFromMidnight(bounds.earliest) >= toMinutesFromMidnight(bounds.latest)
  ) {
    return [];
  }

  const required = Math.max(15, durationMinutes);
  const results: AvailableSlot[] = [];
  let day = startOfDay(startDate);
  const lastDay = startOfDay(endDate);
  let daysScanned = 0;

  while (!isAfter(day, lastDay) && daysScanned < 90) {
    daysScanned++;
    if (preferredDays && preferredDays.length > 0 && !preferredDays.includes(day.getDay())) {
      day = addDays(day, 1);
      continue;
    }

    const planStart = setTimeOnDate(day, preferences.planningHours.start);
    const planEnd = setTimeOnDate(day, preferences.planningHours.end);
    const earliest = bounds.earliest ? setTimeOnDate(day, bounds.earliest) : planStart;
    const latest = bounds.latest ? setTimeOnDate(day, bounds.latest) : planEnd;

    // Expand calculation window when explicit bounds or time-of-day reach outside planningHours
    const daySummary = calculateDayAvailability({
      day,
      blocks,
      preferences,
      includeTravelBuffer: includeBuffer,
      includeTentative: false,
      minSlotMinutes: required,
      windowStartOverride: dateMin([planStart, earliest]),
      windowEndOverride: dateMax([planEnd, latest]),
    });

    const dayCandidates: AvailableSlot[] = [];

    for (const slot of daySummary.freeSlots) {
      let s = dateMax([slot.start, earliest]);
      const e = dateMin([slot.end, latest]);

      if (respectPastTime && isSameDay(day, now) && isBefore(s, now)) {
        s = roundUpToQuarterHour(now);
      }

      const fitMinutes = differenceInMinutes(e, s);
      if (fitMinutes < required) continue;

      const latestStart = addMinutes(e, -required);
      const startsToConsider: Date[] = [];
      const addUniqueStart = (candidate: Date) => {
        if (candidate.getTime() < s.getTime() || candidate.getTime() > latestStart.getTime()) {
          return;
        }
        const tooClose = startsToConsider.some(
          (existing) => Math.abs(differenceInMinutes(candidate, existing)) < Math.max(60, Math.min(required, 90)),
        );
        if (!tooClose) startsToConsider.push(candidate);
      };

      if (preferredTimeOfDay === 'any') {
        // Offer balanced anchors across Morning / Afternoon / Evening if they fit cleanly
        const anchors = ['09:30', '13:30', '17:30'].map((t) => setTimeOnDate(day, t));
        for (const anchor of anchors) {
          addUniqueStart(anchor);
        }
        // Always include gap start if it is already daytime (>= 09:00) or if no anchor fit
        if (s.getHours() >= 9 || startsToConsider.length === 0) {
          addUniqueStart(s);
        }
      } else {
        // Requested a specific period: offer gap start + a well-spaced mid-period anchor
        addUniqueStart(s);
        const mid = addMinutes(
          s,
          Math.floor(differenceInMinutes(latestStart, s) / 2 / 15) * 15,
        );
        addUniqueStart(mid);
      }

      for (const candidateStart of startsToConsider) {
        const candidateEnd = addMinutes(candidateStart, required);
        const slackMinutes = fitMinutes - required;
        const startHour = candidateStart.getHours();
        let daytimeScore = 5;
        if (startHour >= 9 && startHour < 18) daytimeScore = 14;
        else if (startHour >= 18 && startHour < 21) daytimeScore = 11;
        else if (startHour === 8) daytimeScore = 8;

        const breathingScore = slackMinutes >= 60 ? 4 : slackMinutes >= 30 ? 3 : 0;
        const exactEdgeBonus = candidateStart.getTime() === s.getTime() && startHour >= 9 ? 1 : 0;

        dayCandidates.push({
          start: candidateStart,
          end: candidateEnd,
          durationMinutes: required,
          dateKey: toDateKey(day),
          score: daytimeScore + breathingScore + exactEdgeBonus,
          reason:
            slackMinutes >= 30
              ? `Leaves ${slackMinutes}m breathing room`
              : 'Exact open window',
        });
      }
    }

    const perDayCap = preferredTimeOfDay === 'any' ? 3 : 2;
    const pickedForDay = dayCandidates
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || a.start.getTime() - b.start.getTime())
      .slice(0, perDayCap)
      .sort((a, b) => a.start.getTime() - b.start.getTime());

    results.push(...pickedForDay);
    if (results.length >= maxResults) break;
    day = addDays(day, 1);
  }

  return results
    .sort(
      (a, b) =>
        a.dateKey.localeCompare(b.dateKey) ||
        a.start.getTime() - b.start.getTime(),
    )
    .slice(0, maxResults);
}

/**
 * Explains transparently why Find Time returned 0 matching single windows.
 */
export function diagnoseNoSlotsReason(
  query: FindTimeQuery,
  blocks: CalendarBlockItem[],
  preferences: UserPreferences,
): string {
  const {
    durationMinutes,
    startDate,
    endDate,
    earliestTime,
    latestTime,
    preferredTimeOfDay = 'any',
    preferredDays,
    includeBuffer = true,
    respectPastTime = true,
    now = new Date(),
  } = query;

  const bounds = getEffectiveTimeBounds(earliestTime, latestTime, preferredTimeOfDay);
  if (
    bounds.earliest &&
    bounds.latest &&
    toMinutesFromMidnight(bounds.earliest) >= toMinutesFromMidnight(bounds.latest)
  ) {
    return `Your Earliest start (${bounds.earliest}) and Latest end (${bounds.latest}) do not overlap${preferredTimeOfDay !== 'any' ? ` with ${TIME_OF_DAY_RANGES[preferredTimeOfDay].label}` : ''}. Click “Any” or widen the time range.`;
  }

  const required = Math.max(15, durationMinutes);
  let checkedDays = 0;
  let hadBusyOverlap = false;
  let hadProtectedOverlap = false;
  let hadBufferBlock = false;
  let pastTodayOnly = false;

  let day = startOfDay(startDate);
  const lastDay = startOfDay(endDate);
  while (!isAfter(day, lastDay) && checkedDays < 31) {
    if (preferredDays && preferredDays.length > 0 && !preferredDays.includes(day.getDay())) {
      day = addDays(day, 1);
      continue;
    }
    checkedDays++;
    const planStart = setTimeOnDate(day, preferences.planningHours.start);
    const planEnd = setTimeOnDate(day, preferences.planningHours.end);
    const earliest = bounds.earliest ? setTimeOnDate(day, bounds.earliest) : planStart;
    const latest = bounds.latest ? setTimeOnDate(day, bounds.latest) : planEnd;
    const windowSpan = differenceInMinutes(latest, earliest);
    if (windowSpan < required) {
      day = addDays(day, 1);
      continue;
    }

    if (respectPastTime && isSameDay(day, now) && isBefore(latest, addMinutes(now, required))) {
      pastTodayOnly = true;
    }

    const withBuffer = calculateDayAvailability({
      day,
      blocks,
      preferences,
      includeTravelBuffer: includeBuffer,
      includeTentative: false,
      minSlotMinutes: required,
      windowStartOverride: dateMin([planStart, earliest]),
      windowEndOverride: dateMax([planEnd, latest]),
    });

    if (
      withBuffer.protectedIntervals.some(
        (iv) => iv.start.getTime() < latest.getTime() && iv.end.getTime() > earliest.getTime(),
      )
    ) {
      hadProtectedOverlap = true;
    }
    if (
      withBuffer.busyIntervals.some(
        (iv) => iv.start.getTime() < latest.getTime() && iv.end.getTime() > earliest.getTime(),
      )
    ) {
      hadBusyOverlap = true;
    }

    if (includeBuffer) {
      const noBuffer = calculateDayAvailability({
        day,
        blocks,
        preferences,
        includeTravelBuffer: false,
        includeTentative: false,
        minSlotMinutes: required,
        windowStartOverride: dateMin([planStart, earliest]),
        windowEndOverride: dateMax([planEnd, latest]),
      });
      if (
        noBuffer.freeSlots.some((s) => {
          const cs = dateMax([s.start, earliest]);
          const ce = dateMin([s.end, latest]);
          return differenceInMinutes(ce, cs) >= required;
        })
      ) {
        hadBufferBlock = true;
      }
    }
    day = addDays(day, 1);
  }

  if (checkedDays === 0) {
    return 'No matching weekdays fall inside your selected date range.';
  }
  if (hadBufferBlock) {
    return `Travel & prep buffers (${preferences.travelBufferMinutes}m) are squeezing out a full ${required}m gap. Try turning buffers off or switching to split scheduling.`;
  }
  if (hadProtectedOverlap && hadBusyOverlap) {
    return `Existing commitments and Protected Personal Time cover this window. Review protected hours in Settings, widen the time range, or try split scheduling.`;
  }
  if (hadProtectedOverlap) {
    return `Protected Personal Time (such as Rest & wind-down) overlaps this ${preferredTimeOfDay !== 'any' ? `${preferredTimeOfDay} ` : ''}window. Adjust Protected Time in Settings or pick another time of day.`;
  }
  if (hadBusyOverlap) {
    return `Scheduled events fill every ${required}m gap in this window. Try split scheduling or widening your dates.`;
  }
  if (pastTodayOnly) {
    return `Today’s remaining window has already passed. Extend “Until date” to include tomorrow.`;
  }
  return `No single open ${required}m window was found in this range. Try widening your dates or enabling split scheduling.`;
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

    const planStart = setTimeOnDate(day, preferences.planningHours.start);
    const planEnd = setTimeOnDate(day, preferences.planningHours.end);
    const earliest = bounds.earliest ? setTimeOnDate(day, bounds.earliest) : planStart;
    const latest = bounds.latest ? setTimeOnDate(day, bounds.latest) : planEnd;

    const summary = calculateDayAvailability({
      day,
      blocks,
      preferences,
      includeTravelBuffer: includeBuffer,
      includeTentative: false,
      minSlotMinutes: minChunk,
      windowStartOverride: dateMin([planStart, earliest]),
      windowEndOverride: dateMax([planEnd, latest]),
    });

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
