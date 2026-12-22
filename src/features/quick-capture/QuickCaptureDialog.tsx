import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Calendar,
  Clock,
  Flag,
  FolderKanban,
  Inbox,
  Repeat,
  Sparkles,
} from 'lucide-react';
import { addMinutes, format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, SelectNative } from '@/components/ui/input';
import {
  useActivityTemplates,
  useLifeSpaces,
  usePreferences,
  useProjects,
} from '@/hooks/useLiveData';
import { db } from '@/services/database/db';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { parseQuickCapture } from '@/services/parsing/quickCaptureParser';
import {
  createActivity,
  createActivityWithRecurrence,
  createScheduledSession,
  deleteActivityPermanently,
} from '@/services/activities/activityService';
import {
  createId,
  formatClockTime,
  formatDuration,
  fromDateKey,
  setTimeOnDate,
  toDateKey,
} from '@/lib/utils';
import type { ActivityTemplate, SchedulingType } from '@/types/domain';
import { SchedulingBadge } from '@/components/shared/SharedComponents';

const EXAMPLES = [
  'Study algorithms tomorrow at 2 PM for 2 hours',
  'Submit research paper Friday at 11:59 PM',
  'Gym three times a week',
  'Meet friends sometime next weekend',
  'Learn Kotlin',
];

