import { useMemo } from 'react';
import { addDays, format } from 'date-fns';
import { CalendarClock, Inbox, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { buildRescheduleOptions } from '@/services/scheduling/rescheduleService';
import {
  createScheduledSession,
  deleteScheduledSession,
  restoreScheduledSession,
  updateActivity,
} from '@/services/activities/activityService';
import { db } from '@/services/database/db';
import { useUndoStore } from '@/stores/undoStore';
import { formatClockTime, formatDuration } from '@/lib/utils';
import type { Activity } from '@/types/domain';
import { Button } from '@/components/ui/button';

export function SmartRescheduleModal({
  activity,
  open,
  onOpenChange,
}: {
  activity: Activity | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { activities, sessions, recurrenceRules, spaces, preferences } = useTempoSnapshot();
  const pushToast = useUndoStore((s) => s.pushToast);

  const options = useMemo(() => {
    if (!open || !activity) return [];
    const now = new Date();
    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: now,
      rangeEnd: addDays(now, 14),
    });
    return buildRescheduleOptions({ activity, blocks, preferences, now });
  }, [open, activity, activities, sessions, recurrenceRules, spaces, preferences]);

  if (!activity) return null;

  const applySlots = async (slots: { start: Date; end: Date }[], label: string) => {
    const existingSessions = await db.scheduledSessions
      .where('activityId')
      .equals(activity.id)
      .toArray();
    const createdIds: string[] = [];

    for (const s of existingSessions) {
      if (!s.isFixed && s.status !== 'completed') {
        await deleteScheduledSession(s.id);
      }
    }
    for (const slot of slots) {
      const created = await createScheduledSession({
        activityId: activity.id,
        startTime: slot.start,
        endTime: slot.end,
        isFixed: false,
      });
      createdIds.push(created.id);
    }

    pushToast({
      message: `Rescheduled "${activity.title}"`,
      description: label,
      tone: 'success',
      undo: async () => {
        for (const cid of createdIds) await deleteScheduledSession(cid);
        for (const old of existingSessions) await restoreScheduledSession(old);
      },
    });
    onOpenChange(false);
  };

  const moveToInbox = async () => {
    const existingSessions = await db.scheduledSessions
      .where('activityId')
      .equals(activity.id)
      .toArray();
    for (const s of existingSessions) {
      if (!s.isFixed) await deleteScheduledSession(s.id);
    }
    await updateActivity(activity.id, { schedulingType: 'unscheduled', preferredDate: undefined });
    pushToast({
      message: `Moved "${activity.title}" to Inbox`,
      undo: async () => {
        for (const old of existingSessions) await restoreScheduledSession(old);
        await updateActivity(activity.id, { schedulingType: activity.schedulingType });
      },
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-[var(--accent-strong)]" />
            Reschedule “{activity.title}”
          </DialogTitle>
          <DialogDescription>
            Previewed options respect fixed commitments, protected time, and deadlines. You can undo anytime.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          {options.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                if (opt.id === 'inbox') {
                  void moveToInbox();
                } else if (opt.slots && opt.slots.length > 0) {
                  void applySlots(opt.slots, opt.label);
                }
              }}
              className="flex w-full flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ink-strong)] flex items-center gap-1.5">
                  {opt.id === 'inbox' ? (
                    <Inbox className="h-3.5 w-3.5 text-[var(--muted)]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                  )}
                  {opt.label}
                </span>
                {opt.slots && opt.slots.length === 1 && (
                  <span className="text-[11px] font-medium text-[var(--accent-strong)] tabular-nums">
                    {format(opt.slots[0]!.start, 'EEE, MMM d')} ·{' '}
                    {formatClockTime(opt.slots[0]!.start, preferences.timeFormat)}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--muted)]">{opt.description}</p>
              {opt.slots && opt.slots.length > 1 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {opt.slots.map((s) => (
                    <span
                      key={s.start.toISOString()}
                      className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--ink)] tabular-nums"
                    >
                      {format(s.start, 'EEE d')} · {formatClockTime(s.start, preferences.timeFormat)} (
                      {formatDuration(s.durationMinutes)})
                    </span>
                  ))}
                </div>
              )}
            </button>
          ))}
        </div>

        <div className="flex justify-end pt-1">
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
