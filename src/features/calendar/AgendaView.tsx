import { useMemo, useState } from 'react';
import { addDays, endOfMonth, startOfDay, format, startOfMonth } from 'date-fns';
import { CalendarDays, CheckCircle2, Flag, MapPin } from 'lucide-react';
import type { Activity, CalendarBlockItem, LifeSpace, UserPreferences } from '@/types/domain';
import { cn, formatClockTime, fromDateKey, getDeadlineDate, toDateKey } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import { EmptyState, SchedulingBadge, SpacePill } from '@/components/shared/SharedComponents';
import { SourceBadge } from '@/components/shared/SourceBadge';

export function AgendaView({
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
  const openInspector = useUiStore((s) => s.openInspector);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const [rangeMode, setRangeMode] = useState<'month' | '90d' | 'all'>('90d');

  const anchor = fromDateKey(calendarDateKey);
  const start = rangeMode === 'month' ? startOfMonth(anchor) : startOfDay(anchor);
  const end =
    rangeMode === 'month'
      ? endOfMonth(anchor)
      : rangeMode === '90d'
        ? addDays(start, 90)
        : new Date(8640000000000000);

  // Collect only dates that actually have blocks or deadlines (fast across full year / all upcoming!)
  const days = useMemo(() => {
    const startMs = start.getTime();
    const endMs = end.getTime();
    const bucket = new Map<string, { date: Date; items: CalendarBlockItem[]; deadlines: Activity[] }>();

    const ensureBucket = (d: Date) => {
      const k = toDateKey(d);
      let entry = bucket.get(k);
      if (!entry) {
        entry = { date: startOfDay(d), items: [], deadlines: [] };
        bucket.set(k, entry);
      }
      return entry;
    };

    for (const b of blocks) {
      const ms = b.start.getTime();
      if (ms < startMs || ms > endMs) continue;
      ensureBucket(b.start).items.push(b);
    }

    for (const a of activities) {
      if (!a.deadline || a.status === 'archived' || a.archivedAt) continue;
      const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
      if (!dl) continue;
      const ms = dl.getTime();
      if (ms < startMs || ms > endMs) continue;
      ensureBucket(dl).deadlines.push(a);
    }

    return Array.from(bucket.values()).sort((a, b) => a.date.getTime() - b.date.getTime());
  }, [blocks, activities, start, end]);

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-medium text-[var(--muted)]">
          Showing {days.length} day{days.length === 1 ? '' : 's'} with commitments or deadlines
        </span>
        <div className="inline-flex rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1 text-xs">
          {(
            [
              { id: 'month', label: 'This month' },
              { id: '90d', label: 'Next 90 days' },
              { id: 'all', label: 'All upcoming' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              onClick={() => setRangeMode(opt.id)}
              className={cn(
                'rounded-[var(--radius-xs)] px-2.5 py-1 font-medium cursor-pointer transition-colors',
                rangeMode === opt.id
                  ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {days.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title={rangeMode === 'month' ? 'An open month ahead' : 'No upcoming items in this window'}
          description="No commitments or deadlines scheduled here yet. Capture something naturally with Ctrl+K or connect Canvas / Gmail."
          action={
            <button
              onClick={() => openQuickCapture({ date: calendarDateKey })}
              className="rounded-[var(--radius-sm)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] cursor-pointer"
            >
              Add an activity
            </button>
          }
        />
      ) : (
        days.map(({ date, items, deadlines }) => (
          <section key={toDateKey(date)} className="space-y-2.5">
            <div className="flex items-baseline gap-2.5 border-b border-[var(--border)] pb-1.5">
              <span className="font-display text-lg font-extrabold text-[var(--ink-strong)] tabular-nums">
                {format(date, 'MMM d')}
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                {format(date, 'EEEE')}
              </span>
            </div>

            <div className="space-y-2">
              {deadlines.map((dl) => (
                <button
                  key={`dl_${dl.id}`}
                  onClick={() => openInspector({ kind: 'activity', id: dl.id })}
                  className="flex w-full items-center gap-3 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--warning)_35%,transparent)] bg-[var(--warning-soft)] px-4 py-2.5 text-left hover:brightness-95 cursor-pointer"
                >
                  <Flag className="h-4 w-4 text-[var(--warning)] shrink-0" />
                  <span className="flex-1 text-sm font-semibold text-[var(--ink-strong)] truncate">
                    {dl.title}
                  </span>
                  {dl.externalSource && (
                    <SourceBadge
                      provider={dl.externalSource.provider}
                      courseName={dl.externalSource.courseName}
                    />
                  )}
                  <span className="text-xs font-medium text-[var(--warning)]">Deadline</span>
                </button>
              ))}

              {items.map((item) => {
                const space = item.activity.spaceId
                  ? spaceMap.get(item.activity.spaceId)
                  : undefined;
                return (
                  <button
                    key={item.key}
                    onClick={() =>
                      openInspector({
                        kind: 'activity',
                        id: item.activityId,
                        sessionId: item.sessionId,
                        recurrenceInstanceDate: item.recurrenceInstanceDate,
                      })
                    }
                    style={{ borderLeftColor: item.spaceColor }}
                    className={cn(
                      'flex w-full flex-wrap sm:flex-nowrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] border-l-4 bg-[var(--surface)] px-4 py-3 text-left hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-xs)] transition-all cursor-pointer',
                      !item.isFixed && 'border-dashed',
                      item.status === 'completed' && 'opacity-60',
                    )}
                  >
                    <div className="w-28 shrink-0 text-xs font-medium text-[var(--muted)] tabular-nums">
                      {item.isAllDay
                        ? 'All day'
                        : `${formatClockTime(item.start, preferences.timeFormat)} – ${formatClockTime(item.end, preferences.timeFormat)}`}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {item.status === 'completed' && (
                          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)] shrink-0" />
                        )}
                        <p
                          className={cn(
                            'text-sm font-semibold text-[var(--ink-strong)] truncate',
                            item.status === 'completed' && 'line-through',
                          )}
                        >
                          {item.title}
                        </p>
                      </div>
                      {item.location && (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-[var(--muted)] truncate">
                          <MapPin className="h-3 w-3 shrink-0" />
                          {item.location}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <SpacePill space={space} compact />
                      <SchedulingBadge type={item.schedulingType} />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
