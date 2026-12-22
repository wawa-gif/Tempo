import { useMemo } from 'react';
import { addDays, endOfMonth, endOfWeek, endOfYear, startOfMonth, startOfWeek, startOfYear } from 'date-fns';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { fromDateKey } from '@/lib/utils';
import { CalendarToolbar } from './CalendarToolbar';
import { TimeGridView } from './TimeGridView';
import { MonthView } from './MonthView';
import { YearView } from './YearView';
import { AgendaView } from './AgendaView';
import { AvailabilityView } from './AvailabilityView';
import { WorkloadView } from './WorkloadView';
import { HorizontalTimelineView } from './HorizontalTimelineView';

export function CalendarPage() {
  const calendarView = useUiStore((s) => s.calendarView);
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const activeCategoryIds = useUiStore((s) => s.activeCategoryIds);

  const { activities, sessions, recurrenceRules, spaces, preferences } = useTempoSnapshot();

  const anchor = fromDateKey(calendarDateKey);

  const { rangeStart, rangeEnd } = useMemo(() => {
    if (calendarView === 'year') {
      return { rangeStart: startOfYear(anchor), rangeEnd: endOfYear(anchor) };
    }
    if (calendarView === 'agenda') {
      return {
        rangeStart: addDays(startOfMonth(anchor), -7),
        rangeEnd: addDays(anchor, 366),
      };
    }
    if (calendarView === 'month') {
      return {
        rangeStart: addDays(startOfMonth(anchor), -7),
        rangeEnd: addDays(endOfMonth(anchor), 7),
      };
    }
    const ws = startOfWeek(anchor, { weekStartsOn: preferences.weekStart });
    return {
      rangeStart: addDays(ws, -1),
      rangeEnd: addDays(endOfWeek(anchor, { weekStartsOn: preferences.weekStart }), 1),
    };
  }, [calendarView, anchor, preferences.weekStart]);

  const blocks = useMemo(
    () =>
      materializeCalendarBlocks({
        activities,
        sessions,
        rules: recurrenceRules,
        spaces,
        rangeStart,
        rangeEnd,
        spaceFilterIds: activeSpaceIds,
        categoryFilterIds: activeCategoryIds,
      }),
    [activities, sessions, recurrenceRules, spaces, rangeStart, rangeEnd, activeSpaceIds, activeCategoryIds],
  );

  const filteredActivities = useMemo(
    () =>
      activeSpaceIds.length > 0
        ? activities.filter((a) => a.spaceId && activeSpaceIds.includes(a.spaceId))
        : activities,
    [activities, activeSpaceIds],
  );

  return (
    <div className="flex flex-col min-h-dvh">
      <CalendarToolbar />

      {calendarView === 'day' && (
        <TimeGridView
          mode="day"
          blocks={blocks}
          activities={filteredActivities}
          preferences={preferences}
        />
      )}
      {calendarView === 'week' && (
        <TimeGridView
          mode="week"
          blocks={blocks}
          activities={filteredActivities}
          preferences={preferences}
        />
      )}
      {calendarView === 'timeline' && (
        <HorizontalTimelineView
          blocks={blocks}
          activities={filteredActivities}
          preferences={preferences}
        />
      )}
      {calendarView === 'month' && (
        <MonthView
          blocks={blocks}
          activities={filteredActivities}
          preferences={preferences}
        />
      )}
      {calendarView === 'year' && (
        <YearView
          blocks={blocks}
          activities={filteredActivities}
          preferences={preferences}
        />
      )}
      {calendarView === 'agenda' && (
        <AgendaView
          blocks={blocks}
          activities={filteredActivities}
          spaces={spaces}
          preferences={preferences}
        />
      )}
      {calendarView === 'availability' && (
        <AvailabilityView blocks={blocks} preferences={preferences} />
      )}
      {calendarView === 'workload' && (
        <WorkloadView
          blocks={blocks}
          activities={filteredActivities}
          spaces={spaces}
          preferences={preferences}
        />
      )}
    </div>
  );
}
