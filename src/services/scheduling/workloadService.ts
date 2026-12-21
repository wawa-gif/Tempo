import { addDays, differenceInMinutes, isSameDay, startOfDay } from 'date-fns';
import { getDeadlineDate, toDateKey } from '@/lib/utils';
import type { Activity, CalendarBlockItem, LifeSpace, UserPreferences } from '@/types/domain';
import { calculateDayAvailability } from './availabilityService';

export interface DayWorkloadMetrics {
  date: Date;
  dateKey: string;
  planningMinutes: number;
  scheduledMinutes: number;
  estimatedUnscheduledMinutes: number;
  availableMinutes: number;
  overloaded: boolean;
  bySpace: Record<string, number>;
}

export function calculateWeekWorkload(params: {
  weekStart: Date;
  blocks: CalendarBlockItem[];
  activities: Activity[];
  spaces: LifeSpace[];
  preferences: UserPreferences;
}): DayWorkloadMetrics[] {
  const { weekStart, blocks, activities, preferences } = params;
  const days: DayWorkloadMetrics[] = [];

  for (let i = 0; i < 7; i++) {
    const day = addDays(startOfDay(weekStart), i);
    const dateKey = toDateKey(day);
    const dayBlocks = blocks.filter((b) => isSameDay(b.start, day) && !b.isAllDay);
    const availability = calculateDayAvailability({
      day,
      blocks: dayBlocks,
      preferences,
      includeTentative: false,
    });

    const bySpace: Record<string, number> = {};
    for (const b of dayBlocks) {
      const spId = b.activity.spaceId ?? 'unassigned';
      const dur = Math.max(0, differenceInMinutes(b.end, b.start));
      bySpace[spId] = (bySpace[spId] ?? 0) + dur;
    }

    // Estimated unscheduled/deadline work targeting this day (distinct from committed blocks!)
    const estimatedUnscheduledMinutes = activities
      .filter((a) => {
        if (a.status === 'completed' || a.status === 'archived' || a.archivedAt) return false;
        if (a.preferredDate === dateKey && a.schedulingType !== 'fixed') {
          return true;
        }
        if (a.deadline) {
          const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
          return dl ? isSameDay(dl, day) && !dayBlocks.some((b) => b.activityId === a.id) : false;
        }
        return false;
      })
      .reduce((sum, a) => sum + (a.estimatedDuration ?? 30), 0);

    const totalDemand = availability.busyMinutes + estimatedUnscheduledMinutes;
    const overloaded =
      totalDemand > Math.max(60, availability.planningMinutes - availability.protectedMinutes);

    days.push({
      date: day,
      dateKey,
      planningMinutes: Math.max(0, availability.planningMinutes - availability.protectedMinutes),
      scheduledMinutes: availability.busyMinutes,
      estimatedUnscheduledMinutes,
      availableMinutes: availability.availableMinutes,
      overloaded,
      bySpace,
    });
  }

  return days;
}
