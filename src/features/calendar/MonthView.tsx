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
import { cn, formatClockTime, fromDateKey, getDeadlineDate, toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';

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

  return (
    <div className="flex flex-1 flex-col px-3 sm:px-6 py-4">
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

          return (
            <div
              key={toDateKey(day)}
              onClick={() => openQuickCapture({ date: toDateKey(day) })}
              className={cn(
                'flex flex-col border-r border-b border-[var(--border)] p-1.5 sm:p-2 transition-colors cursor-pointer hover:bg-[var(--surface-subtle)]/70 min-w-0',
                inMonth ? 'bg-[var(--surface)]/50' : 'bg-[var(--surface-subtle)]/35 opacity-60',
              )}
            >
              <div className="flex items-center justify-between mb-1">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setCalendarDateKey(toDateKey(day));
                    setCalendarView('day');
                  }}
                  className={cn(
                    'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums cursor-pointer',
                    today
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-strong)] hover:bg-[var(--surface-subtle)]',
                  )}
                >
                  {format(day, 'd')}
                </button>
              </div>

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
            </div>
          );
        })}
      </div>
    </div>
  );
}
