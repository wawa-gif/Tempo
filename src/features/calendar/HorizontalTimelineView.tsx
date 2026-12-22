import { useMemo } from 'react';
import { addDays, format, isSameDay, isToday, startOfWeek } from 'date-fns';
import { Flag, Lock, Shield } from 'lucide-react';
import type { Activity, CalendarBlockItem, UserPreferences } from '@/types/domain';
import { calculateDayAvailability } from '@/services/scheduling/availabilityService';
import { cn, formatClockTime, formatDuration, fromDateKey, getDeadlineDate, toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';

function parseHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function HorizontalTimelineView({
  blocks,
  activities,
  preferences,
}: {
  blocks: CalendarBlockItem[];
  activities: Activity[];
  preferences: UserPreferences;
}) {
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const openInspector = useUiStore((s) => s.openInspector);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const setCalendarDateKey = useUiStore((s) => s.setCalendarDateKey);
  const setCalendarView = useUiStore((s) => s.setCalendarView);

  const anchor = fromDateKey(calendarDateKey);
  const weekStart = startOfWeek(anchor, { weekStartsOn: preferences.weekStart });
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)),
    [weekStart],
  );

  const startMin = Math.min(parseHHMM(preferences.visibleHours.start), parseHHMM(preferences.planningHours.start));
  const endMin = Math.max(parseHHMM(preferences.visibleHours.end), parseHHMM(preferences.planningHours.end));
  const totalSpan = Math.max(60, endMin - startMin);

  const hourTicks = useMemo(() => {
    const firstHour = Math.floor(startMin / 60);
    const lastHour = Math.ceil(endMin / 60);
    const ticks: number[] = [];
    for (let h = firstHour; h <= lastHour; h += 2) {
      ticks.push(h * 60);
    }
    return ticks;
  }, [startMin, endMin]);

  const pct = (minutesFromMidnight: number) =>
    Math.max(0, Math.min(100, ((minutesFromMidnight - startMin) / totalSpan) * 100));

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNowLine = nowMinutes >= startMin && nowMinutes <= endMin;

  return (
    <div className="flex flex-1 flex-col px-3 sm:px-6 py-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted)]">
        <p>Compare daily open capacity horizontally across the week. Click any open gap to capture.</p>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-4 rounded-sm bg-[var(--accent)]" /> Fixed
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-4 rounded-sm border border-dashed border-[var(--accent-strong)] bg-[var(--accent-soft)]" /> Flexible
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-4 rounded-sm bg-[var(--surface-subtle)] border border-[var(--border-strong)]" /> Protected
          </span>
        </div>
      </div>

      <div className="overflow-x-auto tempo-scroll rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)]">
        <div className="min-w-[780px]">
          {/* Time Axis Header */}
          <div className="grid grid-cols-[136px_1fr] border-b border-[var(--border)] bg-[var(--surface-subtle)]/70">
            <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Day
            </div>
            <div className="relative h-8">
              {hourTicks.map((mins) => (
                <div
                  key={mins}
                  className="absolute top-0 bottom-0 flex items-center"
                  style={{ left: `${pct(mins)}%` }}
                >
                  <span className="text-[10px] font-medium text-[var(--muted)] tabular-nums -translate-x-1/2 whitespace-nowrap">
                    {formatClockTime(
                      new Date(2026, 0, 1, Math.floor(mins / 60), mins % 60),
                      preferences.timeFormat,
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 7 Horizontal Day Rows */}
          <div className="divide-y divide-[var(--border)]">
            {days.map((day) => {
              const dateKey = toDateKey(day);
              const today = isToday(day);
              const dayBlocks = blocks.filter((b) => isSameDay(b.start, day) && !b.isAllDay);
              const avail = calculateDayAvailability({
                day,
                blocks: dayBlocks,
                preferences,
                includeTentative: false,
                minSlotMinutes: 20,
              });
              const dayDeadlines = activities.filter((a) => {
                if (!a.deadline || a.status === 'completed' || a.status === 'archived') return false;
                const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
                return dl ? isSameDay(dl, day) : false;
              });

              return (
                <div
                  key={dateKey}
                  className={cn(
                    'grid grid-cols-[136px_1fr] items-stretch',
                    today && 'bg-[var(--accent-soft)]/25',
                  )}
                >
                  {/* Day label column */}
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarDateKey(dateKey);
                      setCalendarView('day');
                    }}
                    className="flex flex-col justify-center px-3 py-3 text-left border-r border-[var(--border)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                  >
                    <span
                      className={cn(
                        'font-display text-sm font-bold',
                        today ? 'text-[var(--accent-strong)]' : 'text-[var(--ink-strong)]',
                      )}
                    >
                      {format(day, 'EEE, MMM d')}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--accent-strong)] tabular-nums">
                      {formatDuration(avail.availableMinutes)} open
                    </span>
                    {dayDeadlines.length > 0 && (
                      <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--warning)]">
                        <Flag className="h-2.5 w-2.5" />
                        {dayDeadlines.length} due
                      </span>
                    )}
                  </button>

                  {/* Timeline track */}
                  <div className="relative h-16 px-0">
                    {/* Vertical gridlines */}
                    {hourTicks.map((mins) => (
                      <div
                        key={mins}
                        className="absolute top-0 bottom-0 border-l border-[var(--border)]/60 pointer-events-none"
                        style={{ left: `${pct(mins)}%` }}
                      />
                    ))}

                    {/* Open gap interactive bands */}
                    {avail.freeSlots.map((slot) => {
                      const sM = slot.start.getHours() * 60 + slot.start.getMinutes();
                      const eM = slot.end.getHours() * 60 + slot.end.getMinutes();
                      const left = pct(sM);
                      const width = Math.max(0.5, pct(eM) - left);
                      return (
                        <button
                          key={`free-${slot.start.toISOString()}`}
                          type="button"
                          title={`Open: ${formatClockTime(slot.start, preferences.timeFormat)} – ${formatClockTime(slot.end, preferences.timeFormat)} (${formatDuration(slot.durationMinutes)})`}
                          onClick={() =>
                            openQuickCapture({
                              date: dateKey,
                              startTime: format(slot.start, 'HH:mm'),
                              estimatedDuration: Math.min(60, slot.durationMinutes),
                              schedulingType: 'flexible',
                            })
                          }
                          style={{ left: `${left}%`, width: `${width}%` }}
                          className="absolute top-2 bottom-2 rounded-[4px] border border-dashed border-[var(--border)]/70 bg-transparent hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50 transition-colors cursor-pointer"
                          aria-label={`Schedule in open window at ${formatClockTime(slot.start, preferences.timeFormat)} on ${format(day, 'EEE, MMM d')}`}
                        />
                      );
                    })}

                    {/* Protected intervals */}
                    {avail.protectedIntervals.map((iv, idx) => {
                      const sM = iv.start.getHours() * 60 + iv.start.getMinutes();
                      const eM = iv.end.getHours() * 60 + iv.end.getMinutes();
                      const left = pct(sM);
                      const width = Math.max(0.8, pct(eM) - left);
                      return (
                        <div
                          key={`prot-${idx}`}
                          title="Protected personal time"
                          style={{ left: `${left}%`, width: `${width}%` }}
                          className="absolute top-2.5 bottom-2.5 rounded-[4px] border border-[var(--border-strong)] bg-[var(--surface-subtle)]/90 flex items-center justify-center overflow-hidden pointer-events-none"
                        >
                          <Shield className="h-3 w-3 text-[var(--muted)]" />
                        </div>
                      );
                    })}

                    {/* Scheduled Blocks */}
                    {dayBlocks.map((b) => {
                      const sM = b.start.getHours() * 60 + b.start.getMinutes();
                      const eM = b.end.getHours() * 60 + b.end.getMinutes();
                      const left = pct(sM);
                      const width = Math.max(1.5, pct(eM) - left);
                      return (
                        <button
                          key={b.key}
                          type="button"
                          onClick={() =>
                            openInspector({
                              kind: 'activity',
                              id: b.activityId,
                              sessionId: b.sessionId,
                              recurrenceInstanceDate: b.recurrenceInstanceDate,
                            })
                          }
                          title={`${b.title} (${formatClockTime(b.start, preferences.timeFormat)} – ${formatClockTime(b.end, preferences.timeFormat)})`}
                          style={{
                            left: `${left}%`,
                            width: `${width}%`,
                            backgroundColor: b.isFixed
                              ? `color-mix(in srgb, ${b.spaceColor} 24%, var(--surface))`
                              : 'var(--surface)',
                            borderColor: b.spaceColor,
                          }}
                          className={cn(
                            'absolute top-2 bottom-2 z-10 flex items-center gap-1 rounded-[5px] border px-1.5 text-left text-[10.5px] font-semibold text-[var(--ink-strong)] overflow-hidden cursor-pointer shadow-[var(--shadow-xs)] hover:brightness-95 transition-all',
                            !b.isFixed && 'border-dashed',
                            b.status === 'completed' && 'opacity-55 line-through',
                          )}
                        >
                          {b.isFixed && <Lock className="h-2.5 w-2.5 shrink-0 opacity-70" />}
                          <span className="truncate">{b.title}</span>
                        </button>
                      );
                    })}

                    {/* Deadline pin markers */}
                    {dayDeadlines.map((dl) => {
                      const dlDate = getDeadlineDate(dl.deadline, dl.deadlineHasTime);
                      const m = dlDate && dl.deadlineHasTime ? dlDate.getHours() * 60 + dlDate.getMinutes() : endMin - 15;
                      return (
                        <button
                          key={`pin-${dl.id}`}
                          type="button"
                          onClick={() => openInspector({ kind: 'activity', id: dl.id })}
                          title={`Deadline: ${dl.title}`}
                          style={{ left: `${pct(m)}%` }}
                          className="absolute top-0.5 z-20 -translate-x-1/2 rounded-full bg-[var(--warning)] p-1 text-white shadow cursor-pointer"
                          aria-label={`Deadline: ${dl.title}`}
                        >
                          <Flag className="h-2.5 w-2.5" />
                        </button>
                      );
                    })}

                    {/* Current time indicator */}
                    {today && showNowLine && (
                      <div
                        className="absolute top-0 bottom-0 z-30 w-[2px] bg-[var(--danger)] pointer-events-none"
                        style={{ left: `${pct(nowMinutes)}%` }}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
