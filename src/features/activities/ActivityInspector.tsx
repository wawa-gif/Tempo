import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  ExternalLink,
  Flag,
  MapPin,
  Play,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { addHours, addMinutes, format, parseISO } from 'date-fns';
import {
  useActivities,
  useCategories,
  useLifeSpaces,
  usePreferences,
  useProjects,
  useRecurrenceRules,
  useSessions,
} from '@/hooks/useLiveData';
import {
  addSubtask,
  archiveActivity,
  createScheduledSession,
  deleteActivityPermanently,
  deleteScheduledSession,
  deleteSubtask,
  duplicateActivity,
  restoreActivitySnapshot,
  restoreScheduledSession,
  toggleActivityComplete,
  toggleSessionComplete,
  toggleSubtask,
  updateActivity,
} from '@/services/activities/activityService';
import {
  applyRecurrenceOccurrenceEdit,
  formatRecurrenceSummary,
  materializeCalendarBlocks,
} from '@/services/recurrence/recurrenceService';
import { suggestRescheduleSlots } from '@/services/scheduling/rescheduleService';
import { useFocusStore } from '@/stores/focusStore';
import { useUndoStore } from '@/stores/undoStore';
import { useUiStore } from '@/stores/uiStore';
import { cn, formatClockTime, formatDuration, fromDateKey, setTimeOnDate, toDateKey } from '@/lib/utils';
import type {
  ActivityStatus,
  ActivityType,
  EnergyLevel,
  PriorityLevel,
  RecurrenceEditScope,
  SchedulingType,
} from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input, SelectNative, Textarea } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { SchedulingBadge } from '@/components/shared/SharedComponents';
import { SourceBadge } from '@/components/shared/SourceBadge';
import { PROVIDER_META } from '@/services/integrations/types';

