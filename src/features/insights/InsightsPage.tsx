import { useMemo, useState } from 'react';
import { addDays, differenceInMinutes, endOfWeek, format, isSameDay, startOfDay, startOfWeek, subDays } from 'date-fns';
import { CalendarPlus, CheckCircle2, Clock, Flag, Flame, Play, Zap } from 'lucide-react';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { calculateDayAvailability } from '@/services/scheduling/availabilityService';
import { db } from '@/services/database/db';
import { useUiStore } from '@/stores/uiStore';
import { useFocusStore } from '@/stores/focusStore';
import { cn, formatDuration, getDeadlineDate, toDateKey } from '@/lib/utils';
import type { EnergyLevel } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input, SelectNative } from '@/components/ui/input';
import { SpacePill } from '@/components/shared/SharedComponents';

export function InsightsPage() {
  const { activities, sessions, spaces, projects, recurrenceRules, focusSessions, preferences } =
    useTempoSnapshot();
  const openInspector = useUiStore((s) => s.openInspector);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const startFocus = useFocusStore((s) => s.start);

  const [energyQuery, setEnergyQuery] = useState<'all' | EnergyLevel>('all');
  const [maxMinutesQuery, setMaxMinutesQuery] = useState<number>(120);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const today = startOfDay(new Date());
  const ws = startOfWeek(today, { weekStartsOn: preferences.weekStart });
  const we = endOfWeek(today, { weekStartsOn: preferences.weekStart });

  const weekBlocks = useMemo(
    () =>
      materializeCalendarBlocks({
        activities,
        sessions,
        rules: recurrenceRules,
        spaces,
        rangeStart: ws,
        rangeEnd: we,
      }),
    [activities, sessions, recurrenceRules, spaces, ws, we],
  );

  // Scheduled & actual minutes per Life Space this week
  const spaceStats = useMemo(() => {
    const scheduled: Record<string, number> = {};
    const actual: Record<string, number> = {};

    for (const b of weekBlocks) {
      if (b.isAllDay) continue;
      const sp = b.activity.spaceId ?? 'unassigned';
      const dur = Math.max(0, differenceInMinutes(b.end, b.start));
      scheduled[sp] = (scheduled[sp] ?? 0) + dur;
      if (b.status === 'completed') {
        actual[sp] = (actual[sp] ?? 0) + (b.session?.actualDuration ?? dur);
      }
    }

    for (const fs of focusSessions) {
      const started = new Date(fs.startedAt);
      if (started >= ws && started <= we) {
        const act = activities.find((a) => a.id === fs.activityId);
        const sp = act?.spaceId ?? 'unassigned';
        actual[sp] = (actual[sp] ?? 0) + fs.durationMinutes;
      }
    }

    return { scheduled, actual };
  }, [weekBlocks, focusSessions, activities, ws, we]);

  const totalWeekScheduled = Object.values(spaceStats.scheduled).reduce((a, b) => a + b, 0);
  const totalWeekActual = Object.values(spaceStats.actual).reduce((a, b) => a + b, 0);
  const totalWeekAvailable = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const day = addDays(ws, i);
        const dBlocks = weekBlocks.filter((b) => isSameDay(b.start, day));
        return calculateDayAvailability({ day, blocks: dBlocks, preferences }).availableMinutes;
      }).reduce((a, b) => a + b, 0),
    [ws, weekBlocks, preferences],
  );

  // Life Heatmap (last 10 weeks = 70 days) — calm, neutral framing (busier != better)
  const heatmapDays = useMemo(() => {
    const start = subDays(today, 69);
    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: start,
      rangeEnd: today,
    });
    const dayMins = new Map<string, number>();
    for (const b of blocks) {
      if (b.isAllDay) continue;
      const k = toDateKey(b.start);
      dayMins.set(k, (dayMins.get(k) ?? 0) + Math.max(0, differenceInMinutes(b.end, b.start)));
    }
    return Array.from({ length: 70 }, (_, idx) => {
      const d = addDays(start, idx);
      const k = toDateKey(d);
      const mins = dayMins.get(k) ?? 0;
      return { date: d, key: k, minutes: mins };
    });
  }, [today, activities, sessions, recurrenceRules, spaces]);

  // Weekly Review
  const completedThisWeek = activities.filter((a) => {
    if (!a.completedAt) return false;
    const d = new Date(a.completedAt);
    return d >= ws && d <= we;
  });
  const unfinishedOpen = activities.filter(
    (a) => a.status !== 'completed' && a.status !== 'archived' && !a.archivedAt && !a.recurrenceRuleId,
  );
  const upcomingDeadlines = activities
    .filter((a) => {
      if (!a.deadline || a.status === 'completed' || a.status === 'archived') return false;
      const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
      return dl ? dl >= today && dl <= addDays(today, 14) : false;
    })
    .slice(0, 5);

  // Energy-aware task finder
  const energyMatches = useMemo(
    () =>
      unfinishedOpen.filter((a) => {
        if (energyQuery !== 'all' && a.energyLevel !== energyQuery) return false;
        if (a.estimatedDuration && a.estimatedDuration > maxMinutesQuery) return false;
        return true;
      }),
    [unfinishedOpen, energyQuery, maxMinutesQuery],
  );

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
          Insights
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Understand how your time flows across your week—without equating busyness with success.
        </p>
      </header>

      {/* Weekly Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Scheduled this week
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(totalWeekScheduled)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Actual recorded
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--accent-strong)] tabular-nums">
            {formatDuration(totalWeekActual)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Available open time
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(totalWeekAvailable)}
          </p>
        </div>
        <div className="tempo-card p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Completed tasks
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--success)] tabular-nums">
            {completedThisWeek.length}
          </p>
        </div>
      </div>

      {/* Time Distribution & Editable Weekly Budgets */}
      <section className="tempo-card p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
            Time Distribution & Weekly Budgets
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Optional weekly budgets per Life Space comparing planned target, scheduled time, and actual recorded time.
          </p>
        </div>

        <div className="space-y-4">
          {spaces.map((sp) => {
            const sched = spaceStats.scheduled[sp.id] ?? 0;
            const act = spaceStats.actual[sp.id] ?? 0;
            const budget = sp.weeklyBudgetMinutes ?? 0;
            const maxBar = Math.max(budget, sched, act, 60);
            const remaining = budget > 0 ? Math.max(0, budget - Math.max(sched, act)) : 0;

            return (
              <div
                key={sp.id}
                className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sp.color }} />
                    <span className="text-sm font-semibold text-[var(--ink-strong)]">{sp.name}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                    <span>Budget (hrs/wk)</span>
                    <Input
                      type="number"
                      min={0}
                      max={80}
                      value={budget ? Math.round(budget / 60) : ''}
                      placeholder="—"
                      onChange={(e) => {
                        const hrs = parseFloat(e.target.value);
                        void db.lifeSpaces.update(sp.id, {
                          weeklyBudgetMinutes: Number.isFinite(hrs) && hrs >= 0 ? Math.round(hrs * 60) : undefined,
                          updatedAt: new Date().toISOString(),
                        });
                      }}
                      className="h-7 w-16 text-xs tabular-nums text-center"
                    />
                  </div>
                </div>

                <div className="relative h-2.5 w-full rounded-full bg-[var(--surface)] border border-[var(--border)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300 opacity-40"
                    style={{ width: `${(sched / maxBar) * 100}%`, backgroundColor: sp.color }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
                    style={{ width: `${(act / maxBar) * 100}%`, backgroundColor: sp.color }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)] tabular-nums">
                  <span>
                    Scheduled: <strong className="text-[var(--ink)]">{formatDuration(sched)}</strong> · Actual:{' '}
                    <strong className="text-[var(--ink)]">{formatDuration(act)}</strong>
                  </span>
                  {budget > 0 && (
                    <span>
                      Remaining budget: <strong className="text-[var(--accent-strong)]">{formatDuration(remaining)}</strong> of {formatDuration(budget)}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Energy-Aware Finder */}
        <section className="tempo-card p-5 space-y-3.5">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-[var(--accent-strong)]" />
              Energy-Aware Finder
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Match an open activity to how you feel right now and the time you have.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--muted)]">Current energy</span>
              <SelectNative
                value={energyQuery}
                onChange={(e) => setEnergyQuery(e.target.value as 'all' | EnergyLevel)}
                className="h-8 text-xs"
              >
                <option value="all">Any energy</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </SelectNative>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-medium text-[var(--muted)]">Available time</span>
              <SelectNative
                value={String(maxMinutesQuery)}
                onChange={(e) => setMaxMinutesQuery(parseInt(e.target.value, 10))}
                className="h-8 text-xs tabular-nums"
              >
                <option value="30">Up to 30m</option>
                <option value="60">Up to 1h</option>
                <option value="120">Up to 2h</option>
                <option value="480">Any length</option>
              </SelectNative>
            </label>
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto tempo-scroll">
            {energyMatches.length === 0 ? (
              <p className="text-xs text-[var(--muted)] italic py-3">
                No tasks match this energy and time window. Maybe enjoy some rest!
              </p>
            ) : (
              energyMatches.slice(0, 8).map((act) => (
                <div
                  key={act.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
                >
                  <button
                    onClick={() => openInspector({ kind: 'activity', id: act.id })}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="font-semibold text-[var(--ink-strong)] truncate">{act.title}</p>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10.5px] text-[var(--muted)]">
                      <SpacePill space={act.spaceId ? spaceMap.get(act.spaceId) : undefined} compact />
                      {act.estimatedDuration && (
                        <span className="flex items-center gap-0.5 tabular-nums">
                          <Clock className="h-2.5 w-2.5" />
                          {formatDuration(act.estimatedDuration)}
                        </span>
                      )}
                    </div>
                  </button>
                  <button
                    onClick={() => startFocus(act.id, act.title)}
                    aria-label={`Focus on ${act.title}`}
                    className="rounded-full p-1.5 text-[var(--accent-strong)] hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Weekly Review Snapshot */}
        <section className="tempo-card p-5 space-y-3.5">
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-[var(--accent-strong)]" />
            Weekly Review
          </h2>

          <div className="space-y-3 text-xs">
            <div>
              <p className="font-semibold text-[var(--ink-strong)] mb-1 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
                Completed ({completedThisWeek.length})
              </p>
              {completedThisWeek.length === 0 ? (
                <p className="text-[var(--muted)]">Nothing checked off yet this week.</p>
              ) : (
                <ul className="space-y-0.5 text-[var(--ink)]">
                  {completedThisWeek.slice(0, 4).map((a) => (
                    <li key={a.id} className="truncate">• {a.title}</li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="font-semibold text-[var(--ink-strong)] mb-1 flex items-center gap-1">
                <Flag className="h-3.5 w-3.5 text-[var(--warning)]" />
                Approaching deadlines ({upcomingDeadlines.length})
              </p>
              {upcomingDeadlines.length === 0 ? (
                <p className="text-[var(--muted)]">Clear horizon for the next 2 weeks.</p>
              ) : (
                <div className="space-y-1">
                  {upcomingDeadlines.map((d) => (
                    <div key={d.id} className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => openInspector({ kind: 'activity', id: d.id })}
                        className="truncate hover:underline cursor-pointer"
                      >
                        {d.title}
                      </button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-6 px-2 text-[10.5px]"
                        onClick={() => openFindTime(d.id)}
                      >
                        <CalendarPlus className="h-3 w-3" />
                        Prep
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <p className="font-semibold text-[var(--ink-strong)] mb-1">
                Active projects ({projects.filter((p) => p.status === 'active').length})
              </p>
              <div className="space-y-1">
                {projects
                  .filter((p) => p.status === 'active')
                  .slice(0, 3)
                  .map((p) => {
                    const pTasks = activities.filter((a) => a.projectId === p.id && !a.archivedAt);
                    const done = pTasks.filter((t) => t.status === 'completed').length;
                    const pct = pTasks.length ? Math.round((done / pTasks.length) * 100) : 0;
                    return (
                      <div key={p.id} className="flex items-center justify-between text-[var(--muted)]">
                        <span className="truncate">{p.title}</span>
                        <span className="tabular-nums font-semibold text-[var(--ink-strong)]">
                          {pct}%
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Neutral Calendar Life Heatmap */}
      <section className="tempo-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
              Activity Rhythm (Last 10 weeks)
            </h2>
            <p className="text-xs text-[var(--muted)]">
              A gentle snapshot of scheduled activity density—lighter days are just as valuable as fuller ones.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--muted)]">
            <span>Lighter</span>
            {[0.08, 0.28, 0.52, 0.78].map((op, i) => (
              <span
                key={i}
                className="h-3 w-3 rounded-[3px] border border-[var(--border)]"
                style={{
                  backgroundColor: `color-mix(in srgb, var(--accent) ${Math.round(op * 100)}%, var(--surface-subtle))`,
                }}
              />
            ))}
            <span>Fuller</span>
          </div>
        </div>

        <div className="grid grid-cols-10 sm:grid-cols-14 gap-1.5">
          {heatmapDays.map((d) => {
            const level =
              d.minutes === 0 ? 0 : d.minutes < 90 ? 1 : d.minutes < 210 ? 2 : d.minutes < 360 ? 3 : 4;
            const mixes = [0, 22, 42, 66, 92];
            return (
              <div
                key={d.key}
                title={`${format(d.date, 'MMM d, yyyy')}: ${formatDuration(d.minutes)} scheduled`}
                className={cn(
                  'aspect-square rounded-[4px] border border-[var(--border)] transition-transform hover:scale-110',
                )}
                style={{
                  backgroundColor:
                    level === 0
                      ? 'var(--surface-subtle)'
                      : `color-mix(in srgb, var(--accent) ${mixes[level]}%, var(--surface-subtle))`,
                }}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
