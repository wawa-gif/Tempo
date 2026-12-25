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
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CalendarRange,
  Check,
  CheckCheck,
  Clock,
  Flag,
  FolderKanban,
  HelpCircle,
  Moon,
  Plus,
  SlidersHorizontal,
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
import { recommendNextActions } from '@/services/scheduling/recommendationService';
import {
  toggleActivityComplete,
  toggleDailyPriority,
  toggleSessionComplete,
} from '@/services/activities/activityService';
import { loadSampleStudentData } from '@/services/database/sampleData';
import { DEFAULT_DASHBOARD_SECTIONS } from '@/services/database/seedDefaults';
import { db } from '@/services/database/db';
import {
  cn,
  createId,
  formatDeadlineDisplay,
  formatDuration,
  getDeadlineDate,
  getGreeting,
  toDateKey,
} from '@/lib/utils';
import type { Activity, DashboardSectionId, DashboardSectionPref } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { SourceBadge } from '@/components/shared/SourceBadge';
import { SmartRescheduleModal } from '@/features/activities/SmartRescheduleModal';
import { NowNextLaterHero } from './NowNextLaterHero';
import { NeedsAttentionCard } from './NeedsAttentionCard';
import { AdaptiveDailyTimeline, type TimelineEntry } from './AdaptiveDailyTimeline';
import { DailyTaskBoard } from './DailyTaskBoard';
import { WhatCanIDoModal } from './WhatCanIDoModal';
import { DailyClosureModal } from './DailyClosureModal';