export function ActivityInspector({
  activityId,
  sessionId,
  recurrenceInstanceDate,
  onClose,
}: {
  activityId: string;
  sessionId?: string;
  recurrenceInstanceDate?: string;
  onClose: () => void;
}) {
  const activities = useActivities(true);
  const sessions = useSessions();
  const spaces = useLifeSpaces();
  const categories = useCategories();
  const projects = useProjects();
  const rules = useRecurrenceRules();
  const preferences = usePreferences();
  const startFocus = useFocusStore((s) => s.start);
  const pushToast = useUndoStore((s) => s.pushToast);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const openAssignmentPrep = useUiStore((s) => s.openAssignmentPrep);

  const activity = activities.find((a) => a.id === activityId);
  const linkedSessions = useMemo(
    () =>
      sessions
        .filter((s) => s.activityId === activityId)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [sessions, activityId],
  );
  const rule = activity?.recurrenceRuleId
    ? rules.find((r) => r.id === activity.recurrenceRuleId)
    : undefined;

  const [newSubtask, setNewSubtask] = useState('');
  const [newSessDate, setNewSessDate] = useState(toDateKey(new Date()));
  const [newSessStart, setNewSessStart] = useState('14:00');
  const [newSessDur, setNewSessDur] = useState(60);
  const [showAddSession, setShowAddSession] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [recScope, setRecScope] = useState<RecurrenceEditScope>('single');

  const suggestions = useMemo(() => {
    if (!showSuggestions || !activity) return [];
    const now = new Date();
    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules,
      spaces,
      rangeStart: now,
      rangeEnd: addHours(now, 24 * 10),
    });
    return suggestRescheduleSlots({
      activity,
      durationMinutes: activity.estimatedDuration ?? 60,
      blocks,
      preferences,
    });
  }, [showSuggestions, activity, activities, sessions, rules, spaces, preferences]);

  if (!activity) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
        <p className="text-sm text-[var(--muted)]">Activity not found.</p>
        <Button variant="outline" size="sm" className="mt-3" onClick={onClose}>
          Close
        </Button>
      </div>
    );
  }

  const isCompleted = activity.status === 'completed';
  const spaceCategories = categories.filter((c) => c.spaceId === activity.spaceId);
  const scheduledTotalMin = linkedSessions.reduce(
    (sum, s) =>
      sum + Math.max(0, Math.round((parseISO(s.endTime).getTime() - parseISO(s.startTime).getTime()) / 60000)),
    0,
  );
  const est = activity.estimatedDuration ?? 0;
  const pct = est > 0 ? Math.min(100, Math.round(((activity.actualDuration || 0) / est) * 100)) : 0;

  const handleToggleDone = async () => {
    const done = await toggleActivityComplete(activity.id);
    pushToast({
      message: done ? `Completed "${activity.title}"` : `Reopened "${activity.title}"`,
      tone: done ? 'success' : 'default',
      undo: async () => {
        await toggleActivityComplete(activity.id);
      },
    });
  };

  const handleAddSession = async () => {
    const start = setTimeOnDate(fromDateKey(newSessDate), newSessStart);
    const end = addMinutes(start, Math.max(15, newSessDur));
    await createScheduledSession({
      activityId: activity.id,
      startTime: start,
      endTime: end,
      isFixed: activity.schedulingType === 'fixed',
    });
    setShowAddSession(false);
    pushToast({ message: 'Session added to calendar', tone: 'success' });
  };

  const handleDuplicate = async () => {
    const copy = await duplicateActivity(activity.id);
    if (copy) pushToast({ message: `Duplicated "${activity.title}"`, tone: 'success' });
  };

  const handleArchive = async () => {
    const snap = await archiveActivity(activity.id);
    if (snap) {
      pushToast({
        message: `Archived "${snap.title}"`,
        undo: async () => {
          await updateActivity(snap.id, { status: snap.status, archivedAt: undefined });
        },
      });
      onClose();
    }
  };

  const handleDelete = async () => {
    if (rule && recurrenceInstanceDate) {
      await applyRecurrenceOccurrenceEdit({
        ruleId: rule.id,
        instanceDate: recurrenceInstanceDate,
        scope: recScope,
        patch: { delete: true },
      });
      pushToast({
        message:
          recScope === 'single'
            ? 'Skipped this occurrence'
            : recScope === 'future'
              ? 'Removed this and future occurrences'
              : 'Deleted recurring activity',
      });
      onClose();
      return;
    }

    const snap = await deleteActivityPermanently(activity.id);
    if (snap.activity) {
      pushToast({
        message: `Deleted "${snap.activity.title}"`,
        undo: async () => {
          await restoreActivitySnapshot(snap.activity!, snap.sessions, snap.rule);
        },
      });
      onClose();
    }
  };

  const handleQuickRecEdit = async (patch: { title?: string; location?: string }) => {
    if (rule && recurrenceInstanceDate && recScope !== 'all') {
      await applyRecurrenceOccurrenceEdit({
        ruleId: rule.id,
        instanceDate: recurrenceInstanceDate,
        scope: recScope,
        patch,
      });
    } else {
      await updateActivity(activity.id, patch);
    }
  };

  return (
    <div className="flex h-full flex-col bg-[var(--surface)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-4 py-3 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={() => void handleToggleDone()}
            aria-label={isCompleted ? 'Mark incomplete' : 'Mark complete'}
            className={cn(
              'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer',
              isCompleted
                ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'border-[var(--border-strong)] hover:border-[var(--accent)] text-transparent hover:text-[var(--accent)]',
            )}
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </button>
          <SchedulingBadge type={activity.schedulingType} />
          {activity.isSample && <Badge variant="neutral">Sample</Badge>}
        </div>
        <div className="flex items-center gap-1">
          {activity.deadline && !isCompleted && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => openAssignmentPrep(activity.id)}
              title="Break down and schedule preparation sessions"
              className="text-xs"
            >
              <Sparkles className="h-3 w-3 text-[var(--accent-strong)]" />
              Prep
            </Button>
          )}
          <Button
            variant="soft"
            size="sm"
            onClick={() => startFocus(activity.id, activity.title, sessionId)}
            title="Start focus timer"
          >
            <Play className="h-3 w-3" />
            Focus
          </Button>
          <button
            onClick={onClose}
            aria-label="Close inspector"
            className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-strong)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto tempo-scroll px-4 py-4 space-y-5">
        {/* External source link banner */}
        {activity.externalSource && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <SourceBadge
                  provider={activity.externalSource.provider}
                  courseName={activity.externalSource.courseName}
                />
                {activity.externalSource.sender && (
                  <span className="text-[11px] text-[var(--muted)] truncate max-w-[160px]">
                    {activity.externalSource.sender}
                  </span>
                )}
              </div>
              {activity.externalSource.externalUrl && (
                <a
                  href={activity.externalSource.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[var(--accent-strong)] hover:underline shrink-0"
                >
                  {PROVIDER_META[activity.externalSource.provider].openLabel}
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            {activity.externalSource.hasDeadlineConflict && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--warning)]/45 bg-[var(--warning-soft)] px-3 py-2 text-[11px] text-[var(--ink-strong)]">
                Deadline moved earlier ({activity.externalSource.previousDeadline?.slice(0, 10) ?? 'earlier'} → {activity.deadline?.slice(0, 10)}). At least one linked study session ends after the new due date.
              </div>
            )}
            {activity.externalSource.removedAt && (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-2 text-[11px] text-[var(--ink)]">
                This item is no longer present in the external feed. Your local notes and sessions were preserved.
              </div>
            )}
          </div>
        )}

        {/* Recurrence scope banner if opened from a specific occurrence */}
        {rule && recurrenceInstanceDate && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--accent-soft)] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-strong)]">
              <Repeat className="h-3.5 w-3.5" />
              Editing occurrence on {format(fromDateKey(recurrenceInstanceDate), 'EEE, MMM d')}
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'single', label: 'This only' },
                  { id: 'future', label: 'This & future' },
                  { id: 'all', label: 'All events' },
                ] as { id: RecurrenceEditScope; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setRecScope(opt.id)}
                  className={cn(
                    'rounded-[var(--radius-xs)] px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors',
                    recScope === opt.id
                      ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
                      : 'text-[var(--accent-strong)] hover:bg-[var(--surface)]/40',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Title & Notes */}
        <div className="space-y-2.5">
          <input
            value={activity.title}
            onChange={(e) => void handleQuickRecEdit({ title: e.target.value })}
            aria-label="Activity title"
            className={cn(
              'w-full bg-transparent font-display text-xl font-bold tracking-tight text-[var(--ink-strong)] focus:outline-none border-b border-transparent focus:border-[var(--accent)] pb-1',
              isCompleted && 'line-through opacity-65',
            )}
          />
          <Textarea
            value={activity.description ?? ''}
            onChange={(e) => void updateActivity(activity.id, { description: e.target.value })}
            placeholder="Add notes, links, or context..."
            className="min-h-[68px] text-sm"
          />
        </div>

        {/* Core Metadata Grid */}
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Type
            </span>
            <SelectNative
              value={activity.type}
              onChange={(e) =>
                void updateActivity(activity.id, { type: e.target.value as ActivityType })
              }
            >
              <option value="task">Task</option>
              <option value="event">Event</option>
              <option value="deadline">Deadline</option>
              <option value="routine">Routine</option>
              <option value="reminder">Reminder</option>
              <option value="personal_plan">Personal plan</option>
            </SelectNative>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Scheduling
            </span>
            <SelectNative
              value={activity.schedulingType}
              onChange={(e) =>
                void updateActivity(activity.id, {
                  schedulingType: e.target.value as SchedulingType,
                })
              }
            >
              <option value="fixed">Fixed (locked)</option>
              <option value="flexible">Flexible</option>
              <option value="time_window">Time window</option>
              <option value="deadline">Deadline marker</option>
              <option value="frequency">Frequency routine</option>
              <option value="tentative">Tentative</option>
              <option value="unscheduled">Unscheduled</option>
            </SelectNative>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Status
            </span>
            <SelectNative
              value={activity.status}
              onChange={(e) =>
                void updateActivity(activity.id, { status: e.target.value as ActivityStatus })
              }
            >
              <option value="backlog">Backlog</option>
              <option value="todo">To do</option>
              <option value="in_progress">In progress</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
            </SelectNative>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Priority
            </span>
            <SelectNative
              value={activity.priority}
              onChange={(e) =>
                void updateActivity(activity.id, { priority: e.target.value as PriorityLevel })
              }
            >
              <option value="none">None</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </SelectNative>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Life Space
            </span>
            <SelectNative
              value={activity.spaceId ?? ''}
              onChange={(e) =>
                void updateActivity(activity.id, {
                  spaceId: e.target.value || undefined,
                  categoryId: undefined,
                })
              }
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
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Category
            </span>
            <SelectNative
              value={activity.categoryId ?? ''}
              onChange={(e) =>
                void updateActivity(activity.id, { categoryId: e.target.value || undefined })
              }
            >
              <option value="">None</option>
              {spaceCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </SelectNative>
          </label>

          <label className="space-y-1 col-span-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Project
            </span>
            <SelectNative
              value={activity.projectId ?? ''}
              onChange={(e) =>
                void updateActivity(activity.id, { projectId: e.target.value || undefined })
              }
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </SelectNative>
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Est. duration (min)
            </span>
            <Input
              type="number"
              min={5}
              step={15}
              value={activity.estimatedDuration ?? ''}
              placeholder="60"
              onChange={(e) =>
                void updateActivity(activity.id, {
                  estimatedDuration: e.target.value ? parseInt(e.target.value, 10) : undefined,
                })
              }
              className="tabular-nums"
            />
          </label>

          <label className="space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
              Energy
            </span>
            <SelectNative
              value={activity.energyLevel ?? ''}
              onChange={(e) =>
                void updateActivity(activity.id, {
                  energyLevel: (e.target.value || undefined) as EnergyLevel | undefined,
                })
              }
            >
              <option value="">Unspecified</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </SelectNative>
          </label>

          <label className="space-y-1 col-span-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1">
              <Flag className="h-3 w-3" /> Deadline
            </span>
            <div className="flex gap-2">
              <Input
                type="date"
                value={activity.deadline ? activity.deadline.slice(0, 10) : ''}
                onChange={(e) =>
                  void updateActivity(activity.id, {
                    deadline: e.target.value || undefined,
                    deadlineHasTime: false,
                  })
                }
                className="tabular-nums"
              />
              {activity.deadline && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void updateActivity(activity.id, {
                      deadline: undefined,
                      deadlineHasTime: false,
                    })
                  }
                >
                  Clear
                </Button>
              )}
            </div>
          </label>

          <label className="space-y-1 col-span-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1">
              <MapPin className="h-3 w-3" /> Location
            </span>
            <Input
              value={activity.location ?? ''}
              placeholder="Room, café, URL..."
              onChange={(e) => void handleQuickRecEdit({ location: e.target.value })}
            />
          </label>
        </div>

        {/* Time Window bounds */}
        {activity.schedulingType === 'time_window' && (
          <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[var(--muted)]">Earliest start</span>
              <Input
                type="time"
                value={activity.earliestStart ?? '16:00'}
                onChange={(e) =>
                  void updateActivity(activity.id, { earliestStart: e.target.value })
                }
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-[var(--muted)]">Latest end</span>
              <Input
                type="time"
                value={activity.latestEnd ?? '20:00'}
                onChange={(e) => void updateActivity(activity.id, { latestEnd: e.target.value })}
              />
            </label>
          </div>
        )}

        {/* Tentative availability toggle */}
        {activity.schedulingType === 'tentative' && (
          <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5">
            <div>
              <p className="text-xs font-semibold text-[var(--ink-strong)]">Block availability</p>
              <p className="text-[11px] text-[var(--muted)]">
                Count this tentative plan as busy in Availability & Find Time.
              </p>
            </div>
            <Switch
              checked={Boolean(activity.blocksAvailability)}
              onCheckedChange={(checked) =>
                void updateActivity(activity.id, { blocksAvailability: checked })
              }
            />
          </div>
        )}

        {/* Effort Progress */}
        {(est > 0 || activity.actualDuration > 0 || scheduledTotalMin > 0) && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[var(--ink-strong)] flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                Time investment
              </span>
              <span className="tabular-nums text-[var(--muted)]">
                {formatDuration(activity.actualDuration)} actual
                {est > 0 ? ` / ${formatDuration(est)} est.` : ''}
              </span>
            </div>
            {est > 0 && <Progress value={pct} label="Activity time progress" />}
            <p className="text-[11px] text-[var(--muted)] tabular-nums">
              {linkedSessions.length} linked session{linkedSessions.length === 1 ? '' : 's'} (
              {formatDuration(scheduledTotalMin)} scheduled)
            </p>
          </div>
        )}

        {/* Recurrence summary */}
        {rule && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-[var(--accent-strong)]" />
              <div>
                <p className="font-semibold text-[var(--ink-strong)]">
                  {formatRecurrenceSummary(rule)}
                </p>
                <p className="text-[11px] text-[var(--muted)]">
                  {rule.exceptions.length} exception{rule.exceptions.length === 1 ? '' : 's'}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Linked Scheduled Sessions */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
              Linked Sessions ({linkedSessions.length})
            </h3>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => openFindTime(activity.id)}
              >
                <Search className="h-3 w-3" />
                Find time
              </Button>
              <Button
                size="sm"
                variant="soft"
                className="h-7 px-2 text-xs"
                onClick={() => setShowAddSession((v) => !v)}
              >
                <CalendarPlus className="h-3 w-3" />
                Add
              </Button>
            </div>
          </div>

          {showAddSession && (
            <div className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface-subtle)] p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="date"
                  value={newSessDate}
                  onChange={(e) => setNewSessDate(e.target.value)}
                  className="h-8 text-xs tabular-nums"
                />
                <Input
                  type="time"
                  value={newSessStart}
                  onChange={(e) => setNewSessStart(e.target.value)}
                  className="h-8 text-xs tabular-nums"
                />
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={15}
                  step={15}
                  value={newSessDur}
                  onChange={(e) => setNewSessDur(parseInt(e.target.value || '60', 10))}
                  className="h-8 w-24 text-xs tabular-nums"
                />
                <span className="text-xs text-[var(--muted)] flex-1">minutes</span>
                <Button size="sm" variant="primary" className="h-8" onClick={() => void handleAddSession()}>
                  Schedule
                </Button>
              </div>
            </div>
          )}

          {linkedSessions.length === 0 ? (
            <p className="text-xs text-[var(--muted)] italic py-1">
              No calendar sessions linked yet. Add one above or use Find Time.
            </p>
          ) : (
            <div className="space-y-1.5">
              {linkedSessions.map((sess) => {
                const sStart = parseISO(sess.startTime);
                const sEnd = parseISO(sess.endTime);
                const isDone = sess.status === 'completed';
                return (
                  <div
                    key={sess.id}
                    className={cn(
                      'flex items-center gap-2.5 rounded-[var(--radius-sm)] border px-2.5 py-2 text-xs',
                      sess.id === sessionId
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)]',
                    )}
                  >
                    <button
                      onClick={() => void toggleSessionComplete(sess.id)}
                      aria-label={isDone ? 'Mark session incomplete' : 'Complete session'}
                      className="text-[var(--accent-strong)] cursor-pointer shrink-0"
                    >
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Circle className="h-4 w-4 text-[var(--muted)]" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={cn('font-medium tabular-nums', isDone && 'line-through opacity-70')}>
                        {format(sStart, 'EEE, MMM d')}
                      </p>
                      <p className="text-[11px] text-[var(--muted)] tabular-nums">
                        {formatClockTime(sStart, preferences.timeFormat)} –{' '}
                        {formatClockTime(sEnd, preferences.timeFormat)}
                      </p>
                    </div>
                    <button
                      aria-label="Remove session (keeps parent activity)"
                      onClick={async () => {
                        const deleted = await deleteScheduledSession(sess.id);
                        if (deleted) {
                          pushToast({
                            message: 'Removed session (activity kept)',
                            undo: () => restoreScheduledSession(deleted),
                          });
                        }
                      }}
                      className="rounded p-1 text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Smart Rescheduling */}
          <div className="pt-1">
            <Button
              size="sm"
              variant="outline"
              className="w-full text-xs"
              onClick={() => setShowSuggestions((v) => !v)}
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
              {showSuggestions ? 'Hide smart suggestions' : 'Smart reschedule suggestions'}
            </Button>
            {showSuggestions && (
              <div className="mt-2 space-y-1.5">
                {suggestions.length === 0 ? (
                  <p className="text-xs text-[var(--muted)]">
                    No matching open windows found before the deadline.
                  </p>
                ) : (
                  suggestions.map((slot) => (
                    <button
                      key={slot.start.toISOString()}
                      onClick={async () => {
                        await createScheduledSession({
                          activityId: activity.id,
                          startTime: slot.start,
                          endTime: slot.end,
                        });
                        setShowSuggestions(false);
                        pushToast({
                          message: `Scheduled for ${format(slot.start, 'EEE, MMM d')}`,
                          tone: 'success',
                        });
                      }}
                      className="flex w-full items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-xs hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                    >
                      <div>
                        <p className="font-semibold text-[var(--ink-strong)] tabular-nums">
                          {format(slot.start, 'EEE, MMM d')} ·{' '}
                          {formatClockTime(slot.start, preferences.timeFormat)}
                        </p>
                        <p className="text-[11px] text-[var(--muted)]">{slot.reason}</p>
                      </div>
                      <span className="font-medium text-[var(--accent-strong)]">Pick</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Subtasks */}
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
            Subtasks ({activity.subtasks.filter((s) => s.completed).length}/{activity.subtasks.length})
          </h3>
          <div className="space-y-1">
            {activity.subtasks.map((st) => (
              <div key={st.id} className="flex items-center gap-2 rounded-[var(--radius-xs)] px-1 py-1 hover:bg-[var(--surface-subtle)]">
                <button
                  onClick={() => void toggleSubtask(activity.id, st.id)}
                  className="text-[var(--accent-strong)] cursor-pointer shrink-0"
                >
                  {st.completed ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <Circle className="h-4 w-4 text-[var(--muted)]" />
                  )}
                </button>
                <span
                  className={cn(
                    'flex-1 text-sm',
                    st.completed && 'line-through text-[var(--muted)]',
                  )}
                >
                  {st.title}
                </span>
                <button
                  onClick={() => void deleteSubtask(activity.id, st.id)}
                  aria-label="Delete subtask"
                  className="text-[var(--muted)] hover:text-[var(--danger)] p-0.5 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-1.5">
            <Input
              placeholder="Add subtask..."
              value={newSubtask}
              onChange={(e) => setNewSubtask(e.target.value)}
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && newSubtask.trim()) {
                  await addSubtask(activity.id, newSubtask);
                  setNewSubtask('');
                }
              }}
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={async () => {
                if (newSubtask.trim()) {
                  await addSubtask(activity.id, newSubtask);
                  setNewSubtask('');
                }
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => void handleDuplicate()}>
            <Copy className="h-3.5 w-3.5" />
            Duplicate
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void handleArchive()}>
            <Archive className="h-3.5 w-3.5" />
            Archive
          </Button>
        </div>
        {confirmDelete ? (
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={() => void handleDelete()}>
              Confirm
            </Button>
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            className="text-[var(--danger)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        )}
      </div>
    </div>
  );
}
