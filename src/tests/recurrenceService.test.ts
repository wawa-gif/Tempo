import { describe, expect, it, beforeEach } from 'vitest';
import { db } from '@/services/database/db';
import {
  applyRecurrenceOccurrenceEdit,
  expandRecurrenceOccurrences,
  getFrequencyProgress,
} from '@/services/recurrence/recurrenceService';
import type { Activity, RecurrenceRule } from '@/types/domain';

describe('recurrenceService', () => {
  beforeEach(async () => {
    await db.activities.clear();
    await db.recurrenceRules.clear();
  });

  it('expands weekly Mon/Wed recurrence and isolates single-occurrence edits (Scenario 8)', async () => {
    const now = new Date().toISOString();
    const act: Activity = {
      id: 'act_rec_1',
      title: 'Algorithms Class',
      type: 'routine',
      status: 'todo',
      schedulingType: 'fixed',
      priority: 'medium',
      estimatedDuration: 90,
      actualDuration: 0,
      recurrenceRuleId: 'rule_1',
      subtasks: [],
      createdAt: now,
      updatedAt: now,
    };
    const rule: RecurrenceRule = {
      id: 'rule_1',
      activityId: act.id,
      kind: 'calendar',
      frequency: 'weekly',
      interval: 1,
      selectedDays: [1, 3], // Mon & Wed
      startDate: '2026-03-02',
      startTime: '09:00',
      durationMinutes: 90,
      exceptions: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.activities.put(act);
    await db.recurrenceRules.put(rule);

    // Edit ONLY 2026-03-04 occurrence title & time
    await applyRecurrenceOccurrenceEdit({
      ruleId: rule.id,
      instanceDate: '2026-03-04',
      scope: 'single',
      patch: {
        title: 'Algorithms Midterm Review',
        start: new Date(2026, 2, 4, 11, 0, 0),
        end: new Date(2026, 2, 4, 12, 30, 0),
      },
    });

    const updatedRule = (await db.recurrenceRules.get(rule.id))!;
    const occs = expandRecurrenceOccurrences(
      updatedRule,
      act,
      '#5B7C65',
      new Date(2026, 2, 1, 0, 0, 0),
      new Date(2026, 2, 10, 23, 59, 0),
    );

    expect(occs).toHaveLength(3); // Mar 2, Mar 4, Mar 9
    expect(occs[0]!.title).toBe('Algorithms Class');
    expect(occs[0]!.start.getHours()).toBe(9);
    expect(occs[1]!.title).toBe('Algorithms Midterm Review');
    expect(occs[1]!.start.getHours()).toBe(11);
    expect(occs[2]!.title).toBe('Algorithms Class');
    expect(occs[2]!.start.getHours()).toBe(9);
  });

  it('tracks frequency-based routine progress within a week', () => {
    const rule: RecurrenceRule = {
      id: 'freq_1',
      activityId: 'gym',
      kind: 'frequency',
      frequency: 'weekly',
      interval: 1,
      selectedDays: [],
      timesPerPeriod: 3,
      startDate: '2026-03-02',
      durationMinutes: 60,
      exceptions: [],
      completedDates: ['2026-03-02', '2026-03-04'],
      createdAt: '',
      updatedAt: '',
    };
    const progress = getFrequencyProgress(rule, new Date(2026, 2, 6), 1);
    expect(progress.completedCount).toBe(2);
    expect(progress.targetCount).toBe(3);
  });
});
