import { describe, expect, it } from 'vitest';
import {
  calculateDayAvailability,
  detectProjectDeadlineConflict,
  findAvailableTimeSlots,
  mergeIntervals,
} from '@/services/scheduling/availabilityService';
import { buildDefaultPreferences } from '@/services/database/seedDefaults';
import type { Activity, CalendarBlockItem } from '@/types/domain';

function makeBlock(
  id: string,
  day: Date,
  startH: number,
  startM: number,
  endH: number,
  endM: number,
  overrides: Partial<CalendarBlockItem> = {},
): CalendarBlockItem {
  const start = new Date(day);
  start.setHours(startH, startM, 0, 0);
  const end = new Date(day);
  end.setHours(endH, endM, 0, 0);
  const act: Activity = {
    id: `act_${id}`,
    title: id,
    type: 'event',
    status: 'todo',
    schedulingType: 'fixed',
    priority: 'none',
    actualDuration: 0,
    subtasks: [],
    createdAt: start.toISOString(),
    updatedAt: start.toISOString(),
  };
  return {
    key: id,
    kind: 'session',
    activityId: act.id,
    activity: act,
    start,
    end,
    isAllDay: false,
    isFixed: true,
    blocksAvailability: true,
    status: 'scheduled',
    title: id,
    spaceColor: '#728e6b',
    schedulingType: 'fixed',
    ...overrides,
  };
}

describe('availabilityService', () => {
  const day = new Date(2026, 2, 23, 0, 0, 0, 0); // Monday
  const prefs = {
    ...buildDefaultPreferences(),
    planningHours: { start: '09:00', end: '17:00' }, // 8h = 480m
    protectedTime: [
      {
        id: 'lunch',
        label: 'Lunch',
        days: [1],
        startTime: '12:00',
        endTime: '13:00',
        enabled: true,
      },
    ],
    travelBufferMinutes: 0,
  };

  it('merges overlapping intervals without double-counting (Scenario 12)', () => {
    const blocks = [
      makeBlock('a', day, 10, 0, 12, 0),
      makeBlock('b', day, 11, 0, 12, 0), // fully overlaps 11-12
    ];
    const summary = calculateDayAvailability({
      day,
      blocks,
      preferences: prefs,
      includeTravelBuffer: false,
    });
    // Union of 10-12 and 11-12 is 120m, NOT 180m!
    expect(summary.busyMinutes).toBe(120);
    expect(summary.protectedMinutes).toBe(60); // Lunch 12-13
    expect(summary.availableMinutes).toBe(480 - 120 - 60); // 300m = 5h
  });

  it('finds open 2h slots avoiding fixed blocks and protected time (Scenario 4)', () => {
    const blocks = [
      makeBlock('morning', day, 9, 0, 11, 30),
    ];
    const slots = findAvailableTimeSlots(
      {
        durationMinutes: 120,
        startDate: day,
        endDate: day,
        includeBuffer: false,
        respectPastTime: false,
      },
      blocks,
      prefs,
    );
    expect(slots.length).toBeGreaterThan(0);
    // First valid 2h slot must start at 13:00 (after protected lunch 12-13)
    expect(slots[0]!.start.getHours()).toBe(13);
    expect(slots[0]!.end.getHours()).toBe(15);
  });

  it('detects project deadline conflict when remaining work exceeds open planning time', () => {
    const acts: Activity[] = [
      {
        id: 't1',
        title: 'Big task',
        type: 'task',
        status: 'todo',
        schedulingType: 'unscheduled',
        priority: 'high',
        estimatedDuration: 12 * 60, // 12h
        actualDuration: 0,
        subtasks: [],
        createdAt: day.toISOString(),
        updatedAt: day.toISOString(),
      },
    ];
    const report = detectProjectDeadlineConflict({
      targetDate: '2026-03-23', // same day (only 7h free after lunch)
      activities: acts,
      blocks: [],
      preferences: prefs,
      now: day,
    });
    expect(report.hasConflict).toBe(true);
    expect(report.remainingWorkMinutes).toBe(720);
    expect(report.shortfallMinutes).toBe(300); // 12h - 7h = 5h shortfall
  });

  it('mergeIntervals handles adjacent and unsorted intervals cleanly', () => {
    const s = (h: number) => new Date(2026, 2, 23, h, 0, 0, 0);
    const merged = mergeIntervals([
      { start: s(14), end: s(16) },
      { start: s(9), end: s(11) },
      { start: s(11), end: s(12) },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[0]!.start.getHours()).toBe(9);
    expect(merged[0]!.end.getHours()).toBe(12);
    expect(merged[1]!.start.getHours()).toBe(14);
  });
});
