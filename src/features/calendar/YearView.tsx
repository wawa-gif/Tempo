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
import type { Activity, CalendarBlockItem, UserPreferences } from '@/types/domain';
import { cn, fromDateKey, getDeadlineDate, toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';

export function YearView({
  blocks,
  activities = [],
  preferences,
}: {
  blocks: CalendarBlockItem[];
  activities?: Activity[];
  preferences: UserPreferences;
}) {
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const setCalendarDateKey = useUiStore((s) => s.setCalendarDateKey);
  const setCalendarView = useUiStore((s) => s.setCalendarView);
  const year = fromDateKey(calendarDateKey).getFullYear();

  const busyMap = new Map<string, number>();
  const deadlineMap = new Map<string, number>();
  for (const b of blocks) {
    const k = toDateKey(b.start);
    busyMap.set(k, (busyMap.get(k) ?? 0) + 1);
  }
  for (const a of activities) {
    if (!a.deadline || a.status === 'archived' || a.archivedAt) continue;
    const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
    if (!dl || dl.getFullYear() !== year) continue;
    const k = toDateKey(dl);
    deadlineMap.set(k, (deadlineMap.get(k) ?? 0) + 1);
    busyMap.set(k, (busyMap.get(k) ?? 0) + 1);
  }

  return (
    <div className="px-4 sm:px-6 py-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
      {Array.from({ length: 12 }, (_, mIdx) => {
        const monthDate = new Date(year, mIdx, 1);
        const gridStart = startOfWeek(startOfMonth(monthDate), {
          weekStartsOn: preferences.weekStart,
        });
        const gridEnd = endOfWeek(endOfMonth(monthDate), { weekStartsOn: preferences.weekStart });
        const days: Date[] = [];
        let cur = gridStart;
        while (cur.getTime() <= gridEnd.getTime()) {
          days.push(cur);
          cur = addDays(cur, 1);
        }

        return (
          <div key={mIdx} className="tempo-card p-3.5 space-y-2">
            <button
              onClick={() => {
                setCalendarDateKey(toDateKey(monthDate));
                setCalendarView('month');
              }}
              className="font-display text-sm font-bold text-[var(--ink-strong)] hover:text-[var(--accent-strong)] cursor-pointer"
            >
              {format(monthDate, 'MMMM')}
            </button>
            <div className="grid grid-cols-7 gap-0.5 text-center">
              {Array.from({ length: 7 }, (_, i) => (
                <span key={i} className="text-[9.5px] font-semibold text-[var(--muted)] pb-1">
                  {format(addDays(gridStart, i), 'EEEEE')}
                </span>
              ))}
              {days.map((d) => {
                const inMonth = isSameMonth(d, monthDate);
                const count = busyMap.get(toDateKey(d)) ?? 0;
                const dlCount = deadlineMap.get(toDateKey(d)) ?? 0;
                const today = isToday(d);
                return (
                  <button
                    key={toDateKey(d)}
                    onClick={() => {
                      setCalendarDateKey(toDateKey(d));
                      setCalendarView('day');
                    }}
                    className={cn(
                      'relative h-7 rounded-[5px] text-[11px] tabular-nums flex flex-col items-center justify-center cursor-pointer transition-colors',
                      !inMonth && 'opacity-25',
                      today
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-bold'
                        : 'hover:bg-[var(--surface-subtle)] text-[var(--ink)]',
                      inMonth && !today && count >= 3 && 'bg-[var(--accent-soft)] font-semibold',
                    )}
                    title={
                      count > 0 && isSameDay(d, d)
                        ? `${format(d, 'MMM d')}: ${count} item${count === 1 ? '' : 's'}${dlCount ? ` (${dlCount} deadline${dlCount === 1 ? '' : 's'})` : ''}`
                        : format(d, 'MMM d')
                    }
                  >
                    <span>{format(d, 'd')}</span>
                    {inMonth && !today && count > 0 && (
                      <span
                        className="absolute bottom-0.5 h-1 w-1 rounded-full"
                        style={{ backgroundColor: dlCount > 0 ? 'var(--warning)' : 'var(--accent)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
