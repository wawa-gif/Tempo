import { useEffect, useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { CalendarCheck, Clock, Search, Sparkles, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { findAvailableTimeSlots } from '@/services/scheduling/availabilityService';
import { createScheduledSession } from '@/services/activities/activityService';
import { formatClockTime, formatDuration, fromDateKey, toDateKey } from '@/lib/utils';
import { Input, SelectNative } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';

const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function FindTimeDrawer() {
  const open = useUiStore((s) => s.findTimeOpen);
  const preselectedActivityId = useUiStore((s) => s.findTimeActivityId);
  const close = useUiStore((s) => s.closeFindTime);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const pushToast = useUndoStore((s) => s.pushToast);

  const { activities, sessions, recurrenceRules, spaces, preferences } = useTempoSnapshot();

  const [activityId, setActivityId] = useState<string>('');
  const [durationMinutes, setDurationMinutes] = useState(120);
  const [startDate, setStartDate] = useState(toDateKey(new Date()));
  const [endDate, setEndDate] = useState(toDateKey(addDays(new Date(), 6)));
  const [earliestTime, setEarliestTime] = useState(preferences.planningHours.start);
  const [latestTime, setLatestTime] = useState(preferences.planningHours.end);
  const [preferredDays, setPreferredDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [includeBuffer, setIncludeBuffer] = useState(true);

  useEffect(() => {
    if (open) {
      const targetAct = activities.find((a) => a.id === preselectedActivityId);
      setActivityId(preselectedActivityId ?? '');
      setDurationMinutes(targetAct?.estimatedDuration ?? 120);
      setStartDate(toDateKey(new Date()));
      setEndDate(
        targetAct?.deadline
          ? targetAct.deadline.slice(0, 10)
          : toDateKey(addDays(new Date(), 6)),
      );
      setEarliestTime(targetAct?.earliestStart ?? preferences.planningHours.start);
      setLatestTime(targetAct?.latestEnd ?? preferences.planningHours.end);
    }
  }, [open, preselectedActivityId, activities, preferences.planningHours]);

  const results = useMemo(() => {
    if (!open) return [];
    const sDate = fromDateKey(startDate);
    const eDate = fromDateKey(endDate);
    if (eDate.getTime() < sDate.getTime()) return [];

    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: sDate,
      rangeEnd: addDays(eDate, 1),
    });

    return findAvailableTimeSlots(
      {
        durationMinutes,
        startDate: sDate,
        endDate: eDate,
        earliestTime,
        latestTime,
        preferredDays,
        includeBuffer,
        maxResults: 12,
        respectPastTime: true,
      },
      blocks,
      preferences,
    );
  }, [
    open,
    startDate,
    endDate,
    durationMinutes,
    earliestTime,
    latestTime,
    preferredDays,
    includeBuffer,
    activities,
    sessions,
    recurrenceRules,
    spaces,
    preferences,
  ]);

  const toggleDay = (day: number) => {
    setPreferredDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleBookSlot = async (start: Date, end: Date) => {
    if (activityId) {
      await createScheduledSession({
        activityId,
        startTime: start,
        endTime: end,
        isFixed: false,
        blocksAvailability: true,
      });
      const act = activities.find((a) => a.id === activityId);
      pushToast({
        message: `Scheduled "${act?.title ?? 'Activity'}"`,
        description: `${format(start, 'EEE, MMM d')} · ${formatClockTime(start, preferences.timeFormat)} – ${formatClockTime(end, preferences.timeFormat)}`,
        tone: 'success',
      });
      close();
    } else {
      close();
      openQuickCapture({
        date: toDateKey(start),
        startTime: format(start, 'HH:mm'),
        estimatedDuration: durationMinutes,
        schedulingType: 'flexible',
      });
    }
  };

  const schedulableActivities = activities.filter(
    (a) => a.status !== 'completed' && a.status !== 'archived' && !a.recurrenceRuleId,
  );

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[var(--z-modal)] flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="absolute inset-0 bg-black/25 backdrop-blur-[1px]"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 35 }}
            aria-label="Find Time"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[var(--accent-strong)]" />
                <div>
                  <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
                    Find Time
                  </h2>
                  <p className="text-[11px] text-[var(--muted)]">
                    Surface calm open windows without packing your day.
                  </p>
                </div>
              </div>
              <button
                onClick={close}
                aria-label="Close Find Time"
                className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto tempo-scroll p-5 space-y-4">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Link to activity (optional)
                </span>
                <SelectNative
                  value={activityId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setActivityId(id);
                    const found = activities.find((a) => a.id === id);
                    if (found?.estimatedDuration) setDurationMinutes(found.estimatedDuration);
                  }}
                >
                  <option value="">Create a new activity for this slot</option>
                  {schedulableActivities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                      {a.estimatedDuration ? ` (${formatDuration(a.estimatedDuration)})` : ''}
                    </option>
                  ))}
                </SelectNative>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 col-span-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Duration needed
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[30, 60, 90, 120, 180].map((m) => (
                      <button
                        key={m}
                        onClick={() => setDurationMinutes(m)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                          durationMinutes === m
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {formatDuration(m)}
                      </button>
                    ))}
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    From date
                  </span>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Until date
                  </span>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Earliest start
                  </span>
                  <Input
                    type="time"
                    value={earliestTime}
                    onChange={(e) => setEarliestTime(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Latest end
                  </span>
                  <Input
                    type="time"
                    value={latestTime}
                    onChange={(e) => setLatestTime(e.target.value)}
                    className="h-8 text-xs tabular-nums"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Preferred days
                </span>
                <div className="grid grid-cols-7 gap-1">
                  {DAY_LABELS.map((lbl, idx) => {
                    const active = preferredDays.includes(idx);
                    return (
                      <button
                        key={idx}
                        onClick={() => toggleDay(idx)}
                        className={`h-8 rounded-[var(--radius-xs)] text-xs font-semibold cursor-pointer transition-colors border ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                        }`}
                      >
                        {lbl}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2.5">
                <div>
                  <p className="text-xs font-semibold text-[var(--ink-strong)]">
                    Respect travel & prep buffers
                  </p>
                  <p className="text-[11px] text-[var(--muted)] tabular-nums">
                    Adds {preferences.travelBufferMinutes}m around existing commitments.
                  </p>
                </div>
                <Switch checked={includeBuffer} onCheckedChange={setIncludeBuffer} />
              </div>

              {/* Results */}
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                    Suggested windows ({results.length})
                  </span>
                </div>

                {results.length === 0 ? (
                  <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--border-strong)] p-5 text-center text-xs text-[var(--muted)]">
                    No open {formatDuration(durationMinutes)} window found in this range. Try widening the dates or disabling buffers.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {results.map((slot) => (
                      <button
                        key={slot.start.toISOString()}
                        onClick={() => void handleBookSlot(slot.start, slot.end)}
                        className="group flex w-full items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[var(--ink-strong)] tabular-nums">
                            {format(slot.start, 'EEE, MMM d')}
                          </p>
                          <p className="flex items-center gap-1.5 text-xs text-[var(--muted)] tabular-nums mt-0.5">
                            <Clock className="h-3 w-3" />
                            {formatClockTime(slot.start, preferences.timeFormat)} –{' '}
                            {formatClockTime(slot.end, preferences.timeFormat)}
                          </p>
                          {slot.reason && (
                            <p className="text-[11px] text-[var(--accent-strong)] mt-0.5">
                              {slot.reason}
                            </p>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--surface)] border border-[var(--border-strong)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-strong)] group-hover:bg-[var(--accent)] group-hover:border-[var(--accent)] group-hover:text-[var(--accent-ink)] transition-colors shrink-0">
                          <CalendarCheck className="h-3.5 w-3.5" />
                          Book
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
