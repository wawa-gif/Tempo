import { useMemo } from 'react';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { Flag } from 'lucide-react';
import type { Activity, CalendarBlockItem, UserPreferences } from '@/types/domain';
import { calculateDayAvailability } from '@/services/scheduling/availabilityService';
import { cn, formatClockTime, formatDuration, fromDateKey, getDeadlineDate, toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';

function getWorkloadLevel(busyMinutes: number, usableMinutes: number): {
  label: 'Open' | 'Light' | 'Moderate' | 'Busy';
  badgeClass: string;
  barClass: string;
  pct: number;
} {
  const denom = Math.max(60, usableMinutes);
  const pct = Math.min(100, Math.round((busyMinutes / denom) * 100));
  if (busyMinutes === 0) {
    return {
      label: 'Open',
      badgeClass: 'bg-[var(--accent-soft)] text-[var(--accent-strong)]',
      barClass: 'bg-[var(--accent)]/35',
      pct,
    };
  }
  if (pct < 40) {
    return {
      label: 'Light',
      badgeClass: 'bg-[var(--accent-soft)] text-[var(--accent-strong)]',
      barClass: 'bg-[var(--accent)]',
      pct,
    };
  }
  if (pct < 75) {
    return {
      label: 'Moderate',
      badgeClass: 'bg-[var(--warning-soft)] text-[var(--ink-strong)]',
      barClass: 'bg-[var(--warning)]',
      pct,
    };
  }
  return {
    label: 'Busy',
    badgeClass: 'bg-[var(--danger-soft)] text-[var(--danger)]',
    barClass: 'bg-[var(--danger)]',
    pct,
  };
}

export function MonthView({
  blocks,
  activities,
  preferences,
}: {
  blocks: CalendarBlockItem[];
  activities: Activity[];
  preferences: UserPreferences;
}) {
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const setCalendarDateKey = useUiStore((s) => s.setCalendarDateKey);
  const setCalendarView = useUiStore((s) => s.setCalendarView);
  const monthDisplayMode = useUiStore((s) => s.monthDisplayMode);
  const setMonthDisplayMode = useUiStore((s) => s.setMonthDisplayMode);
  const openInspector = useUiStore((s) => s.openInspector);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);

  const monthAnchor = fromDateKey(calendarDateKey);
  const monthStart = startOfMonth(monthAnchor);
  const monthEnd = endOfMonth(monthAnchor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: preferences.weekStart });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: preferences.weekStart });

  const days: Date[] = [];
  let cursor = gridStart;
  while (cursor.getTime() <= gridEnd.getTime()) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }

  const headers = Array.from({ length: 7 }, (_, i) => format(addDays(gridStart, i), 'EEE'));

  const dayAvailabilityMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateDayAvailability>>();
    if (monthDisplayMode !== 'capacity') return map;
    for (const d of days) {
      const dayBlocks = blocks.filter((b) => isSameDay(b.start, d) && !b.isAllDay);
      map.set(
        toDateKey(d),
        calculateDayAvailability({
          day: d,
          blocks: dayBlocks,
          preferences,
          includeTentative: false,
          minSlotMinutes: 15,
        }),
      );
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monthDisplayMode, calendarDateKey, blocks, preferences]);

  return (
    <div className="flex flex-1 flex-col px-3 sm:px-6 py-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
          {(
            [
              { id: 'events', label: 'Events' },
              { id: 'capacity', label: 'Capacity' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMonthDisplayMode(m.id)}
              className={cn(
                'rounded-[var(--radius-xs)] px-2.5 py-1 text-xs font-semibold cursor-pointer transition-all',
                monthDisplayMode === m.id
                  ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
                  : 'border border-transparent text-[var(--muted)] hover:text-[var(--ink-strong)]',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        {monthDisplayMode === 'capacity' && (
          <p className="text-[11px] text-[var(--muted)]">
            Shows usable open time per day with accessible load labels. Click any day to inspect its schedule.
          </p>
        )}
      </div>

      <div className="grid grid-cols-7 border-b border-[var(--border)] pb-2">
        {headers.map((h) => (
          <div
            key={h}
            className="px-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]"
          >
            {h}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 auto-rows-[minmax(108px,1fr)] border-l border-[var(--border)]">
        {days.map((day) => {
          const inMonth = isSameMonth(day, monthAnchor);
          const today = isToday(day);
          const dayBlocks = blocks.filter((b) => isSameDay(b.start, day));
          const dayDeadlines = activities.filter((a) => {
            if (!a.deadline || a.status === 'archived' || a.archivedAt) return false;
            const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
            return dl ? isSameDay(dl, day) : false;
          });

          const totalCount = dayBlocks.length + dayDeadlines.length;
          const overflow = Math.max(0, totalCount - 3);

          const dayKey = toDateKey(day);
          const avail = dayAvailabilityMap.get(dayKey);
          const usableMin = avail ? Math.max(60, avail.planningMinutes - avail.protectedMinutes) : 60;
          const load = avail ? getWorkloadLevel(avail.busyMinutes, usableMin) : null;

          return (
            <div
              key={dayKey}
              onClick={() => {
                if (monthDisplayMode === 'capacity') {
                  setCalendarDateKey(dayKey);
                  setCalendarView('day');
                } else {
                  openQuickCapture({ date: dayKey });
                }
              }}
              className={cn(
                'flex flex-col border-r border-b border-[var(--border)] p-1 sm:p-2 transition-colors cursor-pointer hover:bg-[var(--surface-subtle)]/70 min-w-0 overflow-hidden',
                inMonth ? 'bg-[var(--surface)]/50' : 'bg-[var(--surface-subtle)]/35 opacity-60',
              )}
            >
              <div className="flex flex-col items-start sm:flex-row sm:items-center sm:justify-between gap-1 mb-1 min-w-0">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCalendarDateKey(dayKey);
                    setCalendarView('day');
                  }}
                  className={cn(
                    'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums cursor-pointer shrink-0',
                    today
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-strong)] hover:bg-[var(--surface-subtle)]',
                  )}
                >
                  {format(day, 'd')}
                </button>
                {monthDisplayMode === 'capacity' && load && (
                  <span
                    className={cn(
                      'max-w-full truncate rounded-full px-1 sm:px-1.5 py-0.5 text-[8.5px] sm:text-[9.5px] font-bold leading-none',
                      load.badgeClass,
                    )}
                  >
                    <span className="sm:hidden">{load.label.slice(0, 3)}</span>
                    <span className="hidden sm:inline">{load.label}</span>
                  </span>
                )}
              </div>

              {monthDisplayMode === 'capacity' && avail && load ? (
                <div className="flex flex-col justify-between flex-1 gap-1 pt-0.5 min-w-0 overflow-hidden">
                  <div className="min-w-0">
                    <p className="font-display text-[11px] sm:text-sm font-extrabold text-[var(--ink-strong)] tabular-nums truncate">
                      {formatDuration(avail.availableMinutes)}
                      <span className="hidden sm:inline"> free</span>
                    </p>
                    <p className="hidden sm:block text-[10px] text-[var(--muted)] tabular-nums truncate">
                      {formatDuration(avail.busyMinutes)} booked
                    </p>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className={cn('h-full rounded-full transition-all', load.barClass)}
                      style={{ width: `${load.pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9.5px] sm:text-[10px] text-[var(--muted)] tabular-nums">
                    <span className="hidden sm:inline">{dayBlocks.length} block{dayBlocks.length === 1 ? '' : 's'}</span>
                    {dayDeadlines.length > 0 && (
                      <span className="inline-flex items-center gap-0.5 font-semibold text-[var(--warning)]">
                        <Flag className="h-2.5 w-2.5 shrink-0" />
                        <span>{dayDeadlines.length}</span>
                        <span className="hidden sm:inline">due</span>
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-1 min-w-0">
                  {dayDeadlines.slice(0, 2).map((dl) => (
                    <button
                      key={`dl_${dl.id}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        openInspector({ kind: 'activity', id: dl.id });
                      }}
                      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold bg-[var(--warning-soft)] text-[var(--warning)] truncate text-left cursor-pointer"
                    >
                      <Flag className="h-2.5 w-2.5 shrink-0" />
                      <span className="truncate">{dl.title}</span>
                    </button>
                  ))}
                  {dayBlocks.slice(0, Math.max(0, 3 - Math.min(2, dayDeadlines.length))).map((b) => (
                    <button
                      key={b.key}
                      onClick={(e) => {
                        e.stopPropagation();
                        openInspector({
                          kind: 'activity',
                          id: b.activityId,
                          sessionId: b.sessionId,
                          recurrenceInstanceDate: b.recurrenceInstanceDate,
                        });
                      }}
                      style={{
                        borderLeftColor: b.spaceColor,
                        backgroundColor: b.isFixed
                          ? `color-mix(in srgb, ${b.spaceColor} 14%, var(--surface))`
                          : 'var(--surface)',
                      }}
                      className={cn(
                        'flex items-center gap-1 rounded-[4px] border border-[var(--border)] border-l-[3px] px-1.5 py-0.5 text-[10.5px] text-[var(--ink-strong)] truncate text-left cursor-pointer',
                        !b.isFixed && 'border-dashed',
                        b.status === 'completed' && 'opacity-55 line-through',
                      )}
                    >
                      {!b.isAllDay && (
                        <span className="hidden sm:inline text-[9.5px] text-[var(--muted)] tabular-nums shrink-0">
                          {formatClockTime(b.start, preferences.timeFormat).replace(' ', '')}
                        </span>
                      )}
                      <span className="truncate font-medium">{b.title}</span>
                    </button>
                  ))}
                  {overflow > 0 && (
                    <span className="px-1 text-[10px] font-medium text-[var(--muted)] tabular-nums">
                      +{overflow} more
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
