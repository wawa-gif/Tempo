import { useEffect, useMemo, useState } from 'react';
import { addDays, format, startOfDay } from 'date-fns';
import { AlertCircle, CalendarCheck, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivityTemplates, useTempoSnapshot } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { findSplitSchedulePlan } from '@/services/scheduling/availabilityService';
import {
  createScheduledSession,
  deleteScheduledSession,
  updateActivity,
} from '@/services/activities/activityService';
import { createId, formatClockTime, formatDuration, fromDateKey } from '@/lib/utils';
import type { ActivityTemplateStep } from '@/types/domain';

export function AssignmentPrepModal() {
  const activityId = useUiStore((s) => s.assignmentPrepActivityId);
  const close = useUiStore((s) => s.closeAssignmentPrep);
  const { activities, sessions, recurrenceRules, spaces, preferences } = useTempoSnapshot();
  const templates = useActivityTemplates();
  const pushToast = useUndoStore((s) => s.pushToast);

  const prepTemplates = useMemo(
    () => templates.filter((t) => t.kind === 'assignment_prep'),
    [templates],
  );
  const activity = useMemo(
    () => activities.find((a) => a.id === activityId) ?? null,
    [activities, activityId],
  );

  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [steps, setSteps] = useState<ActivityTemplateStep[]>([]);
  const [newStepTitle, setNewStepTitle] = useState('');
  const [newStepMinutes, setNewStepMinutes] = useState(60);
  const [maxSessionMinutes, setMaxSessionMinutes] = useState(90);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (activity && prepTemplates.length > 0 && steps.length === 0) {
      const first = prepTemplates[0]!;
      setSelectedTemplateId(first.id);
      setSteps(first.steps ? first.steps.map((s) => ({ ...s })) : []);
    }
    if (!activity) {
      setSteps([]);
      setSelectedTemplateId('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activity?.id, prepTemplates.length]);

  const applyTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId);
    const tpl = prepTemplates.find((t) => t.id === tplId);
    if (tpl?.steps) {
      setSteps(tpl.steps.map((s) => ({ ...s })));
    }
  };

  const totalMinutes = useMemo(
    () => steps.reduce((sum, s) => sum + Math.max(15, s.durationMinutes), 0),
    [steps],
  );

  const deadlineDate = useMemo(() => {
    if (!activity?.deadline) return addDays(startOfDay(new Date()), 6);
    const parsed = fromDateKey(activity.deadline.slice(0, 10));
    return parsed.getTime() >= startOfDay(new Date()).getTime()
      ? parsed
      : addDays(startOfDay(new Date()), 2);
  }, [activity?.deadline]);

  const splitPlan = useMemo(() => {
    if (!activity || totalMinutes <= 0) return null;
    const start = startOfDay(new Date());
    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: start,
      rangeEnd: addDays(deadlineDate, 1),
    });
    return findSplitSchedulePlan(
      {
        durationMinutes: totalMinutes,
        startDate: start,
        endDate: deadlineDate,
        minSessionMinutes: 30,
        maxSessionMinutes,
        breakMinutes: 15,
        allowSplit: true,
        includeBuffer: true,
      },
      blocks,
      preferences,
    );
  }, [
    activity,
    totalMinutes,
    deadlineDate,
    maxSessionMinutes,
    activities,
    sessions,
    recurrenceRules,
    spaces,
    preferences,
  ]);

  const handleAddStep = () => {
    const t = newStepTitle.trim();
    if (!t) return;
    setSteps((prev) => [...prev, { title: t, durationMinutes: Math.max(15, newStepMinutes) }]);
    setNewStepTitle('');
  };

  const handleApplyPlan = async () => {
    if (!activity) return;
    setApplying(true);
    try {
      const prevSubtasks = [...activity.subtasks];
      const prevEstimate = activity.estimatedDuration;
      const newSubtasks = [
        ...activity.subtasks,
        ...steps.map((s) => ({
          id: createId('st'),
          title: `${s.title} (${formatDuration(s.durationMinutes)})`,
          completed: false,
        })),
      ];
      await updateActivity(activity.id, {
        estimatedDuration: totalMinutes,
        subtasks: newSubtasks,
      });

      const createdSessionIds: string[] = [];
      if (splitPlan && splitPlan.sessions.length > 0) {
        for (const s of splitPlan.sessions) {
          const sess = await createScheduledSession({
            activityId: activity.id,
            startTime: s.start,
            endTime: s.end,
            isFixed: false,
            blocksAvailability: true,
            notes: `Preparation session for ${activity.title}`,
          });
          createdSessionIds.push(sess.id);
        }
      }

      pushToast({
        message: `Prep plan applied to "${activity.title}"`,
        description: `${steps.length} subtask${steps.length === 1 ? '' : 's'} · ${createdSessionIds.length} study session${createdSessionIds.length === 1 ? '' : 's'} booked`,
        tone: 'success',
        undo: async () => {
          await updateActivity(activity.id, {
            subtasks: prevSubtasks,
            estimatedDuration: prevEstimate,
          });
          for (const id of createdSessionIds) {
            await deleteScheduledSession(id);
          }
        },
      });
      close();
    } finally {
      setApplying(false);
    }
  };

  return (
    <Dialog open={Boolean(activity)} onOpenChange={(isOpen) => !isOpen && close()}>
      <DialogContent className="max-w-xl max-h-[88dvh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-strong)]" />
            <DialogTitle className="text-base">Plan Assignment Preparation</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            {activity
              ? `Break down "${activity.title}" using an editable template and book linked study sessions before ${format(deadlineDate, 'EEE, MMM d')}.`
              : ''}
          </DialogDescription>
        </DialogHeader>

        {activity && (
          <div className="space-y-4">
            {/* Template selector */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Starting template (fully editable)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {prepTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.id)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                      selectedTemplateId === tpl.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {tpl.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Editable steps */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Preparation steps
                </p>
                <span className="text-xs font-semibold tabular-nums text-[var(--accent-strong)]">
                  Total: {formatDuration(totalMinutes)}
                </span>
              </div>
              <div className="space-y-1.5">
                {steps.map((step, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5"
                  >
                    <Input
                      value={step.title}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)),
                        )
                      }
                      className="h-7 flex-1 border-transparent bg-transparent text-xs focus-visible:ring-0"
                    />
                    <Input
                      type="number"
                      min={15}
                      step={15}
                      value={step.durationMinutes}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((s, i) =>
                            i === idx
                              ? { ...s, durationMinutes: Math.max(15, Number(e.target.value) || 30) }
                              : s,
                          ),
                        )
                      }
                      className="h-7 w-18 text-xs tabular-nums text-right"
                      aria-label={`Minutes for ${step.title}`}
                    />
                    <span className="text-[11px] text-[var(--muted)]">m</span>
                    <button
                      type="button"
                      onClick={() => setSteps((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove ${step.title}`}
                      className="rounded p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 pt-1">
                <Input
                  value={newStepTitle}
                  onChange={(e) => setNewStepTitle(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddStep()}
                  placeholder="Add custom step..."
                  className="h-8 text-xs flex-1"
                />
                <Input
                  type="number"
                  min={15}
                  step={15}
                  value={newStepMinutes}
                  onChange={(e) => setNewStepMinutes(Math.max(15, Number(e.target.value) || 30))}
                  className="h-8 w-20 text-xs tabular-nums"
                />
                <Button size="sm" variant="outline" className="h-8" onClick={handleAddStep}>
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {/* Session length + Split Schedule Preview */}
            <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--ink-strong)]">
                  Proposed study schedule before deadline
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                  Max session:
                  <select
                    value={maxSessionMinutes}
                    onChange={(e) => setMaxSessionMinutes(Number(e.target.value))}
                    className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] text-[var(--ink)]"
                  >
                    <option value={60}>1h</option>
                    <option value={90}>1.5h</option>
                    <option value={120}>2h</option>
                  </select>
                </label>
              </div>

              {splitPlan && (
                <>
                  <div
                    className={`flex items-start gap-2 rounded-[var(--radius-xs)] px-2.5 py-2 text-xs ${
                      splitPlan.satisfied
                        ? 'bg-[var(--accent-soft)] text-[var(--ink-strong)]'
                        : 'bg-[var(--warning-soft)] text-[var(--ink-strong)]'
                    }`}
                  >
                    <AlertCircle
                      className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                        splitPlan.satisfied ? 'text-[var(--accent-strong)]' : 'text-[var(--warning)]'
                      }`}
                    />
                    <p>{splitPlan.explanation}</p>
                  </div>
                  {splitPlan.sessions.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {splitPlan.sessions.map((s, idx) => (
                        <div
                          key={idx}
                          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] tabular-nums"
                        >
                          <p className="font-semibold text-[var(--ink-strong)]">
                            {format(s.start, 'EEE, MMM d')}
                          </p>
                          <p className="text-[var(--muted)]">
                            {formatClockTime(s.start, preferences.timeFormat)} –{' '}
                            {formatClockTime(s.end, preferences.timeFormat)} ({formatDuration(s.durationMinutes)})
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={applying || steps.length === 0}
                onClick={() => void handleApplyPlan()}
              >
                <CalendarCheck className="h-4 w-4" />
                Apply prep plan ({splitPlan?.sessions.length ?? 0} sessions)
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