const SECTION_LABELS: Record<DashboardSectionId, string> = {
  now_next: 'Now & Next',
  daily_actions: 'Daily Actions',
  needs_attention: 'Needs Attention',
  daily_board: 'Daily Task Board',
  timeline: 'Daily Timeline',
  priorities: 'Today’s Priorities',
  deadlines: 'Upcoming Deadlines',
  projects: 'Active Projects',
};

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
  const openQuickComplete = useUiStore((s) => s.openQuickComplete);
  const openTutorial = useUiStore((s) => s.openTutorial);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const setSelectedProjectId = useUiStore((s) => s.setSelectedProjectId);
  const setCalendarView = useUiStore((s) => s.setCalendarView);
  const startFocus = useFocusStore((s) => s.start);
  const pushToast = useUndoStore((s) => s.pushToast);

  const now = new Date();
  const today = startOfDay(now);
  const todayKey = toDateKey(today);
  const reflection = useReflection(todayKey);

  const [collapseInactive, setCollapseInactive] = useState(true);
  const [closureOpen, setClosureOpen] = useState(false);
  const [whatCanIDoOpen, setWhatCanIDoOpen] = useState(false);
  const [whatCanIDoMinutes, setWhatCanIDoMinutes] = useState(60);
  const [rescheduleTarget, setRescheduleTarget] = useState<Activity | null>(null);
  const [deadlineRange, setDeadlineRange] = useState<'30d' | '90d' | 'all'>('all');
  const [showAllDeadlines, setShowAllDeadlines] = useState(false);
  const [showPastDue, setShowPastDue] = useState(false);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const sections: DashboardSectionPref[] = useMemo(() => {
    const saved = preferences.dashboardSections;
    if (!saved || saved.length === 0) return DEFAULT_DASHBOARD_SECTIONS;
    const savedIds = new Set(saved.map((s) => s.id));
    const missing = DEFAULT_DASHBOARD_SECTIONS.filter((d) => !savedIds.has(d.id));
    if (missing.length === 0) return saved;
    const merged = [...saved];
    for (const entry of missing) {
      const defaultIdx = DEFAULT_DASHBOARD_SECTIONS.findIndex((d) => d.id === entry.id);
      const prevDefault = defaultIdx > 0 ? DEFAULT_DASHBOARD_SECTIONS[defaultIdx - 1] : undefined;
      const insertAfterIdx = prevDefault ? merged.findIndex((s) => s.id === prevDefault.id) : -1;
      if (insertAfterIdx >= 0) {
        merged.splice(insertAfterIdx + 1, 0, entry);
      } else {
        merged.push(entry);
      }
    }
    return merged;
  }, [preferences.dashboardSections]);

  const isVisible = (id: DashboardSectionId) =>
    sections.find((s) => s.id === id)?.visible ?? true;

  const saveSections = async (next: DashboardSectionPref[]) => {
    await db.userPreferences.update('default', {
      dashboardSections: next,
      updatedAt: new Date().toISOString(),
    });
  };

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

  // Split NOW (active right now) vs NEXT (upcoming commitment)
  const { nowBlock, nextBlock, freeMinutesUntilNext } = useMemo(() => {
    const timed = todayBlocks.filter((b) => !b.isAllDay && b.status !== 'completed');
    const ongoing = timed.find((b) => !isAfter(b.start, now) && isAfter(b.end, now)) ?? null;
    const upcoming = timed.find((b) => isAfter(b.start, now)) ?? null;
    const freeUntil = upcoming
      ? Math.max(0, differenceInMinutes(upcoming.start, now))
      : availability.availableMinutes;
    return {
      nowBlock: ongoing,
      nextBlock: upcoming,
      freeMinutesUntilNext: ongoing ? 0 : freeUntil,
    };
  }, [todayBlocks, now, availability.availableMinutes]);

  const fitRecommendations = useMemo(
    () =>
      recommendNextActions({
        activities,
        projects,
        availableMinutes: freeMinutesUntilNext > 0 ? Math.min(240, freeMinutesUntilNext) : undefined,
        limit: 2,
        now,
      }),
    [activities, projects, freeMinutesUntilNext, now],
  );

  // Interleaved chronological timeline entries
  const { timelineEntries, hiddenPastCount } = useMemo(() => {
    const entries: TimelineEntry[] = todayBlocks
      .filter((b) => !b.isAllDay)
      .map((b) => ({ kind: 'block', start: b.start, end: b.end, block: b }));

    let hidden = 0;
    for (const slot of availability.freeSlots) {
      if (collapseInactive && isBefore(slot.end, now) && !isSameDay(slot.end, addDays(today, 1))) {
        hidden++;
        continue;
      }
      entries.push({
        kind: 'free',
        start: slot.start,
        end: slot.end,
        durationMinutes: slot.durationMinutes,
      });
    }

    entries.sort((a, b) => a.start.getTime() - b.start.getTime());
    return { timelineEntries: entries, hiddenPastCount: hidden };
  }, [todayBlocks, availability.freeSlots, collapseInactive, now, today]);

  // Split deadlines into Upcoming vs Past Due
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

    return {
      upcomingDeadlines: filtered.filter((a) => {
        const ms = getDeadlineDate(a.deadline, a.deadlineHasTime)?.getTime() ?? 0;
        return ms >= todayStartMs && ms <= limitMs;
      }),
      pastDueDeadlines: filtered.filter((a) => {
        const ms = getDeadlineDate(a.deadline, a.deadlineHasTime)?.getTime() ?? 0;
        return ms < todayStartMs;
      }),
    };
  }, [activities, today, activeSpaceIds, deadlineRange]);

  const priorityIds = reflection?.priorityActivityIds ?? [];
  const priorityActivities = priorityIds
    .map((id) => activities.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  const candidatePriorities = activities.filter(
    (a) =>
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.archivedAt &&
      !priorityIds.includes(a.id) &&
      !a.recurrenceRuleId,
  );

  const activeProjects = projects.filter((p) => p.status === 'active').slice(0, 3);
  const showSampleBanner = activities.length === 0 && !preferences.sampleDataDismissed;
  const greetingName = preferences.userName.trim() ? `, ${preferences.userName.trim()}` : '';

  const handleProtectFreeSlot = async (start: Date, end: Date) => {
    const label = `Protected rest (${format(start, 'MMM d')})`;
    const blockId = createId('prot');
    await db.userPreferences.update('default', {
      protectedTime: [
        ...preferences.protectedTime,
        {
          id: blockId,
          label,
          days: [start.getDay()],
          startTime: format(start, 'HH:mm'),
          endTime: format(end, 'HH:mm'),
          enabled: true,
        },
      ],
      updatedAt: new Date().toISOString(),
    });
    pushToast({
      message: 'Protected as personal time',
      tone: 'success',
      undo: async () => {
        const cur = await db.userPreferences.get('default');
        if (cur) {
          await db.userPreferences.update('default', {
            protectedTime: cur.protectedTime.filter((b) => b.id !== blockId),
            updatedAt: new Date().toISOString(),
          });
        }
      },
    });
  };

  const handleCompleteBlock = async (b: (typeof todayBlocks)[number]) => {
    if (b.sessionId) {
      await toggleSessionComplete(b.sessionId);
    } else {
      await toggleActivityComplete(b.activityId);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      {/* Compact Editorial Header */}
      <motion.header
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24 }}
        className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--border)]"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent-strong)] flex items-center gap-1.5">
            <Sun className="h-3.5 w-3.5" />
            {format(today, 'EEEE · MMMM d, yyyy')}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[var(--ink-strong)]">
            {`${getGreeting(now)}${greetingName}.`}
          </h1>
          <p className="mt-1 text-sm text-[var(--muted)] tabular-nums">
            <strong className="text-[var(--accent-strong)]">
              {formatDuration(availability.availableMinutes)}
            </strong>{' '}
            free · {formatDuration(availability.busyMinutes)} scheduled ·{' '}
            {upcomingDeadlines.length} upcoming deadline{upcomingDeadlines.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Dashboard Personalization Popover */}
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Customize Today dashboard" title="Customize sections">
                <SlidersHorizontal className="h-4 w-4 text-[var(--muted)]" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 space-y-2.5">
              <p className="text-xs font-bold text-[var(--ink-strong)]">Customize Today</p>
              <div className="space-y-1.5">
                {sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] px-2 py-1.5 text-xs"
                  >
                    <span className="text-[var(--ink)] font-medium truncate">
                      {SECTION_LABELS[sec.id]}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        disabled={idx === 0}
                        onClick={() => {
                          const next = [...sections];
                          [next[idx - 1], next[idx]] = [next[idx]!, next[idx - 1]!];
                          void saveSections(next);
                        }}
                        aria-label={`Move ${SECTION_LABELS[sec.id]} up`}
                        className="p-0.5 text-[var(--muted)] hover:text-[var(--ink-strong)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        disabled={idx === sections.length - 1}
                        onClick={() => {
                          const next = [...sections];
                          [next[idx + 1], next[idx]] = [next[idx]!, next[idx + 1]!];
                          void saveSections(next);
                        }}
                        aria-label={`Move ${SECTION_LABELS[sec.id]} down`}
                        className="p-0.5 text-[var(--muted)] hover:text-[var(--ink-strong)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <Switch
                        checked={sec.visible}
                        onCheckedChange={(visible) => {
                          const next = sections.map((s) =>
                            s.id === sec.id ? { ...s, visible } : s,
                          );
                          void saveSections(next);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </PopoverContent>
          </Popover>

          <Button
            variant="ghost"
            size="icon"
            aria-label="Open Tempo guide and tour"
            title="Guide & Shortcuts (?)"
            onClick={() => openTutorial('reference')}
          >
            <HelpCircle className="h-4 w-4 text-[var(--muted)]" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setClosureOpen(true)}>
            <Moon className="h-3.5 w-3.5" />
            I’m done for today
          </Button>
          <Button variant="primary" size="sm" onClick={() => openQuickCapture({ date: todayKey })}>
            <Plus className="h-4 w-4" />
            Quick Capture
          </Button>
        </div>
      </motion.header>

      {/* Optional First-Run Sample Banner */}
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
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => openTutorial('tour', 0)}>
              Take 1-min tour
            </Button>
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

      {/* NOW & NEXT Decision Hero */}
      {isVisible('now_next') && (
        <NowNextLaterHero
          nowBlock={nowBlock}
          nextBlock={nextBlock}
          freeMinutesUntilNext={freeMinutesUntilNext}
          fitRecommendations={fitRecommendations}
          spaceMap={spaceMap}
          projectMap={projectMap}
          timeFormat={preferences.timeFormat}
          now={now}
          onStartFocus={(id, title, sessId) => startFocus(id, title, sessId)}
          onCompleteBlock={(b) => void handleCompleteBlock(b)}
          onOpenInspector={(id, sessId, recDate) =>
            openInspector({ kind: 'activity', id, sessionId: sessId, recurrenceInstanceDate: recDate })
          }
          onOpenReschedule={(act) => setRescheduleTarget(act)}
          onOpenWhatCanIDo={(mins) => {
            setWhatCanIDoMinutes(mins ?? 60);
            setWhatCanIDoOpen(true);
          }}
        />
      )}

      {/* Daily Actions Quick Strip */}
      {isVisible('daily_actions') && (
        <section
          aria-label="Daily quick actions"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
        >
          <Button
            variant="soft"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => {
              setWhatCanIDoMinutes(freeMinutesUntilNext > 0 ? Math.min(180, freeMinutesUntilNext) : 60);
              setWhatCanIDoOpen(true);
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            What can I do right now?
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => {
              setWhatCanIDoMinutes(30);
              setWhatCanIDoOpen(true);
            }}
          >
            <Clock className="h-3.5 w-3.5" />
            Finish in 30m
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => setActiveNav('plan')}
          >
            <CalendarRange className="h-3.5 w-3.5" />
            Plan my week
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => openQuickComplete('auto')}
          >
            <CheckCheck className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
            Quick Complete
            {pastDueDeadlines.length > 0 && (
              <span className="ml-0.5 rounded-full bg-[var(--danger-soft)] px-1.5 py-0 text-[10px] font-bold text-[var(--danger)] tabular-nums">
                {pastDueDeadlines.length}
              </span>
            )}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => {
              setCalendarView('agenda');
              setActiveNav('calendar');
            }}
          >
            <Flag className="h-3.5 w-3.5" />
            Review deadlines
          </Button>
        </section>
      )}

      {/* Needs Your Attention (prioritized, non-noisy) */}
      {isVisible('needs_attention') && (
        <NeedsAttentionCard
          activities={activities}
          sessions={sessions}
          projects={projects}
          milestones={milestones}
          now={now}
        />
      )}

      {/* Daily Task Board (To Do / In Progress / Completed) */}
      {isVisible('daily_board') && (
        <DailyTaskBoard
          activities={activities}
          sessions={sessions}
          spaces={spaces}
          projects={projects}
          recurrenceRules={recurrenceRules}
          preferences={preferences}
          activeSpaceIds={activeSpaceIds}
          onOpenInspector={(id, sessId) =>
            openInspector({ kind: 'activity', id, sessionId: sessId })
          }
          onStartFocus={(id, title, sessId) => startFocus(id, title, sessId)}
        />
      )}

      {/* LATER — Adaptive Timeline + Priorities / Deadlines / Projects */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {isVisible('timeline') && (
          <div className="lg:col-span-7">
            <AdaptiveDailyTimeline
              entries={timelineEntries}
              todayKey={todayKey}
              timeFormat={preferences.timeFormat}
              collapseInactive={collapseInactive}
              hiddenPastCount={hiddenPastCount}
              onToggleCollapseInactive={() => setCollapseInactive((v) => !v)}
              onPlanInSlot={(dateKey, startHHMM, durationMinutes) =>
                openQuickCapture({
                  date: dateKey,
                  startTime: startHHMM,
                  estimatedDuration: durationMinutes,
                })
              }
              onProtectSlot={(s, e) => void handleProtectFreeSlot(s, e)}
              onFindWhatFits={(mins) => {
                setWhatCanIDoMinutes(mins);
                setWhatCanIDoOpen(true);
              }}
              onToggleComplete={(b) => void handleCompleteBlock(b)}
              onOpenInspector={(b) =>
                openInspector({
                  kind: 'activity',
                  id: b.activityId,
                  sessionId: b.sessionId,
                  recurrenceInstanceDate: b.recurrenceInstanceDate,
                })
              }
              onStartFocus={(b) => startFocus(b.activityId, b.title, b.sessionId)}
              onReschedule={(act) => setRescheduleTarget(act)}
            />
          </div>
        )}

        <div className={cn(isVisible('timeline') ? 'lg:col-span-5' : 'lg:col-span-12', 'space-y-5')}>
          {/* Daily Priorities */}
          {isVisible('priorities') && (
            <section className="tempo-card p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-[var(--accent-strong)]" />
                  Today’s Priorities
                </h2>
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
              )}
            </section>
          )}

          {/* Upcoming Deadlines */}
          {isVisible('deadlines') && (
            <section className="tempo-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
                  <Flag className="h-4 w-4 text-[var(--warning)]" />
                  Upcoming Deadlines
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openQuickComplete('deadlines')}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-strong)] hover:border-[var(--accent)] cursor-pointer transition-colors"
                  >
                    <CheckCheck className="h-3 w-3" />
                    Batch done
                  </button>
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
              </div>

              {upcomingDeadlines.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  No upcoming deadlines in this window.
                </p>
              ) : (
                <div className="space-y-2">
                  {(showAllDeadlines ? upcomingDeadlines : upcomingDeadlines.slice(0, 6)).map(
                    (dl) => {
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
                                {formatDeadlineDisplay(
                                  dl.deadline,
                                  dl.deadlineHasTime,
                                  preferences.timeFormat,
                                )}
                              </span>
                              {dl.externalSource && (
                                <SourceBadge
                                  provider={dl.externalSource.provider}
                                  courseName={dl.externalSource.courseName}
                                />
                              )}
                            </div>
                          </div>
                          <Badge
                            variant={urgent ? 'danger' : 'warning'}
                            className="shrink-0 tabular-nums"
                          >
                            {daysAway <= 0 ? 'Today' : `${daysAway}d`}
                          </Badge>
                        </button>
                      );
                    },
                  )}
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
                            <span className="text-[11px] text-[var(--muted)] tabular-nums">
                              {formatDeadlineDisplay(
                                dl.deadline,
                                dl.deadlineHasTime,
                                preferences.timeFormat,
                              )}
                            </span>
                          </div>
                          <Badge variant="danger" className="shrink-0">
                            Past due
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Active Projects */}
          {isVisible('projects') && (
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
                  No active projects yet. Create one in Projects to connect tasks and work sessions.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {activeProjects.map((proj) => {
                    const pTasks = activities.filter(
                      (a) => a.projectId === proj.id && a.status !== 'archived' && !a.archivedAt,
                    );
                    const doneCount = pTasks.filter((a) => a.status === 'completed').length;
                    const pct = pTasks.length > 0 ? Math.round((doneCount / pTasks.length) * 100) : 0;
                    return (
                      <button
                        key={proj.id}
                        onClick={() => {
                          setSelectedProjectId(proj.id);
                          setActiveNav('projects');
                        }}
                        className="block w-full rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 text-left hover:border-[var(--accent)] transition-colors cursor-pointer space-y-1.5"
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
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <WhatCanIDoModal
        open={whatCanIDoOpen}
        onOpenChange={setWhatCanIDoOpen}
        initialMinutes={whatCanIDoMinutes}
      />
      <DailyClosureModal
        open={closureOpen}
        onOpenChange={setClosureOpen}
        dateKey={todayKey}
      />
      <SmartRescheduleModal
        activity={rescheduleTarget}
        open={Boolean(rescheduleTarget)}
        onOpenChange={(o) => !o && setRescheduleTarget(null)}
      />
    </div>
  );
}
