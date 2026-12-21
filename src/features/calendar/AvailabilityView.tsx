import { useMemo, useState } from 'react';
import { addDays, format, isSameDay, isToday, startOfWeek } from 'date-fns';
import { Clock, Plus, Shield, Sparkles } from 'lucide-react';
import type { CalendarBlockItem, UserPreferences } from '@/types/domain';
import { calculateDayAvailability } from '@/services/scheduling/availabilityService';
import { cn, formatClockTime, formatDuration, fromDateKey, toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';

export function AvailabilityView({
  blocks,
  preferences,
}: {
  blocks: CalendarBlockItem[];
  preferences: UserPreferences;
}) {
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const openFindTime = useUiStore((s) => s.openFindTime);

  const [includeBuffer, setIncludeBuffer] = useState(true);
  const [includeTentative, setIncludeTentative] = useState(false);

  const ws = startOfWeek(fromDateKey(calendarDateKey), { weekStartsOn: preferences.weekStart });

  const daySummaries = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(ws, i);
        const dayBlocks = blocks.filter((b) => isSameDay(b.start, day));
        return {
          day,
          summary: calculateDayAvailability({
            day,
            blocks: dayBlocks,
            preferences,
            includeTravelBuffer: includeBuffer,
            includeTentative,
            minSlotMinutes: 15,
          }),
        };
      }),
    [ws, blocks, preferences, includeBuffer, includeTentative],
  );

  const weekAvailableMin = daySummaries.reduce((s, d) => s + d.summary.availableMinutes, 0);
  const weekBusyMin = daySummaries.reduce((s, d) => s + d.summary.busyMinutes, 0);
  const longestSlot = daySummaries.reduce((m, d) => Math.max(m, d.summary.longestFreeMinutes), 0);

  return (
    <div className="px-4 sm:px-6 py-5 space-y-5">
      {/* Header Explanation & Toggles */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-strong)]" />
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
              Availability Mode
            </h2>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Overlapping commitments are merged via interval union so occupied time is never double-counted. Click any open window to schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <Switch checked={includeBuffer} onCheckedChange={setIncludeBuffer} />
            <span className="text-[var(--ink)]">
              Travel buffer ({preferences.travelBufferMinutes}m)
            </span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <Switch checked={includeTentative} onCheckedChange={setIncludeTentative} />
            <span className="text-[var(--ink)]">Count tentative</span>
          </label>
          <Button variant="soft" size="sm" onClick={() => openFindTime()}>
            Search slots
          </Button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Open time this week
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--accent-strong)] tabular-nums">
            {formatDuration(weekAvailableMin)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Longest uninterrupted block
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(longestSlot)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Unique occupied time
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(weekBusyMin)}
          </p>
        </div>
      </div>

      {/* 7-day availability cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
        {daySummaries.map(({ day, summary }) => {
          const today = isToday(day);
          return (
            <div
              key={summary.dateKey}
              className={cn(
                'flex flex-col rounded-[var(--radius-lg)] border bg-[var(--surface)] overflow-hidden',
                today ? 'border-[var(--accent)] ring-1 ring-[var(--accent-ring)]' : 'border-[var(--border)]',
              )}
            >
              <div className="border-b border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--ink-strong)]">
                    {format(day, 'EEE d')}
                  </span>
                  {today && (
                    <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--accent-ink)]">
                      Today
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-sm font-extrabold text-[var(--accent-strong)] tabular-nums">
                  {formatDuration(summary.availableMinutes)} free
                </p>
                {summary.protectedMinutes > 0 && (
                  <p className="flex items-center gap-1 text-[10px] text-[var(--muted)] tabular-nums mt-0.5">
                    <Shield className="h-2.5 w-2.5" />
                    {formatDuration(summary.protectedMinutes)} protected
                  </p>
                )}
              </div>

              <div className="flex-1 p-2.5 space-y-1.5">
                {summary.freeSlots.length === 0 ? (
                  <p className="text-[11px] text-[var(--muted)] italic py-4 text-center">
                    Fully booked
                  </p>
                ) : (
                  summary.freeSlots.map((slot) => (
                    <button
                      key={slot.start.toISOString()}
                      onClick={() =>
                        openQuickCapture({
                          date: toDateKey(day),
                          startTime: format(slot.start, 'HH:mm'),
                          estimatedDuration: Math.min(90, slot.durationMinutes),
                        })
                      }
                      className="group flex w-full flex-col rounded-[var(--radius-sm)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] px-2.5 py-2 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-bold text-[var(--accent-strong)] tabular-nums">
                          {formatDuration(slot.durationMinutes)}
                        </span>
                        <Plus className="h-3 w-3 text-[var(--accent-strong)] opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <span className="flex items-center gap-1 text-[10px] text-[var(--ink)] tabular-nums mt-0.5">
                        <Clock className="h-2.5 w-2.5 opacity-60" />
                        {formatClockTime(slot.start, preferences.timeFormat)} –{' '}
                        {formatClockTime(slot.end, preferences.timeFormat)}
                      </span>
                    </button>
                  ))
                )}

                {summary.busyIntervals.length > 0 && (
                  <div className="pt-2 mt-2 border-t border-[var(--border)] space-y-1">
                    <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                      Busy ({formatDuration(summary.busyMinutes)})
                    </span>
                    {summary.busyIntervals.map((iv, idx) => (
                      <div
                        key={idx}
                        className="rounded bg-[var(--surface-subtle)] px-2 py-1 text-[10px] text-[var(--muted)] tabular-nums"
                      >
                        {formatClockTime(iv.start, preferences.timeFormat)} –{' '}
                        {formatClockTime(iv.end, preferences.timeFormat)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
