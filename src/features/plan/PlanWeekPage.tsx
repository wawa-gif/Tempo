import { useMemo, useState } from 'react';
import {
  addDays,
  differenceInMinutes,
  format,
  isSameDay,
  parseISO,
  startOfDay,
  startOfWeek,
} from 'date-fns';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Flag,
  GripVertical,
  Layers,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import {
  calculateDayAvailability,
  findSplitSchedulePlan,
} from '@/services/scheduling/availabilityService';
import {
  createScheduledSession,
  deleteScheduledSession,
  restoreScheduledSession,
} from '@/services/activities/activityService';
import {
  cn,
  formatClockTime,
  formatDuration,
  fromDateKey,
  getDeadlineDate,
  toDateKey,
} from '@/lib/utils';
import type { Activity, AvailableSlot, PriorityLevel } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SpacePill } from '@/components/shared/SharedComponents';

const PRIORITY_RANK: Record<PriorityLevel, number> = {
  high: 0,
  medium: 1,
  low: 2,
  none: 3,
};

export function PlanWeekPage() {
  const { activities, sessions, recurrenceRules, spaces, projects, preferences } =
    useTempoSnapshot();
  const planMode = useUiStore((s) => s.planMode);
  const setPlanMode = useUiStore((s) => s.setPlanMode);
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const openInspector = useUiStore((s) => s.openInspector);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const openAssignmentPrep = useUiStore((s) => s.openAssignmentPrep);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [listFilter, setListFilter] = useState<'all' | 'inbox' | 'projects' | 'deadlines'>('all');
  const [sortBy, setSortBy] = useState<'priority' | 'deadline' | 'duration'>('priority');
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [draggedActivityId, setDraggedActivityId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);

  const today = startOfDay(new Date());
  const [customStart, setCustomStart] = useState(toDateKey(today));
  const [customEnd, setCustomEnd] = useState(toDateKey(addDays(today, 4)));

  const { rangeDays, rangeStart, rangeEnd } = useMemo(() => {
    let start = today;
    let count = 7;
    if (planMode === 'today') {
      start = today;
      count = 1;
    } else if (planMode === 'this_week') {
      start = startOfWeek(today, { weekStartsOn: preferences.weekStart });
      count = 7;
    } else if (planMode === 'next_week') {
      start = addDays(startOfWeek(today, { weekStartsOn: preferences.weekStart }), 7);
      count = 7;
    } else {
      const s = fromDateKey(customStart);
      const e = fromDateKey(customEnd);
      start = s;
      const diff = Math.max(
        1,
        Math.min(14, Math.round((e.getTime() - s.getTime()) / (24 * 60 * 60 * 1000)) + 1),
      );
      count = diff;
    }
    const days = Array.from({ length: count }, (_, idx) => addDays(start, idx));
    return {
      rangeDays: days,
      rangeStart: start,
      rangeEnd: days[days.length - 1] ?? start,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planMode, preferences.weekStart, customStart, customEnd, toDateKey(today)]);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const blocks = useMemo(
    () =>
      materializeCalendarBlocks({
        activities,
        sessions,
        rules: recurrenceRules,
        spaces,
        rangeStart,
        rangeEnd: addDays(rangeEnd, 1),
        spaceFilterIds: activeSpaceIds,
      }),
    [activities, sessions, recurrenceRules, spaces, rangeStart, rangeEnd, activeSpaceIds],
  );

  // Scheduled minutes already committed per activity (prevents double-counting!)
  const scheduledByActivity = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of sessions) {
      if (s.status === 'cancelled') continue;
      const dur = Math.max(0, differenceInMinutes(parseISO(s.endTime), parseISO(s.startTime)));
      map.set(s.activityId, (map.get(s.activityId) ?? 0) + dur);
    }
    return map;
  }, [sessions]);

  // Day-by-day availability metrics
  const daySummaries = useMemo(
    () =>
      rangeDays.map((day) => {
        const dayBlocks = blocks.filter((b) => isSameDay(b.start, day) && !b.isAllDay);
        const availability = calculateDayAvailability({
          day,
          blocks: dayBlocks,
          preferences,
          includeTentative: false,
          minSlotMinutes: 15,
        });
        const deadlines = activities.filter((a) => {
          if (a.status === 'completed' || a.status === 'archived' || !a.deadline) return false;
          if (activeSpaceIds.length > 0 && (!a.spaceId || !activeSpaceIds.includes(a.spaceId))) {
            return false;
          }
          const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
          return dl ? isSameDay(dl, day) : false;
        });
        return { day, dateKey: toDateKey(day), dayBlocks, availability, deadlines };
      }),
    [rangeDays, blocks, preferences, activities, activeSpaceIds],
  );

  // Candidate unscheduled / partially scheduled activities
  const backlogItems = useMemo(() => {
    const list = activities
      .filter((a) => {
        if (a.status === 'completed' || a.status === 'archived' || a.archivedAt) return false;
        if (a.recurrenceRuleId) return false;
        if (activeSpaceIds.length > 0 && (!a.spaceId || !activeSpaceIds.includes(a.spaceId))) {
          return false;
        }
        const est = a.estimatedDuration ?? 60;
        const alreadySched = scheduledByActivity.get(a.id) ?? 0;
        const remaining = Math.max(0, est - Math.max(alreadySched, a.actualDuration ?? 0));
        if (remaining === 0 && a.schedulingType !== 'deadline') return false;
        if (listFilter === 'inbox') return a.schedulingType === 'unscheduled' && !a.projectId;
        if (listFilter === 'projects') return Boolean(a.projectId);
        if (listFilter === 'deadlines') return Boolean(a.deadline);
        return true;
      })
      .map((a) => {
        const est = a.estimatedDuration ?? 60;
        const alreadySched = scheduledByActivity.get(a.id) ?? 0;
        const remaining = Math.max(0, est - Math.max(alreadySched, a.actualDuration ?? 0));
        return { activity: a, estimated: est, scheduled: alreadySched, remaining };
      });

    list.sort((a, b) => {
      if (sortBy === 'priority') {
        const pDiff = PRIORITY_RANK[a.activity.priority] - PRIORITY_RANK[b.activity.priority];
        if (pDiff !== 0) return pDiff;
      }
      if (sortBy === 'deadline') {
        const aDl = a.activity.deadline ?? '9999-12-31';
        const bDl = b.activity.deadline ?? '9999-12-31';
        const cmp = aDl.localeCompare(bDl);
        if (cmp !== 0) return cmp;
      }
      if (sortBy === 'duration') {
        return a.remaining - b.remaining;
      }
      return (a.activity.deadline ?? '9999').localeCompare(b.activity.deadline ?? '9999');
    });
    return list;
  }, [activities, activeSpaceIds, scheduledByActivity, listFilter, sortBy]);

  // Honest Capacity Ledger (never double-counting already-scheduled sessions)
  const ledger = useMemo(() => {
    const totalPlanning = daySummaries.reduce((s, d) => s + d.availability.planningMinutes, 0);
    const totalProtected = daySummaries.reduce((s, d) => s + d.availability.protectedMinutes, 0);
    const totalScheduled = daySummaries.reduce((s, d) => s + d.availability.busyMinutes, 0);
    const usableCapacity = Math.max(0, totalPlanning - totalProtected);
    const availableCapacity = daySummaries.reduce(
      (s, d) => s + d.availability.availableMinutes,
      0,
    );
    const unscheduledRemaining = backlogItems.reduce((s, item) => s + item.remaining, 0);
    const balance = availableCapacity - unscheduledRemaining;
    return {
      totalPlanning,
      totalProtected,
      usableCapacity,
      totalScheduled,
      availableCapacity,
      unscheduledRemaining,
      balance,
      hasShortfall: balance < 0,
    };
  }, [daySummaries, backlogItems]);

  const selectedEntry = useMemo(
    () => backlogItems.find((b) => b.activity.id === selectedActivityId) ?? null,
    [backlogItems, selectedActivityId],
  );

  const selectedSplitPreview = useMemo(() => {
    if (!selectedEntry || selectedEntry.remaining <= 0) return null;
    const dl = selectedEntry.activity.deadline
      ? fromDateKey(selectedEntry.activity.deadline.slice(0, 10))
      : rangeEnd;
    const effectiveEnd = dl.getTime() < rangeEnd.getTime() && dl.getTime() >= rangeStart.getTime() ? dl : rangeEnd;
    return findSplitSchedulePlan(
      {
        durationMinutes: Math.max(15, selectedEntry.remaining),
        startDate: rangeStart,
        endDate: effectiveEnd,
        minSessionMinutes: 30,
        maxSessionMinutes: 120,
        allowSplit: true,
        includeBuffer: true,
      },
      blocks,
      preferences,
    );
  }, [selectedEntry, rangeStart, rangeEnd, blocks, preferences]);

  const bookActivityIntoSlot = async (act: Activity, slot: AvailableSlot) => {
    const remaining = Math.max(
      15,
      (act.estimatedDuration ?? 60) -
        Math.max(scheduledByActivity.get(act.id) ?? 0, act.actualDuration ?? 0),
    );
    const duration = Math.min(remaining, slot.durationMinutes, 120);
    const end = new Date(slot.start.getTime() + duration * 60_000);
    const created = await createScheduledSession({
      activityId: act.id,
      startTime: slot.start,
      endTime: end,
      isFixed: false,
      blocksAvailability: true,
    });
    pushToast({
      message: `Scheduled "${act.title}"`,
      description: `${format(slot.start, 'EEE, MMM d')} · ${formatClockTime(slot.start, preferences.timeFormat)} (${formatDuration(duration)})`,
      tone: 'success',
      undo: async () => {
        await deleteScheduledSession(created.id);
      },
    });
  };

  const handleBookSplitPreview = async () => {
    if (!selectedEntry || !selectedSplitPreview || selectedSplitPreview.sessions.length === 0) {
      return;
    }
    const createdIds: string[] = [];
    for (const s of selectedSplitPreview.sessions) {
      const created = await createScheduledSession({
        activityId: selectedEntry.activity.id,
        startTime: s.start,
        endTime: s.end,
        isFixed: false,
        blocksAvailability: true,
      });
      createdIds.push(created.id);
    }
    pushToast({
      message: `Booked ${createdIds.length} session${createdIds.length === 1 ? '' : 's'} for "${selectedEntry.activity.title}"`,
      tone: 'success',
      undo: async () => {
        for (const id of createdIds) {
          await deleteScheduledSession(id);
        }
      },
    });
    setSelectedActivityId(null);
  };

  const handleRemoveSession = async (sessionId: string) => {
    const removed = await deleteScheduledSession(sessionId);
    if (removed) {
      pushToast({
        message: 'Session removed (activity kept)',
        undo: async () => {
          await restoreScheduledSession(removed);
        },
      });
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header & Planning Mode */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-strong)]">
            Availability-first planning
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
            Plan My Week
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Drag unscheduled tasks into open windows—or tap any task to preview a balanced split schedule.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
            {(
              [
                { id: 'today', label: 'Today' },
                { id: 'this_week', label: 'This week' },
                { id: 'next_week', label: 'Next week' },
                { id: 'custom', label: 'Custom' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                onClick={() => setPlanMode(m.id)}
                className={cn(
                  'rounded-[var(--radius-xs)] px-2.5 py-1 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap',
                  planMode === m.id
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
                    : 'border border-transparent text-[var(--muted)] hover:text-[var(--ink-strong)]',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>
          {planMode === 'custom' && (
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="h-8 w-36 text-xs tabular-nums"
              />
              <span className="text-xs text-[var(--muted)]">to</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="h-8 w-36 text-xs tabular-nums"
              />
            </div>
          )}
          <Button variant="outline" size="sm" onClick={() => openQuickCapture()}>
            <Plus className="h-3.5 w-3.5" />
            Capture
          </Button>
        </div>
      </header>

      {/* Honest Workload Capacity Ledger */}
      <section
        aria-label="Workload capacity ledger"
        className={cn(
          'grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 rounded-[var(--radius-lg)] border p-3.5',
          ledger.hasShortfall
            ? 'border-[var(--warning)]/50 bg-[var(--warning-soft)]/50'
            : 'border-[var(--border)] bg-[var(--surface)]',
        )}
      >
        <LedgerStat label="Planning hours" value={formatDuration(ledger.totalPlanning)} />
        <LedgerStat label="Protected time" value={formatDuration(ledger.totalProtected)} />
        <LedgerStat label="Usable capacity" value={formatDuration(ledger.usableCapacity)} />
        <LedgerStat label="Already scheduled" value={formatDuration(ledger.totalScheduled)} />
        <LedgerStat label="Unscheduled work" value={formatDuration(ledger.unscheduledRemaining)} />
        <div className="flex flex-col justify-center rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] px-3 py-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            {ledger.hasShortfall ? 'Capacity shortfall' : 'Remaining buffer'}
          </span>
          <span
            className={cn(
              'font-display text-lg font-extrabold tabular-nums flex items-center gap-1',
              ledger.hasShortfall ? 'text-[var(--warning)]' : 'text-[var(--accent-strong)]',
            )}
          >
            {ledger.hasShortfall && <AlertTriangle className="h-4 w-4 shrink-0" />}
            {formatDuration(Math.abs(ledger.balance))}
          </span>
        </div>
      </section>

      {/* Split-Pane Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Unscheduled Work & Backlog */}
        <section className="lg:col-span-4 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] overflow-hidden flex flex-col max-h-[72dvh]">
          <div className="p-3.5 border-b border-[var(--border)] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[var(--ink-strong)]">
                To plan ({backlogItems.length})
              </h2>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'priority' | 'deadline' | 'duration')}
                aria-label="Sort unscheduled work"
                className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--ink)]"
              >
                <option value="priority">Sort: Priority</option>
                <option value="deadline">Sort: Deadline</option>
                <option value="duration">Sort: Shortest</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'inbox', label: 'Inbox' },
                  { id: 'projects', label: 'Projects' },
                  { id: 'deadlines', label: 'Deadlines' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setListFilter(f.id)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors border',
                    listFilter === f.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                      : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--ink-strong)]',
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto tempo-scroll p-2.5 space-y-1.5">
            {backlogItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--muted)] space-y-2">
                <CheckCircle2 className="h-6 w-6 mx-auto text-[var(--accent-strong)]" />
                <p>Everything in this filter is scheduled or complete.</p>
              </div>
            ) : (
              backlogItems.map(({ activity: act, remaining, scheduled }) => {
                const selected = selectedActivityId === act.id;
                const sp = act.spaceId ? spaceMap.get(act.spaceId) : undefined;
                const proj = act.projectId ? projectMap.get(act.projectId) : undefined;
                return (
                  <div
                    key={act.id}
                    draggable
                    onDragStart={(e) => {
                      setDraggedActivityId(act.id);
                      setSelectedActivityId(act.id);
                      e.dataTransfer.setData('text/plain', act.id);
                    }}
                    onDragEnd={() => {
                      setDraggedActivityId(null);
                      setDropTargetKey(null);
                    }}
                    onClick={() => setSelectedActivityId(selected ? null : act.id)}
                    className={cn(
                      'rounded-[var(--radius-md)] border px-3 py-2.5 cursor-pointer transition-all',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-xs)]'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    <div className="flex items-start gap-2">
                      <GripVertical className="h-3.5 w-3.5 text-[var(--muted)] shrink-0 mt-0.5 cursor-grab" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                          {act.title}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--muted)]">
                          <SpacePill space={sp} compact />
                          {proj && (
                            <span className="rounded bg-[var(--surface)] px-1.5 py-0.5 border border-[var(--border)]">
                              {proj.title}
                            </span>
                          )}
                          <span className="tabular-nums font-medium flex items-center gap-0.5">
                            <Clock className="h-2.5 w-2.5" />
                            {formatDuration(remaining)} left
                          </span>
                          {scheduled > 0 && (
                            <span className="text-[var(--accent-strong)] tabular-nums">
                              ({formatDuration(scheduled)} planned)
                            </span>
                          )}
                          {act.deadline && (
                            <span className="inline-flex items-center gap-0.5 text-[var(--warning)] font-semibold tabular-nums">
                              <Flag className="h-2.5 w-2.5" />
                              {act.deadline.slice(5, 10)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Keyboard-accessible actions */}
                    <div className="mt-2 flex flex-wrap gap-1.5 pl-5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openFindTime(act.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-strong)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        <Search className="h-2.5 w-2.5" />
                        Find slot
                      </button>
                      {act.deadline && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openAssignmentPrep(act.id);
                          }}
                          className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-strong)] cursor-pointer"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          Plan prep
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openInspector({ kind: 'activity', id: act.id });
                        }}
                        className="text-[10.5px] font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] px-1 cursor-pointer"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Contextual split-schedule assistant when an activity is selected */}
          {selectedEntry && selectedSplitPreview && (
            <div className="border-t border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-strong)] flex items-center gap-1">
                    <Layers className="h-3 w-3" />
                    Suggested split plan
                  </p>
                  <p className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                    {selectedEntry.activity.title}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedActivityId(null)}
                  className="text-[11px] text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              <p className="text-[11px] text-[var(--ink)]">{selectedSplitPreview.explanation}</p>
              {selectedSplitPreview.sessions.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {selectedSplitPreview.sessions.map((s, idx) => (
                    <span
                      key={idx}
                      className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2 py-0.5 text-[10.5px] font-medium tabular-nums"
                    >
                      {format(s.start, 'EEE')} {formatClockTime(s.start, preferences.timeFormat)} ·{' '}
                      {formatDuration(s.durationMinutes)}
                    </span>
                  ))}
                </div>
              )}
              <Button
                variant="primary"
                size="sm"
                className="w-full text-xs"
                disabled={selectedSplitPreview.sessions.length === 0}
                onClick={() => void handleBookSplitPreview()}
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                Approve & book {selectedSplitPreview.sessions.length} session
                {selectedSplitPreview.sessions.length === 1 ? '' : 's'}
              </Button>
            </div>
          )}
        </section>

        {/* Right: Day Columns with Open Capacity Slots */}
        <section className="lg:col-span-8 space-y-3">
          <div
            className={cn(
              'grid gap-3',
              rangeDays.length === 1
                ? 'grid-cols-1'
                : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4',
            )}
          >
            {daySummaries.map(({ day, dateKey, dayBlocks, availability, deadlines }) => {
              const capacityPct =
                availability.planningMinutes > 0
                  ? Math.min(
                      100,
                      Math.round((availability.busyMinutes / Math.max(60, availability.planningMinutes - availability.protectedMinutes)) * 100),
                    )
                  : 0;
              const isToday = isSameDay(day, today);
              return (
                <div
                  key={dateKey}
                  className={cn(
                    'rounded-[var(--radius-lg)] border bg-[var(--surface)] p-3 flex flex-col gap-2.5',
                    isToday ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/25' : 'border-[var(--border)]',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        {format(day, 'EEE')}
                        {isToday && ' · Today'}
                      </p>
                      <p className="font-display text-base font-bold text-[var(--ink-strong)] tabular-nums">
                        {format(day, 'MMM d')}
                      </p>
                    </div>
                    <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-strong)] tabular-nums">
                      {formatDuration(availability.availableMinutes)} free
                    </span>
                  </div>

                  {/* Mini capacity bar */}
                  <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        capacityPct >= 95 ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]',
                      )}
                      style={{ width: `${capacityPct}%` }}
                    />
                  </div>

                  {/* Deadlines due */}
                  {deadlines.length > 0 && (
                    <div className="space-y-1">
                      {deadlines.map((dl) => (
                        <button
                          key={dl.id}
                          onClick={() => openInspector({ kind: 'activity', id: dl.id })}
                          className="flex w-full items-center gap-1.5 rounded-[var(--radius-xs)] bg-[var(--warning-soft)] px-2 py-1 text-left text-[11px] font-medium text-[var(--ink-strong)] cursor-pointer hover:brightness-95"
                        >
                          <Flag className="h-3 w-3 text-[var(--warning)] shrink-0" />
                          <span className="truncate">{dl.title}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Scheduled blocks */}
                  <div className="space-y-1 min-w-0">
                    {dayBlocks.map((b) => (
                      <div
                        key={b.key}
                        className="group flex items-center justify-between gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--bg)] px-2 py-1.5 text-[11px] min-w-0 overflow-hidden"
                      >
                        <button
                          onClick={() =>
                            openInspector({
                              kind: 'activity',
                              id: b.activityId,
                              sessionId: b.sessionId,
                            })
                          }
                          className="min-w-0 flex-1 text-left cursor-pointer overflow-hidden"
                        >
                          <p className="font-semibold text-[var(--ink-strong)] flex items-center gap-1 min-w-0">
                            {b.isFixed && <Lock className="h-2.5 w-2.5 text-[var(--muted)] shrink-0" />}
                            <span className="truncate">{b.title}</span>
                          </p>
                          <p className="text-[10px] text-[var(--muted)] tabular-nums truncate">
                            {formatClockTime(b.start, preferences.timeFormat)} –{' '}
                            {formatClockTime(b.end, preferences.timeFormat)}
                          </p>
                        </button>
                        {b.sessionId && !b.isFixed && (
                          <button
                            type="button"
                            aria-label={`Remove session for ${b.title}`}
                            onClick={() => void handleRemoveSession(b.sessionId!)}
                            className="opacity-0 group-hover:opacity-100 focus:opacity-100 rounded p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer transition-opacity"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Open drop-zone slots */}
                  <div className="space-y-1 pt-1 mt-auto border-t border-dashed border-[var(--border)]">
                    {availability.freeSlots.length === 0 ? (
                      <p className="text-[10.5px] text-[var(--muted)] py-1">No open windows</p>
                    ) : (
                      availability.freeSlots.slice(0, 3).map((slot) => {
                        const key = `${dateKey}-${slot.start.toISOString()}`;
                        const isOver = dropTargetKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onDragOver={(e) => {
                              e.preventDefault();
                              setDropTargetKey(key);
                            }}
                            onDragLeave={() => setDropTargetKey(null)}
                            onDrop={(e) => {
                              e.preventDefault();
                              setDropTargetKey(null);
                              const id = e.dataTransfer.getData('text/plain') || draggedActivityId;
                              const act = activities.find((a) => a.id === id);
                              if (act) void bookActivityIntoSlot(act, slot);
                            }}
                            onClick={() => {
                              if (selectedEntry) {
                                void bookActivityIntoSlot(selectedEntry.activity, slot);
                              } else {
                                openQuickCapture({
                                  date: dateKey,
                                  startTime: format(slot.start, 'HH:mm'),
                                  estimatedDuration: Math.min(60, slot.durationMinutes),
                                  schedulingType: 'flexible',
                                });
                              }
                            }}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-[var(--radius-xs)] border border-dashed px-2 py-1.5 text-[10.5px] transition-all cursor-pointer',
                              isOver
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                                : selectedEntry
                                  ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)]/35 text-[var(--accent-strong)] hover:bg-[var(--accent-soft)]'
                                  : 'border-[var(--border-strong)] bg-[var(--surface-subtle)]/50 text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--ink-strong)]',
                            )}
                          >
                            <span className="tabular-nums truncate">
                              {formatClockTime(slot.start, preferences.timeFormat)} ·{' '}
                              {formatDuration(slot.durationMinutes)} open
                            </span>
                            <span className="font-semibold shrink-0">
                              {selectedEntry ? 'Place' : '+'}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}

function LedgerStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col justify-center px-2 py-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--muted)]">
        {label}
      </span>
      <span className="font-display text-lg font-extrabold text-[var(--ink-strong)] tabular-nums">
        {value}
      </span>
    </div>
  );
}
