import { useMemo, useState } from 'react';
import {
  addDays,
  differenceInMinutes,
  endOfDay,
  format,
  isAfter,
  isBefore,
  isSameDay,
  startOfDay,
} from 'date-fns';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  FolderKanban,
  MapPin,
  Moon,
  Play,
  Plus,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useReflection, useTempoSnapshot } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { useFocusStore } from '@/stores/focusStore';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { calculateDayAvailability } from '@/services/scheduling/availabilityService';
import {
  toggleActivityComplete,
  toggleDailyPriority,
  toggleSessionComplete,
} from '@/services/activities/activityService';
import { loadSampleStudentData } from '@/services/database/sampleData';
import { db } from '@/services/database/db';
import {
  cn,
  formatClockTime,
  formatDeadlineDisplay,
  formatDuration,
  getDeadlineDate,
  getGreeting,
  toDateKey,
} from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { SchedulingBadge, SpacePill } from '@/components/shared/SharedComponents';
import { SourceBadge } from '@/components/shared/SourceBadge';
import { DailyReflectionPanel } from './DailyReflectionPanel';

export function TodayPage() {
  const {
    activities,
    sessions,
    spaces,
    projects,
    milestones,
    recurrenceRules,
    preferences,
  } = useTempoSnapshot();

  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const openInspector = useUiStore((s) => s.openInspector);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const setSelectedProjectId = useUiStore((s) => s.setSelectedProjectId);
  const startFocus = useFocusStore((s) => s.start);
  const pushToast = useUndoStore((s) => s.pushToast);

  const now = new Date();
  const today = startOfDay(now);
  const todayKey = toDateKey(today);
  const reflection = useReflection(todayKey);

  const [collapseInactive, setCollapseInactive] = useState(true);
  const [reflectionOpen, setReflectionOpen] = useState(false);
  const [deadlineRange, setDeadlineRange] = useState<'30d' | '90d' | 'all'>('all');
  const [showAllDeadlines, setShowAllDeadlines] = useState(false);
  const [showPastDue, setShowPastDue] = useState(false);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);

  const todayBlocks = useMemo(
    () =>
      materializeCalendarBlocks({
        activities,
        sessions,
        rules: recurrenceRules,
        spaces,
        rangeStart: today,
        rangeEnd: endOfDay(today),
        spaceFilterIds: activeSpaceIds,
      }),
    [activities, sessions, recurrenceRules, spaces, today, activeSpaceIds],
  );

  const availability = useMemo(
    () =>
      calculateDayAvailability({
        day: today,
        blocks: todayBlocks,
        preferences,
        includeTravelBuffer: false,
        includeTentative: false,
        minSlotMinutes: 20,
      }),
    [today, todayBlocks, preferences],
  );

  // Up Next: first uncompleted timed block starting now or in the future
  const upNext = useMemo(() => {
    const timed = todayBlocks.filter((b) => !b.isAllDay && b.status !== 'completed');
    const ongoing = timed.find(
      (b) => !isAfter(b.start, now) && isAfter(b.end, now),
    );
    if (ongoing) return ongoing;
    return timed.find((b) => isAfter(b.start, now)) ?? null;
  }, [todayBlocks, now]);

  // Interleaved chronological timeline entries (blocks + explicit free time windows)
  const timelineEntries = useMemo(() => {
    type Entry =
      | { kind: 'block'; start: Date; end: Date; block: (typeof todayBlocks)[number] }
      | { kind: 'free'; start: Date; end: Date; durationMinutes: number };

    const entries: Entry[] = todayBlocks
      .filter((b) => !b.isAllDay)
      .map((b) => ({ kind: 'block', start: b.start, end: b.end, block: b }));

    for (const slot of availability.freeSlots) {
      if (collapseInactive && isBefore(slot.end, now) && !isSameDay(slot.end, addDays(today, 1))) {
        // Still allow expanding past slots if desired
        continue;
      }
      entries.push({
        kind: 'free',
        start: slot.start,
        end: slot.end,
        durationMinutes: slot.durationMinutes,
      });
    }

    return entries.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [todayBlocks, availability.freeSlots, collapseInactive, now, today]);

  // Split deadlines into Upcoming (never crowded out by past due!) vs Past Due
  const { upcomingDeadlines, pastDueDeadlines } = useMemo(() => {
    const limitMs =
      deadlineRange === '30d'
        ? addDays(endOfDay(today), 30).getTime()
        : deadlineRange === '90d'
          ? addDays(endOfDay(today), 90).getTime()
          : Infinity;
    const todayStartMs = startOfDay(today).getTime();

    const filtered = activities
      .filter((a) => {
        if (!a.deadline || a.status === 'completed' || a.status === 'archived' || a.archivedAt)
          return false;
        if (activeSpaceIds.length > 0 && (!a.spaceId || !activeSpaceIds.includes(a.spaceId)))
          return false;
        return Boolean(getDeadlineDate(a.deadline, a.deadlineHasTime));
      })
      .sort((a, b) => {
        const da = getDeadlineDate(a.deadline, a.deadlineHasTime)?.getTime() ?? 0;
        const dbDate = getDeadlineDate(b.deadline, b.deadlineHasTime)?.getTime() ?? 0;
        return da - dbDate;
      });

    const upcoming = filtered.filter((a) => {
      const ms = getDeadlineDate(a.deadline, a.deadlineHasTime)?.getTime() ?? 0;
      return ms >= todayStartMs && ms <= limitMs;
    });
    const pastDue = filtered.filter((a) => {
      const ms = getDeadlineDate(a.deadline, a.deadlineHasTime)?.getTime() ?? 0;
      return ms < todayStartMs;
    });
    return { upcomingDeadlines: upcoming, pastDueDeadlines: pastDue };
  }, [activities, today, activeSpaceIds, deadlineRange]);

  // Active priorities (linked directly to existing Activity records!)
  const priorityIds = reflection?.priorityActivityIds ?? [];
  const priorityActivities = priorityIds
    .map((id) => activities.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const remainingTasksCount = activities.filter(
    (a) =>
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.archivedAt &&
      (activeSpaceIds.length === 0 || (a.spaceId && activeSpaceIds.includes(a.spaceId))),
  ).length;

  const completedTodayCount =
    todayBlocks.filter((b) => b.status === 'completed').length +
    priorityActivities.filter((a) => a.status === 'completed').length;
  const totalTodayTarget = todayBlocks.length + priorityActivities.length;
  const completionPct =
    totalTodayTarget > 0 ? Math.round((completedTodayCount / totalTodayTarget) * 100) : 0;

  const activeProjects = projects.filter((p) => p.status === 'active').slice(0, 4);
  const candidatePriorities = activities.filter(
    (a) =>
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.archivedAt &&
      !priorityIds.includes(a.id) &&
      !a.recurrenceRuleId,
  );

  const showSampleBanner =
    activities.length === 0 && !preferences.sampleDataDismissed;

  const greetingName = preferences.userName.trim() ? `, ${preferences.userName.trim()}` : '';

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Editorial Header */}
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="flex flex-wrap items-end justify-between gap-4 pb-5 border-b border-[var(--border)]"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-strong)] flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5" />
            {format(today, 'EEEE · MMMM d, yyyy')}
          </p>
          <h1 className="mt-1.5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-strong)]">
            {`${getGreeting(now)}${greetingName}.`}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {availability.availableMinutes > 0
              ? `You have ${formatDuration(availability.availableMinutes)} of open breathing room inside your planning hours.`
              : 'Your planning window is fully spoken for today.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReflectionOpen(true)}
          >
            <Moon className="h-3.5 w-3.5" />
            Evening Reflection
          </Button>
          <Button variant="primary" size="sm" onClick={() => openQuickCapture({ date: todayKey })}>
            <Plus className="h-4 w-4" />
            Quick Capture
          </Button>
        </div>
      </motion.header>

      {/* Optional Sample Student Week Banner (shown only on empty workspace) */}
      {showSampleBanner && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-lg)] border border-[var(--free-border)] bg-[var(--free-bg)] p-4">
          <div className="space-y-1 max-w-xl">
            <p className="font-display text-sm font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[var(--accent-strong)]" />
              Welcome to Tempo — start blank or explore a sample week
            </p>
            <p className="text-xs text-[var(--muted)]">
              Load an optional, clearly marked university student week (classes, linked project sessions, routines, and deadlines). You can remove it anytime in Settings.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                void db.userPreferences.update('default', {
                  sampleDataDismissed: true,
                  updatedAt: new Date().toISOString(),
                })
              }
            >
              Keep empty
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                await loadSampleStudentData(new Date());
                pushToast({ message: 'Loaded sample student week', tone: 'success' });
              }}
            >
              Load sample week
            </Button>
          </div>
        </div>
      )}

      {/* Daily Overview Metrics Strip */}
      <section aria-label="Daily overview" className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="tempo-card p-3.5 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Scheduled
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(availability.busyMinutes)}
          </p>
        </div>
        <div className="tempo-card p-3.5 sm:p-4 border-[var(--free-border)] bg-[var(--free-bg)]">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-strong)]">
            Available
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--accent-strong)] tabular-nums">
            {formatDuration(availability.availableMinutes)}
          </p>
        </div>
        <div className="tempo-card p-3.5 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Open tasks
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {remainingTasksCount}
          </p>
        </div>
        <div className="tempo-card p-3.5 sm:p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Upcoming deadlines
          </p>
          <p className="mt-1 font-display text-2xl font-extrabold text-[var(--warning)] tabular-nums">
            {upcomingDeadlines.length}
          </p>
        </div>
        <div className="tempo-card p-3.5 sm:p-4 col-span-2 lg:col-span-1 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold uppercase tracking-wider text-[var(--muted)]">
              Progress
            </span>
            <span className="font-bold text-[var(--ink-strong)] tabular-nums">{completionPct}%</span>
          </div>
          <Progress value={completionPct} className="mt-2" label="Daily completion progress" />
        </div>
      </section>

      {/* Main Asymmetric Editorial Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Up Next + Daily Timeline (7 cols) */}
        <div className="lg:col-span-7 space-y-5">
          {/* Up Next Card */}
          <section className="tempo-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--accent-strong)]">
                Up Next
              </span>
              {upNext && (
                <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
                  {differenceInMinutes(upNext.start, now) <= 0
                    ? 'Happening now'
                    : `In ${formatDuration(differenceInMinutes(upNext.start, now))}`}
                </span>
              )}
            </div>
            {upNext ? (
              <div className="p-4 sm:p-5 flex flex-wrap sm:flex-nowrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <button
                    onClick={() =>
                      openInspector({
                        kind: 'activity',
                        id: upNext.activityId,
                        sessionId: upNext.sessionId,
                        recurrenceInstanceDate: upNext.recurrenceInstanceDate,
                      })
                    }
                    className="font-display text-lg font-bold text-[var(--ink-strong)] hover:text-[var(--accent-strong)] text-left cursor-pointer"
                  >
                    {upNext.title}
                  </button>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                    <span className="flex items-center gap-1 font-medium text-[var(--ink)] tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                      {formatClockTime(upNext.start, preferences.timeFormat)} –{' '}
                      {formatClockTime(upNext.end, preferences.timeFormat)}
                    </span>
                    <SpacePill
                      space={upNext.activity.spaceId ? spaceMap.get(upNext.activity.spaceId) : undefined}
                      compact
                    />
                    {upNext.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {upNext.location}
                      </span>
                    )}
                  </div>
                </div>
                <Button
                  variant="soft"
                  size="sm"
                  onClick={() => startFocus(upNext.activityId, upNext.title, upNext.sessionId)}
                >
                  <Play className="h-3.5 w-3.5" />
                  Focus
                </Button>
              </div>
            ) : (
              <div className="p-5 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink-strong)]">
                    Nothing left on the clock today
                  </p>
                  <p className="text-xs text-[var(--muted)] mt-0.5">
                    Rest, read, or pull something from your Inbox when you feel ready.
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveNav('inbox')}>
                  View Inbox
                </Button>
              </div>
            )}
          </section>

          {/* Daily Timeline with Explicit Free Time */}
          <section className="tempo-card p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
                  Daily Timeline
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Commitments and open pockets side by side.
                </p>
              </div>
              <button
                onClick={() => setCollapseInactive((v) => !v)}
                className="text-xs font-medium text-[var(--accent-strong)] hover:underline cursor-pointer"
              >
                {collapseInactive ? 'Show earlier gaps' : 'Hide past gaps'}
              </button>
            </div>

            {timelineEntries.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-[var(--ink-strong)]">
                  A completely open day
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Click below to gently block time for what matters most.
                </p>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => openQuickCapture({ date: todayKey, startTime: '10:00' })}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Plan a block
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {timelineEntries.map((entry, idx) => {
                  if (entry.kind === 'free') {
                    return (
                      <button
                        key={`free_${idx}`}
                        onClick={() =>
                          openQuickCapture({
                            date: todayKey,
                            startTime: format(entry.start, 'HH:mm'),
                            estimatedDuration: Math.min(90, entry.durationMinutes),
                          })
                        }
                        className="group flex w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] px-3.5 py-2.5 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-24 shrink-0 text-[11px] font-medium text-[var(--accent-strong)] tabular-nums">
                            {formatClockTime(entry.start, preferences.timeFormat)} –{' '}
                            {formatClockTime(entry.end, preferences.timeFormat)}
                          </span>
                          <span className="text-xs font-semibold text-[var(--accent-strong)]">
                            {formatDuration(entry.durationMinutes)} free
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent-strong)] opacity-75 group-hover:opacity-100">
                          <Plus className="h-3 w-3" />
                          Plan here
                        </span>
                      </button>
                    );
                  }

                  const b = entry.block;
                  const isDone = b.status === 'completed';
                  return (
                    <div
                      key={b.key}
                      style={{ borderLeftColor: b.spaceColor }}
                      className={cn(
                        'flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border)] border-l-4 bg-[var(--surface)] px-3.5 py-3 transition-all hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-xs)]',
                        !b.isFixed && 'border-dashed',
                        b.schedulingType === 'tentative' && 'tempo-hatch',
                        isDone && 'opacity-60',
                      )}
                    >
                      <button
                        onClick={async () => {
                          if (b.sessionId) {
                            await toggleSessionComplete(b.sessionId);
                          } else {
                            await toggleActivityComplete(b.activityId);
                          }
                        }}
                        aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                        className="mt-0.5 text-[var(--accent-strong)] cursor-pointer shrink-0"
                      >
                        {isDone ? (
                          <CheckCircle2 className="h-4 w-4" />
                        ) : (
                          <Circle className="h-4 w-4 text-[var(--muted)] hover:text-[var(--accent-strong)]" />
                        )}
                      </button>

                      <button
                        onClick={() =>
                          openInspector({
                            kind: 'activity',
                            id: b.activityId,
                            sessionId: b.sessionId,
                            recurrenceInstanceDate: b.recurrenceInstanceDate,
                          })
                        }
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p
                            className={cn(
                              'text-sm font-semibold text-[var(--ink-strong)] truncate',
                              isDone && 'line-through',
                            )}
                          >
                            {b.title}
                          </p>
                          <SchedulingBadge type={b.schedulingType} />
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                          <span>
                            {formatClockTime(b.start, preferences.timeFormat)} –{' '}
                            {formatClockTime(b.end, preferences.timeFormat)}
                          </span>
                          {b.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {b.location}
                            </span>
                          )}
                        </div>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Priorities, Deadlines, Active Projects (5 cols) */}
        <div className="lg:col-span-5 space-y-5">
          {/* Daily Priorities (up to 3, linked directly to existing Activities) */}
          <section className="tempo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-[var(--accent-strong)]" />
                  Today’s Priorities
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Up to three anchors linked directly to your activities.
                </p>
              </div>
              <span className="text-xs font-semibold text-[var(--muted)] tabular-nums">
                {priorityActivities.length}/3
              </span>
            </div>

            {priorityActivities.length > 0 && (
              <div className="space-y-2">
                {priorityActivities.map((act, idx) => {
                  const done = act.status === 'completed';
                  return (
                    <div
                      key={act.id}
                      className={cn(
                        'flex items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2',
                        done && 'opacity-60',
                      )}
                    >
                      <button
                        onClick={() => void toggleActivityComplete(act.id)}
                        aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border cursor-pointer',
                          done
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface)] text-transparent',
                        )}
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </button>
                      <button
                        onClick={() => openInspector({ kind: 'activity', id: act.id })}
                        className={cn(
                          'min-w-0 flex-1 text-left text-sm font-medium text-[var(--ink-strong)] truncate cursor-pointer',
                          done && 'line-through',
                        )}
                      >
                        <span className="text-[var(--accent-strong)] font-bold mr-1.5 tabular-nums">
                          {idx + 1}.
                        </span>
                        {act.title}
                      </button>
                      <button
                        onClick={() => void toggleDailyPriority(todayKey, act.id)}
                        aria-label="Remove priority"
                        className="text-[11px] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {priorityActivities.length < 3 && candidatePriorities.length > 0 && (
              <div className="pt-1">
                <select
                  defaultValue=""
                  aria-label="Choose a priority activity"
                  onChange={async (e) => {
                    const id = e.target.value;
                    if (!id) return;
                    await toggleDailyPriority(todayKey, id);
                    e.target.value = '';
                  }}
                  className="h-8 w-full rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-transparent px-2.5 text-xs text-[var(--muted)] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                >
                  <option value="">+ Link an existing activity as a priority...</option>
                  {candidatePriorities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          {/* Upcoming Deadlines */}
          <section className="tempo-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
                <Flag className="h-4 w-4 text-[var(--warning)]" />
                Upcoming Deadlines
              </h2>
              <div className="inline-flex rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5 text-[10.5px]">
                {(
                  [
                    { id: '30d', label: '30d' },
                    { id: '90d', label: '90d' },
                    { id: 'all', label: 'All' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setDeadlineRange(opt.id)}
                    className={cn(
                      'rounded-[4px] px-2 py-0.5 font-semibold cursor-pointer transition-colors',
                      deadlineRange === opt.id
                        ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {upcomingDeadlines.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                No upcoming deadlines in this window.
              </p>
            ) : (
              <div className="space-y-2">
                {(showAllDeadlines ? upcomingDeadlines : upcomingDeadlines.slice(0, 6)).map((dl) => {
                  const dlDate = getDeadlineDate(dl.deadline, dl.deadlineHasTime);
                  const daysAway = dlDate
                    ? Math.ceil((dlDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
                    : 0;
                  const urgent = daysAway <= 2;
                  return (
                    <button
                      key={dl.id}
                      onClick={() => openInspector({ kind: 'activity', id: dl.id })}
                      className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-left hover:border-[var(--warning)] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                          {dl.title}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] text-[var(--muted)] tabular-nums">
                            {formatDeadlineDisplay(dl.deadline, dl.deadlineHasTime, preferences.timeFormat)}
                          </span>
                          {dl.externalSource && (
                            <SourceBadge
                              provider={dl.externalSource.provider}
                              courseName={dl.externalSource.courseName}
                            />
                          )}
                        </div>
                      </div>
                      <Badge variant={urgent ? 'danger' : 'warning'} className="shrink-0 tabular-nums">
                        {daysAway <= 0 ? 'Today' : `${daysAway}d`}
                      </Badge>
                    </button>
                  );
                })}
                {upcomingDeadlines.length > 6 && (
                  <button
                    onClick={() => setShowAllDeadlines((v) => !v)}
                    className="w-full rounded-[var(--radius-xs)] py-1.5 text-xs font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
                  >
                    {showAllDeadlines
                      ? 'Show fewer'
                      : `Show all (${upcomingDeadlines.length})`}
                  </button>
                )}
              </div>
            )}

            {pastDueDeadlines.length > 0 && (
              <div className="pt-2 border-t border-[var(--border)] space-y-2">
                <button
                  onClick={() => setShowPastDue((v) => !v)}
                  className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer flex items-center gap-1.5"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--danger)]" />
                  {showPastDue ? 'Hide' : 'Show'} {pastDueDeadlines.length} past due
                </button>
                {showPastDue && (
                  <div className="space-y-1.5">
                    {pastDueDeadlines.map((dl) => (
                      <button
                        key={dl.id}
                        onClick={() => openInspector({ kind: 'activity', id: dl.id })}
                        className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--danger)_25%,transparent)] bg-[var(--danger-soft)] px-3 py-2 text-left cursor-pointer opacity-90 hover:opacity-100"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                            {dl.title}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-[var(--muted)] tabular-nums">
                              {formatDeadlineDisplay(dl.deadline, dl.deadlineHasTime, preferences.timeFormat)}
                            </span>
                            {dl.externalSource && (
                              <SourceBadge
                                provider={dl.externalSource.provider}
                                courseName={dl.externalSource.courseName}
                              />
                            )}
                          </div>
                        </div>
                        <Badge variant="danger" className="shrink-0">Past due</Badge>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Active Projects */}
          <section className="tempo-card p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
                <FolderKanban className="h-4 w-4 text-[var(--accent-strong)]" />
                Active Projects
              </h2>
              <button
                onClick={() => setActiveNav('projects')}
                className="flex items-center gap-1 text-xs font-medium text-[var(--accent-strong)] hover:underline cursor-pointer"
              >
                All <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            {activeProjects.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                No active projects yet. Create one in Projects to link tasks, milestones, and work sessions.
              </p>
            ) : (
              <div className="space-y-3">
                {activeProjects.map((proj) => {
                  const pTasks = activities.filter(
                    (a) => a.projectId === proj.id && a.status !== 'archived' && !a.archivedAt,
                  );
                  const doneCount = pTasks.filter((a) => a.status === 'completed').length;
                  const pct = pTasks.length > 0 ? Math.round((doneCount / pTasks.length) * 100) : 0;
                  const nextTask = pTasks.find((a) => a.status !== 'completed');
                  const nextMs = milestones
                    .filter((m) => m.projectId === proj.id && m.status === 'pending')
                    .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))[0];

                  return (
                    <button
                      key={proj.id}
                      onClick={() => {
                        setSelectedProjectId(proj.id);
                        setActiveNav('projects');
                      }}
                      className="block w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-left hover:border-[var(--accent)] transition-colors cursor-pointer space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[var(--ink-strong)] truncate">
                          {proj.title}
                        </span>
                        <span className="text-xs font-bold text-[var(--muted)] tabular-nums">
                          {pct}%
                        </span>
                      </div>
                      <Progress value={pct} color={proj.color} />
                      <div className="flex flex-col gap-0.5 text-[11px] text-[var(--muted)]">
                        {nextMs && (
                          <span className="truncate">
                            Next milestone: <strong className="text-[var(--ink)]">{nextMs.title}</strong>
                          </span>
                        )}
                        {nextTask && (
                          <span className="truncate">
                            Up next: <strong className="text-[var(--ink)]">{nextTask.title}</strong>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      <DailyReflectionPanel
        open={reflectionOpen}
        onOpenChange={setReflectionOpen}
        dateKey={todayKey}
      />
    </div>
  );
}
