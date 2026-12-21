import { useMemo, useState } from 'react';
import { Check, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import {
  createActivityWithRecurrence,
  deleteActivityPermanently,
} from '@/services/activities/activityService';
import {
  formatRecurrenceSummary,
  getFrequencyProgress,
  logFrequencyCompletion,
} from '@/services/recurrence/recurrenceService';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { cn, formatDuration, toDateKey } from '@/lib/utils';
import type { RecurrenceFrequency, RecurrenceKind } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input, SelectNative } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, SpacePill } from '@/components/shared/SharedComponents';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function RoutinesPage() {
  const { activities, recurrenceRules, spaces, preferences } = useTempoSnapshot();
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const openInspector = useUiStore((s) => s.openInspector);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<RecurrenceKind>('frequency');
  const [frequency, setFrequency] = useState<RecurrenceFrequency>('weekly');
  const [timesPerPeriod, setTimesPerPeriod] = useState(3);
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 3, 5]);
  const [startTime, setStartTime] = useState('09:00');
  const [duration, setDuration] = useState(60);
  const [spaceId, setSpaceId] = useState('');

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const actMap = useMemo(() => new Map(activities.map((a) => [a.id, a])), [activities]);

  const routines = useMemo(
    () =>
      recurrenceRules
        .map((rule) => ({ rule, activity: actMap.get(rule.activityId) }))
        .filter(
          (x): x is { rule: typeof x.rule; activity: NonNullable<typeof x.activity> } =>
            Boolean(x.activity) &&
            (activeSpaceIds.length === 0 ||
              Boolean(x.activity?.spaceId && activeSpaceIds.includes(x.activity.spaceId))),
        ),
    [recurrenceRules, actMap, activeSpaceIds],
  );

  const frequencyRoutines = routines.filter((r) => r.rule.kind === 'frequency');
  const calendarRoutines = routines.filter((r) => r.rule.kind === 'calendar');

  const toggleDay = (d: number) =>
    setSelectedDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b),
    );

  const handleCreate = async () => {
    if (!title.trim()) return;
    await createActivityWithRecurrence(
      {
        title: title.trim(),
        type: 'routine',
        spaceId: spaceId || undefined,
        schedulingType: kind === 'frequency' ? 'frequency' : 'fixed',
      },
      {
        kind,
        frequency,
        interval: 1,
        selectedDays: kind === 'calendar' && frequency === 'weekly' ? selectedDays : [],
        timesPerPeriod: kind === 'frequency' ? timesPerPeriod : undefined,
        startDate: toDateKey(new Date()),
        startTime: kind === 'calendar' ? startTime : undefined,
        durationMinutes: duration,
      },
    );
    setTitle('');
    setCreateOpen(false);
    pushToast({ message: 'Routine created', tone: 'success' });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
            Routines
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Recurring rhythms and flexible frequency habits — no streak counters or guilt mechanics.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New routine
        </Button>
      </header>

      {routines.length === 0 ? (
        <EmptyState
          icon={Repeat}
          title="No routines set up yet"
          description="Add recurring classes, weekly planning, or flexible habits like exercising three times a week."
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              Create a routine
            </Button>
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Frequency-Based Routines */}
          {frequencyRoutines.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
                Frequency-based rhythms
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {frequencyRoutines.map(({ rule, activity }) => {
                  const progress = getFrequencyProgress(rule, new Date(), preferences.weekStart);
                  const doneToday = (rule.completedDates ?? []).includes(toDateKey(new Date()));
                  return (
                    <div key={rule.id} className="tempo-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          onClick={() => openInspector({ kind: 'activity', id: activity.id })}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <p className="font-display text-base font-bold text-[var(--ink-strong)] truncate hover:text-[var(--accent-strong)]">
                            {activity.title}
                          </p>
                          <p className="text-xs text-[var(--muted)] mt-0.5 flex items-center gap-2">
                            <span>{formatRecurrenceSummary(rule)}</span>
                            <span className="tabular-nums">· {formatDuration(rule.durationMinutes)}</span>
                          </p>
                        </button>
                        <SpacePill
                          space={activity.spaceId ? spaceMap.get(activity.spaceId) : undefined}
                          compact
                        />
                      </div>

                      {/* Calm dot progress tracker (no streak pressure!) */}
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: progress.targetCount }, (_, idx) => (
                            <span
                              key={idx}
                              className={cn(
                                'h-3 w-7 rounded-full border transition-colors',
                                idx < progress.completedCount
                                  ? 'border-[var(--accent)] bg-[var(--accent)]'
                                  : 'border-[var(--border-strong)] bg-[var(--surface-subtle)]',
                              )}
                            />
                          ))}
                          <span className="ml-1.5 text-xs font-medium text-[var(--muted)] tabular-nums">
                            {progress.completedCount}/{progress.targetCount} this{' '}
                            {rule.frequency === 'daily'
                              ? 'day'
                              : rule.frequency === 'monthly'
                                ? 'month'
                                : 'week'}
                          </span>
                        </div>
                        <Button
                          size="sm"
                          variant={doneToday ? 'secondary' : 'soft'}
                          className="h-7 text-xs"
                          onClick={async () => {
                            const logged = await logFrequencyCompletion(rule.id);
                            pushToast({
                              message: logged ? `Logged "${activity.title}"` : 'Unlogged today',
                              tone: logged ? 'success' : 'default',
                            });
                          }}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {doneToday ? 'Done today' : 'Log today'}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Calendar Recurring Activities */}
          {calendarRoutines.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
                Scheduled recurring commitments
              </h2>
              <div className="space-y-2">
                {calendarRoutines.map(({ rule, activity }) => (
                  <div
                    key={rule.id}
                    className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 tempo-card px-4 py-3"
                  >
                    <button
                      onClick={() => openInspector({ kind: 'activity', id: activity.id })}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Repeat className="h-4 w-4 text-[var(--accent-strong)] shrink-0" />
                        <p className="font-semibold text-sm text-[var(--ink-strong)] truncate">
                          {activity.title}
                        </p>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                        <span>{formatRecurrenceSummary(rule)}</span>
                        {rule.startTime && <span>· {rule.startTime}</span>}
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDuration(rule.durationMinutes)}
                        </span>
                        {rule.exceptions.length > 0 && (
                          <span>· {rule.exceptions.length} exception(s)</span>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <SpacePill
                        space={activity.spaceId ? spaceMap.get(activity.spaceId) : undefined}
                        compact
                      />
                      <button
                        onClick={async () => {
                          await deleteActivityPermanently(activity.id);
                          pushToast({ message: `Deleted "${activity.title}"` });
                        }}
                        aria-label={`Delete ${activity.title}`}
                        className="rounded p-1.5 text-[var(--muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Create Routine Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New routine</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">Title</span>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Gym, CS 301 Lecture, Weekly Review"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Style</span>
                <SelectNative value={kind} onChange={(e) => setKind(e.target.value as RecurrenceKind)}>
                  <option value="frequency">Flexible frequency</option>
                  <option value="calendar">Fixed calendar days</option>
                </SelectNative>
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Period</span>
                <SelectNative
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value as RecurrenceFrequency)}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </SelectNative>
              </label>
            </div>

            {kind === 'frequency' ? (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">
                  Target times per {frequency === 'daily' ? 'day' : frequency === 'monthly' ? 'month' : 'week'}
                </span>
                <Input
                  type="number"
                  min={1}
                  max={14}
                  value={timesPerPeriod}
                  onChange={(e) => setTimesPerPeriod(parseInt(e.target.value || '1', 10))}
                  className="tabular-nums"
                />
              </label>
            ) : (
              <>
                {frequency === 'weekly' && (
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-[var(--muted)]">Days</span>
                    <div className="grid grid-cols-7 gap-1">
                      {DAY_LABELS.map((d, i) => (
                        <button
                          key={d}
                          onClick={() => toggleDay(i)}
                          className={cn(
                            'rounded-[var(--radius-xs)] border py-1.5 text-[11px] font-semibold cursor-pointer',
                            selectedDays.includes(i)
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]',
                          )}
                        >
                          {d.slice(0, 2)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--muted)]">Start time</span>
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="tabular-nums"
                  />
                </label>
              </>
            )}

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Duration (min)</span>
                <Input
                  type="number"
                  min={5}
                  step={15}
                  value={duration}
                  onChange={(e) => setDuration(parseInt(e.target.value || '60', 10))}
                  className="tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Life Space</span>
                <SelectNative value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>
                  <option value="">None</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </SelectNative>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleCreate()} disabled={!title.trim()}>
                Save routine
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
