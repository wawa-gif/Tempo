import { useMemo } from 'react';
import { format, startOfWeek } from 'date-fns';
import { AlertCircle } from 'lucide-react';
import type { Activity, CalendarBlockItem, LifeSpace, UserPreferences } from '@/types/domain';
import { calculateWeekWorkload } from '@/services/scheduling/workloadService';
import { cn, formatDuration, fromDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';

export function WorkloadView({
  blocks,
  activities,
  spaces,
  preferences,
}: {
  blocks: CalendarBlockItem[];
  activities: Activity[];
  spaces: LifeSpace[];
  preferences: UserPreferences;
}) {
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const ws = startOfWeek(fromDateKey(calendarDateKey), { weekStartsOn: preferences.weekStart });

  const metrics = useMemo(
    () => calculateWeekWorkload({ weekStart: ws, blocks, activities, spaces, preferences }),
    [ws, blocks, activities, spaces, preferences],
  );

  const maxCap = Math.max(
    60,
    ...metrics.map((m) =>
      Math.max(m.planningMinutes, m.scheduledMinutes + m.estimatedUnscheduledMinutes),
    ),
  );

  const weekScheduled = metrics.reduce((s, m) => s + m.scheduledMinutes, 0);
  const weekEstUnsched = metrics.reduce((s, m) => s + m.estimatedUnscheduledMinutes, 0);
  const weekFree = metrics.reduce((s, m) => s + m.availableMinutes, 0);

  const spaceTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of metrics) {
      for (const [k, v] of Object.entries(m.bySpace)) {
        map[k] = (map[k] ?? 0) + v;
      }
    }
    return map;
  }, [metrics]);

  const totalSpaceMinutes = useMemo(
    () => Object.values(spaceTotals).reduce((sum, mins) => sum + mins, 0),
    [spaceTotals],
  );

  return (
    <div className="px-4 sm:px-6 py-5 space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Committed (scheduled)
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(weekScheduled)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Estimated unscheduled work
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--warning)] tabular-nums">
            {formatDuration(weekEstUnsched)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Remaining free capacity
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--accent-strong)] tabular-nums">
            {formatDuration(weekFree)}
          </p>
        </div>
      </div>

      {/* Bar chart */}
      <div className="tempo-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
              Daily Load vs Planning Capacity
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Clearly separates committed blocks from estimated unscheduled tasks or deadlines.
            </p>
          </div>
          <div className="flex items-center gap-4 text-[11px] text-[var(--muted)]">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
              Scheduled
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm border border-dashed border-[var(--warning)] bg-[var(--warning-soft)]" />
              Estimated unscheduled
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-56 pt-4 border-b border-[var(--border)]">
          {metrics.map((m) => {
            const schedPct = (m.scheduledMinutes / maxCap) * 100;
            const estPct = (m.estimatedUnscheduledMinutes / maxCap) * 100;
            const capPct = (m.planningMinutes / maxCap) * 100;
            return (
              <div key={m.dateKey} className="flex flex-col items-center h-full justify-end gap-2">
                <div className="relative w-full max-w-[52px] flex-1 flex flex-col justify-end">
                  {/* Capacity hairline */}
                  <div
                    style={{ bottom: `${capPct}%` }}
                    className="absolute left-0 right-0 border-t border-dashed border-[var(--border-strong)] pointer-events-none"
                    title={`Planning capacity: ${formatDuration(m.planningMinutes)}`}
                  />
                  {/* Stacked bars */}
                  <div className="w-full flex flex-col justify-end h-full overflow-hidden rounded-t-[6px]">
                    {m.estimatedUnscheduledMinutes > 0 && (
                      <div
                        style={{ height: `${estPct}%` }}
                        className="w-full border border-dashed border-[var(--warning)] bg-[var(--warning-soft)] transition-all duration-300"
                        title={`Estimated unscheduled: ${formatDuration(m.estimatedUnscheduledMinutes)}`}
                      />
                    )}
                    {m.scheduledMinutes > 0 && (
                      <div
                        style={{ height: `${schedPct}%` }}
                        className={cn(
                          'w-full transition-all duration-300',
                          m.overloaded ? 'bg-[var(--danger)]' : 'bg-[var(--accent)]',
                        )}
                        title={`Scheduled: ${formatDuration(m.scheduledMinutes)}`}
                      />
                    )}
                  </div>
                </div>
                <div className="text-center pb-2">
                  <p className="text-xs font-semibold text-[var(--ink-strong)]">
                    {format(m.date, 'EEE')}
                  </p>
                  <p className="text-[10.5px] text-[var(--muted)] tabular-nums">
                    {formatDuration(m.scheduledMinutes)}
                  </p>
                  {m.overloaded && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--danger)]">
                      <AlertCircle className="h-2.5 w-2.5" />
                      Heavy
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Distribution by Life Space */}
      <div className="tempo-card p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-sm font-bold text-[var(--ink-strong)]">
            Weekly distribution across Life Spaces
          </h3>
          {totalSpaceMinutes > weekScheduled && (
            <span className="text-[11px] text-[var(--muted)] tabular-nums">
              {formatDuration(totalSpaceMinutes)} total incl. overlapping sessions
            </span>
          )}
        </div>
        <div className="space-y-2.5">
          {spaces.map((sp) => {
            const mins = spaceTotals[sp.id] ?? 0;
            const pct = totalSpaceMinutes > 0 ? Math.round((mins / totalSpaceMinutes) * 100) : 0;
            return (
              <div key={sp.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--ink-strong)] flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: sp.color }} />
                    {sp.name}
                  </span>
                  <span className="tabular-nums text-[var(--muted)]">
                    {formatDuration(mins)} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: sp.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