export function QuickCaptureDialog() {
  const open = useUiStore((s) => s.quickCaptureOpen);
  const prefill = useUiStore((s) => s.quickCapturePrefill);
  const close = useUiStore((s) => s.closeQuickCapture);
  const spaces = useLifeSpaces();
  const projects = useProjects();
  const preferences = usePreferences();
  const allTemplates = useActivityTemplates();
  const pushToast = useUndoStore((s) => s.pushToast);

  const quickTemplates = useMemo(
    () => allTemplates.filter((t) => t.kind === 'quick_capture'),
    [allTemplates],
  );
  const recentSpaces = useMemo(() => {
    const ids = preferences.recentSpaceIds ?? [];
    const ordered = ids
      .map((id) => spaces.find((s) => s.id === id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    return ordered.length > 0 ? ordered.slice(0, 4) : spaces.slice(0, 4);
  }, [preferences.recentSpaceIds, spaces]);
  const recentProjects = useMemo(() => {
    const ids = preferences.recentProjectIds ?? [];
    const ordered = ids
      .map((id) => projects.find((p) => p.id === id && p.status !== 'archived'))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    return ordered.length > 0
      ? ordered.slice(0, 3)
      : projects.filter((p) => p.status !== 'archived').slice(0, 3);
  }, [preferences.recentProjectIds, projects]);
  const recentDurations = useMemo(
    () =>
      preferences.recentDurations && preferences.recentDurations.length > 0
        ? preferences.recentDurations.slice(0, 5)
        : [30, 60, 90, 120],
    [preferences.recentDurations],
  );

  const inputRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [overrideSpaceId, setOverrideSpaceId] = useState<string>('');
  const [overrideProjectId, setOverrideProjectId] = useState<string>('');
  const [overrideDate, setOverrideDate] = useState<string>('');
  const [overrideTime, setOverrideTime] = useState<string>('');
  const [overrideDuration, setOverrideDuration] = useState<string>('');
  const [overrideType, setOverrideType] = useState<SchedulingType | ''>('');
  const [showAdjust, setShowAdjust] = useState(false);

  useEffect(() => {
    if (open) {
      setText(prefill?.raw ?? prefill?.title ?? '');
      setOverrideSpaceId(prefill?.spaceId ?? '');
      setOverrideProjectId(prefill?.projectId ?? '');
      setOverrideDate(prefill?.date ?? '');
      setOverrideTime(prefill?.startTime ?? '');
      setOverrideDuration(prefill?.estimatedDuration ? String(prefill.estimatedDuration) : '');
      setOverrideType(prefill?.schedulingType ?? '');
      setShowAdjust(Boolean(prefill?.date || prefill?.startTime));
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open, prefill]);

  const parsed = useMemo(() => parseQuickCapture(text), [text]);

  const effectiveSchedulingType: SchedulingType =
    (overrideType || parsed.schedulingType) as SchedulingType;
  const effectiveDuration = overrideDuration
    ? Math.max(5, parseInt(overrideDuration, 10) || 60)
    : parsed.estimatedDuration;

  const effectiveDateStr = overrideDate || (parsed.date ? toDateKey(parsed.date) : '');
  const effectiveTimeStr =
    overrideTime ||
    (parsed.startTime ? format(parsed.startTime, 'HH:mm') : '');

  const recordRecentSelection = async (
    spaceId?: string,
    projectId?: string,
    duration?: number,
  ) => {
    const pushFront = <T,>(arr: T[] | undefined, value: T | undefined, max: number): T[] => {
      const base = arr ?? [];
      if (value === undefined) return base;
      return [value, ...base.filter((x) => x !== value)].slice(0, max);
    };
    const nextSpaces = pushFront(preferences.recentSpaceIds, spaceId, 5);
    const nextProjects = pushFront(preferences.recentProjectIds, projectId, 5);
    const nextDurations = pushFront(preferences.recentDurations, duration, 6);
    if (
      spaceId ||
      projectId ||
      duration
    ) {
      await db.userPreferences.update('default', {
        recentSpaceIds: nextSpaces,
        recentProjectIds: nextProjects,
        recentDurations: nextDurations,
        updatedAt: new Date().toISOString(),
      });
    }
  };

  const handleSaveTemplate = async () => {
    const title = (parsed.title || text).trim();
    if (!title) return;
    const now = new Date().toISOString();
    const tpl: ActivityTemplate = {
      id: createId('tpl'),
      name: title.slice(0, 40),
      kind: 'quick_capture',
      defaultTitle: title,
      type: parsed.type,
      schedulingType: effectiveSchedulingType,
      estimatedDuration: effectiveDuration ?? 60,
      spaceId: overrideSpaceId || undefined,
      createdAt: now,
    };
    await db.activityTemplates.put(tpl);
    pushToast({
      message: `Saved template "${tpl.name}"`,
      tone: 'success',
      undo: async () => {
        await db.activityTemplates.delete(tpl.id);
      },
    });
  };

  const applyTemplate = (tpl: ActivityTemplate) => {
    setText(tpl.defaultTitle || tpl.name);
    if (tpl.spaceId) setOverrideSpaceId(tpl.spaceId);
    if (tpl.estimatedDuration) setOverrideDuration(String(tpl.estimatedDuration));
    if (tpl.schedulingType) setOverrideType(tpl.schedulingType);
    inputRef.current?.focus();
  };

  const handleSave = async () => {
    const title = parsed.title || text.trim();
    if (!title) return;

    const spaceId = overrideSpaceId || undefined;
    const projectId = overrideProjectId || undefined;
    await recordRecentSelection(spaceId, projectId, effectiveDuration);

    // Recurrence path
    if (parsed.recurrence) {
      const startDate = effectiveDateStr || toDateKey(new Date());
      const { activity } = await createActivityWithRecurrence(
        {
          title,
          type: 'routine',
          spaceId,
          projectId,
          schedulingType: parsed.recurrence.kind === 'frequency' ? 'frequency' : 'fixed',
        },
        {
          kind: parsed.recurrence.kind,
          frequency: parsed.recurrence.frequency,
          interval: parsed.recurrence.interval,
          selectedDays: parsed.recurrence.selectedDays,
          timesPerPeriod: parsed.recurrence.timesPerPeriod,
          startDate,
          startTime:
            parsed.recurrence.kind === 'calendar' ? effectiveTimeStr || '09:00' : undefined,
          durationMinutes: effectiveDuration ?? 60,
        },
      );
      pushToast({
        message: `Routine created: ${activity.title}`,
        tone: 'success',
        undo: async () => {
          await deleteActivityPermanently(activity.id);
        },
      });
      close();
      return;
    }

    // Deadline path
    if (effectiveSchedulingType === 'deadline') {
      const deadlineDate = effectiveDateStr
        ? effectiveTimeStr
          ? setTimeOnDate(fromDateKey(effectiveDateStr), effectiveTimeStr).toISOString()
          : effectiveDateStr
        : parsed.deadline;
      const activity = await createActivity({
        title,
        type: 'deadline',
        schedulingType: 'deadline',
        spaceId,
        projectId,
        deadline: deadlineDate,
        deadlineHasTime: Boolean(effectiveTimeStr || parsed.deadlineHasTime),
        estimatedDuration: effectiveDuration,
      });
      pushToast({
        message: `Deadline set: ${activity.title}`,
        tone: 'success',
        undo: async () => {
          await deleteActivityPermanently(activity.id);
        },
      });
      close();
      return;
    }

    // Standard activity (+ optional scheduled session)
    const activity = await createActivity({
      title,
      type: parsed.type,
      schedulingType: effectiveTimeStr
        ? effectiveSchedulingType === 'unscheduled'
          ? 'flexible'
          : effectiveSchedulingType
        : effectiveSchedulingType === 'time_window'
          ? 'time_window'
          : effectiveDateStr
            ? 'flexible'
            : 'unscheduled',
      spaceId,
      projectId,
      estimatedDuration: effectiveDuration ?? (effectiveTimeStr ? 60 : undefined),
      preferredDate: !effectiveTimeStr && effectiveDateStr ? effectiveDateStr : undefined,
      earliestStart: parsed.earliestStart,
      latestEnd: parsed.latestEnd,
      isAllDay: Boolean(parsed.isAllDay && !effectiveTimeStr && effectiveDateStr),
      blocksAvailability: effectiveSchedulingType !== 'tentative',
    });

    if (effectiveDateStr && effectiveTimeStr) {
      const start = setTimeOnDate(fromDateKey(effectiveDateStr), effectiveTimeStr);
      const end = addMinutes(start, effectiveDuration ?? 60);
      await createScheduledSession({
        activityId: activity.id,
        startTime: start,
        endTime: end,
        isFixed: effectiveSchedulingType === 'fixed',
        blocksAvailability: effectiveSchedulingType !== 'tentative',
      });
      pushToast({
        message: `Scheduled: ${activity.title}`,
        description: `${format(start, 'EEE, MMM d')} · ${formatClockTime(start, preferences.timeFormat)}`,
        tone: 'success',
        undo: async () => {
          await deleteActivityPermanently(activity.id);
        },
      });
    } else if (effectiveDateStr && parsed.isAllDay) {
      const dayStart = fromDateKey(effectiveDateStr);
      await createScheduledSession({
        activityId: activity.id,
        startTime: dayStart,
        endTime: addMinutes(dayStart, 60),
        isAllDay: true,
        isFixed: false,
        blocksAvailability: false,
      });
      pushToast({
        message: `Added to ${format(dayStart, 'EEE, MMM d')}: ${activity.title}`,
        tone: 'success',
        undo: async () => {
          await deleteActivityPermanently(activity.id);
        },
      });
    } else {
      pushToast({
        message: `Saved to Inbox: ${activity.title}`,
        tone: 'success',
        undo: async () => {
          await deleteActivityPermanently(activity.id);
        },
      });
    }

    close();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && close()}>
      <DialogContent className="max-w-xl p-0 overflow-hidden gap-0">
        <DialogHeader className="px-5 pt-5 pb-3 mb-0 border-b border-[var(--border)]">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-strong)]" />
            <DialogTitle className="text-base">Quick Capture</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            Type naturally—dates, times, durations, deadlines, and routines parse locally.
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 space-y-4">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSave();
              }
            }}
            placeholder="e.g. Study algorithms tomorrow at 2 PM for 2 hours"
            className="w-full rounded-[var(--radius-md)] border-2 border-[var(--border-strong)] bg-[var(--bg)] px-4 py-3 text-base font-medium text-[var(--ink-strong)] placeholder:text-[var(--subtle)] focus:border-[var(--accent)] focus:outline-none transition-colors"
            aria-label="Quick capture input"
          />

          {/* Live Parsed Preview */}
          {text.trim() ? (
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Parsed preview
                  </p>
                  <p className="font-display text-base font-bold text-[var(--ink-strong)] truncate mt-0.5">
                    {parsed.title || text.trim()}
                  </p>
                </div>
                <SchedulingBadge type={effectiveSchedulingType} />
              </div>

              {parsed.uncertain && (
                <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[var(--warning-soft)] px-2.5 py-2 text-xs text-[var(--ink-strong)]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--warning)]" />
                  <div className="min-w-0">
                    <p className="font-semibold">Please confirm date & time</p>
                    <p className="text-[11px] text-[var(--ink)]">
                      {parsed.uncertaintyReason ||
                        'This phrase is ambiguous. Adjust below so Tempo does not guess wrong.'}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 text-xs">
                {effectiveDateStr ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 font-medium tabular-nums">
                    <Calendar className="h-3 w-3 text-[var(--accent-strong)]" />
                    {format(fromDateKey(effectiveDateStr), 'EEE, MMM d')}
                    {effectiveTimeStr && ` · ${formatClockTime(setTimeOnDate(fromDateKey(effectiveDateStr), effectiveTimeStr), preferences.timeFormat)}`}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 text-[var(--muted)]">
                    <Inbox className="h-3 w-3" />
                    Will save to Inbox
                  </span>
                )}

                {parsed.earliestStart && parsed.latestEnd && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 font-medium tabular-nums">
                    Window {parsed.earliestStart}–{parsed.latestEnd}
                  </span>
                )}

                {effectiveDuration && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 font-medium tabular-nums">
                    <Clock className="h-3 w-3 text-[var(--accent-strong)]" />
                    {formatDuration(effectiveDuration)}
                  </span>
                )}

                {effectiveSchedulingType === 'deadline' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--warning-soft)] px-2.5 py-0.5 font-medium text-[var(--warning)]">
                    <Flag className="h-3 w-3" />
                    Deadline marker
                  </span>
                )}

                {parsed.recurrence && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-medium text-[var(--accent-strong)]">
                    <Repeat className="h-3 w-3" />
                    {parsed.recurrence.kind === 'frequency'
                      ? `${parsed.recurrence.timesPerPeriod}× / ${parsed.recurrence.frequency}`
                      : `Repeats ${parsed.recurrence.frequency}`}
                  </span>
                )}

                {overrideProjectId && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface)] border border-[var(--border)] px-2.5 py-0.5 font-medium">
                    <FolderKanban className="h-3 w-3 text-[var(--accent-strong)]" />
                    {projects.find((p) => p.id === overrideProjectId)?.title}
                  </span>
                )}
              </div>

              <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={() => setShowAdjust((v) => !v)}
                  className="text-xs font-medium text-[var(--accent-strong)] hover:underline cursor-pointer"
                >
                  {showAdjust ? 'Hide adjustments' : 'Adjust date, time, space or type'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveTemplate()}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  <BookmarkPlus className="h-3 w-3" />
                  Save as template
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {quickTemplates.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Templates
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {quickTemplates.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent-strong)] hover:brightness-95 transition-all cursor-pointer"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        {tpl.name}
                        {tpl.estimatedDuration && (
                          <span className="opacity-75 tabular-nums">
                            {formatDuration(tpl.estimatedDuration)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Try an example
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {EXAMPLES.map((ex) => (
                    <button
                      key={ex}
                      onClick={() => setText(ex)}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1 text-xs text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--ink-strong)] transition-colors cursor-pointer"
                    >
                      {ex}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Quick-pick recent Life Spaces, Projects & Durations */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
            {recentSpaces.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[var(--muted)] font-medium mr-0.5">Space:</span>
                {recentSpaces.map((sp) => {
                  const selected = overrideSpaceId === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => setOverrideSpaceId(selected ? '' : sp.id)}
                      className={
                        selected
                          ? 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold text-white cursor-pointer'
                          : 'inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--ink)] hover:border-[var(--border-strong)] cursor-pointer'
                      }
                      style={selected ? { backgroundColor: sp.color } : undefined}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: selected ? '#fff' : sp.color }}
                      />
                      {sp.name}
                    </button>
                  );
                })}
              </div>
            )}

            {recentDurations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[var(--muted)] font-medium mr-0.5">Length:</span>
                {recentDurations.map((mins) => {
                  const selected = effectiveDuration === mins && overrideDuration === String(mins);
                  return (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setOverrideDuration(selected ? '' : String(mins))}
                      className={
                        selected
                          ? 'rounded-full bg-[var(--accent)] px-2 py-0.5 font-semibold text-[var(--accent-ink)] tabular-nums cursor-pointer'
                          : 'rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--ink)] tabular-nums hover:border-[var(--border-strong)] cursor-pointer'
                      }
                    >
                      {formatDuration(mins)}
                    </button>
                  );
                })}
              </div>
            )}

            {recentProjects.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[var(--muted)] font-medium mr-0.5">Project:</span>
                {recentProjects.map((proj) => {
                  const selected = overrideProjectId === proj.id;
                  return (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setOverrideProjectId(selected ? '' : proj.id)}
                      className={
                        selected
                          ? 'inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent)] px-2 py-0.5 font-semibold text-[var(--accent-strong)] cursor-pointer'
                          : 'inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[var(--ink)] hover:border-[var(--border-strong)] cursor-pointer'
                      }
                    >
                      {proj.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Optional inline adjustments */}
          {showAdjust && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-[var(--radius-md)] border border-[var(--border)] p-3">
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">Date</span>
                <Input
                  type="date"
                  value={effectiveDateStr}
                  onChange={(e) => setOverrideDate(e.target.value)}
                  className="h-8 text-xs tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">Start time</span>
                <Input
                  type="time"
                  value={effectiveTimeStr}
                  onChange={(e) => setOverrideTime(e.target.value)}
                  className="h-8 text-xs tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">Duration (min)</span>
                <Input
                  type="number"
                  min={5}
                  step={15}
                  placeholder="60"
                  value={overrideDuration || (parsed.estimatedDuration ? String(parsed.estimatedDuration) : '')}
                  onChange={(e) => setOverrideDuration(e.target.value)}
                  className="h-8 text-xs tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">Scheduling</span>
                <SelectNative
                  value={overrideType || parsed.schedulingType}
                  onChange={(e) => setOverrideType(e.target.value as SchedulingType)}
                  className="h-8 text-xs"
                >
                  <option value="flexible">Flexible</option>
                  <option value="fixed">Fixed</option>
                  <option value="time_window">Time Window</option>
                  <option value="deadline">Deadline</option>
                  <option value="tentative">Tentative</option>
                  <option value="unscheduled">Unscheduled</option>
                </SelectNative>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">Life Space</span>
                <SelectNative
                  value={overrideSpaceId}
                  onChange={(e) => setOverrideSpaceId(e.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="">None</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </SelectNative>
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-[var(--muted)]">Project</span>
                <SelectNative
                  value={overrideProjectId}
                  onChange={(e) => setOverrideProjectId(e.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="">None</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </SelectNative>
              </label>
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[var(--muted)]">
              Press <kbd className="rounded border border-[var(--border-strong)] px-1 py-0.5 font-mono text-[10px]">Enter</kbd> to save ·{' '}
              <kbd className="rounded border border-[var(--border-strong)] px-1 py-0.5 font-mono text-[10px]">Esc</kbd> to close
            </span>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={close}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!text.trim()}
                onClick={() => void handleSave()}
              >
                {effectiveDateStr && effectiveTimeStr
                  ? 'Add to Calendar'
                  : effectiveSchedulingType === 'deadline'
                    ? 'Save Deadline'
                    : parsed.recurrence
                      ? 'Create Routine'
                      : effectiveDateStr
                        ? 'Schedule'
                        : 'Save to Inbox'}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
