import { describe, expect, it } from 'vitest';
import { layoutOverlappingBlocks } from '@/services/scheduling/overlapLayout';
import type { Activity, CalendarBlockItem } from '@/types/domain';

function block(id: string, sh: number, eh: number): CalendarBlockItem {
  const start = new Date(2026, 2, 23, sh, 0, 0, 0);
  const end = new Date(2026, 2, 23, eh, 0, 0, 0);
  const act: Activity = {
    id,
    title: id,
    type: 'event',
    status: 'todo',
    schedulingType: 'fixed',
    priority: 'none',
    actualDuration: 0,
    subtasks: [],
    createdAt: '',
    updatedAt: '',
  };
  return {
    key: id,
    kind: 'session',
    activityId: id,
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
  };
}

describe('layoutOverlappingBlocks', () => {
  it('places overlapping blocks side by side and isolates non-overlapping clusters', () => {
    const res = layoutOverlappingBlocks([
      block('a', 9, 11),
      block('b', 10, 12),
      block('c', 14, 15),
    ]);
    const a = res.find((r) => r.item.key === 'a')!;
    const b = res.find((r) => r.item.key === 'b')!;
    const c = res.find((r) => r.item.key === 'c')!;

    expect(a.totalColumns).toBe(2);
    expect(b.totalColumns).toBe(2);
    expect(a.column).not.toBe(b.column);
    expect(c.totalColumns).toBe(1);
    expect(c.column).toBe(0);
  });
});
