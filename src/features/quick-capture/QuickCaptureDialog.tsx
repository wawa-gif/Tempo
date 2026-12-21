import { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { useLifeSpaces, usePreferences, useProjects } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { parseQuickCapture } from '@/services/parsing/quickCaptureParser';
import {
  createActivity,
  createActivityWithRecurrence,
  createScheduledSession,
  deleteActivityPermanently,
} from '@/services/activities/activityService';
import { formatClockTime, formatDuration, fromDateKey, setTimeOnDate, toDateKey } from '@/lib/utils';
import type { SchedulingType } from '@/types/domain';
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
  const pushToast = useUndoStore((s) => s.pushToast);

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

  const handleSave = async () => {
    const title = parsed.title || text.trim();
    if (!title) return;

    const spaceId = overrideSpaceId || undefined;
    const projectId = overrideProjectId || undefined;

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
        : effectiveDateStr
          ? 'flexible'
          : 'unscheduled',
      spaceId,
      projectId,
      estimatedDuration: effectiveDuration ?? (effectiveTimeStr ? 60 : undefined),
      preferredDate: !effectiveTimeStr && effectiveDateStr ? effectiveDateStr : undefined,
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

              <div className="pt-1 flex items-center justify-between">
                <button
                  onClick={() => setShowAdjust((v) => !v)}
                  className="text-xs font-medium text-[var(--accent-strong)] hover:underline cursor-pointer"
                >
                  {showAdjust ? 'Hide adjustments' : 'Adjust date, time, space or type'}
                </button>
              </div>
            </div>
          ) : (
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
          )}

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
