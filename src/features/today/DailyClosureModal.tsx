import { useEffect, useState } from 'react';
import { addDays, format } from 'date-fns';
import { CalendarPlus, CheckCircle2, Inbox, Moon, Sparkles } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { useActivities, useReflection } from '@/hooks/useLiveData';
import { updateActivity } from '@/services/activities/activityService';
import { db } from '@/services/database/db';
import { useUndoStore } from '@/stores/undoStore';
import { fromDateKey, toDateKey } from '@/lib/utils';

const MOODS = [
  { id: 'calm', label: 'Calm' },
  { id: 'focused', label: 'Focused' },
  { id: 'energized', label: 'Energized' },
  { id: 'tired', label: 'Tired' },
  { id: 'scattered', label: 'Scattered' },
] as const;

export function DailyClosureModal({
  open,
  onOpenChange,
  dateKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateKey: string;
}) {
  const existing = useReflection(dateKey);
  const activities = useActivities();
  const pushToast = useUndoStore((s) => s.pushToast);

  const [notes, setNotes] = useState('');
  const [mood, setMood] = useState<(typeof MOODS)[number]['id'] | undefined>();
  const [tomorrowIds, setTomorrowIds] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setNotes(existing?.notes ?? '');
      setMood(existing?.mood);
      setTomorrowIds(existing?.tomorrowPriorityIds ?? []);
    }
  }, [open, existing]);

  const completedToday = activities.filter(
    (a) => a.completedAt && a.completedAt.startsWith(dateKey),
  );
  const unfinishedToday = activities.filter(
    (a) =>
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.recurrenceRuleId &&
      (existing?.priorityActivityIds.includes(a.id) || a.preferredDate === dateKey),
  );
  const openCandidates = activities.filter(
    (a) => a.status !== 'completed' && a.status !== 'archived' && !a.recurrenceRuleId,
  );

  const tomorrowKey = toDateKey(addDays(fromDateKey(dateKey), 1));

  const handleCarryForward = async (id: string) => {
    await updateActivity(id, { preferredDate: tomorrowKey });
    pushToast({ message: 'Carried forward to tomorrow', tone: 'success' });
  };

  const handleKeepUnscheduled = async (id: string) => {
    await updateActivity(id, { preferredDate: undefined, schedulingType: 'unscheduled' });
    pushToast({ message: 'Returned gently to Inbox' });
  };

  const handleSave = async () => {
    const now = new Date().toISOString();

    await db.transaction('rw', db.dailyReflections, async () => {
      await db.dailyReflections.put({
        id: dateKey,
        date: dateKey,
        notes,
        mood,
        priorityActivityIds: existing?.priorityActivityIds ?? [],
        tomorrowPriorityIds: tomorrowIds,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      });

      if (tomorrowIds.length > 0) {
        const tom = await db.dailyReflections.get(tomorrowKey);
        await db.dailyReflections.put({
          id: tomorrowKey,
          date: tomorrowKey,
          notes: tom?.notes ?? '',
          priorityActivityIds: tomorrowIds.slice(0, 3),
          tomorrowPriorityIds: tom?.tomorrowPriorityIds ?? [],
          mood: tom?.mood,
          createdAt: tom?.createdAt ?? now,
          updatedAt: now,
        });
      }
    });

    pushToast({ message: 'Day closed gently — rest well', tone: 'success' });
    onOpenChange(false);
  };

  const toggleTomorrow = (id: string) => {
    setTomorrowIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev,
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Moon className="h-4 w-4 text-[var(--accent-strong)]" />
            I’m done for today
          </DialogTitle>
          <DialogDescription>
            Optional evening closure for {format(fromDateKey(dateKey), 'EEEE, MMM d')}. Everything unfinished can wait without guilt.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Completed recap */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <p className="text-xs font-semibold text-[var(--ink-strong)] flex items-center gap-1.5 mb-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
              Completed today ({completedToday.length})
            </p>
            {completedToday.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                Showing up, resting, and quiet progress all count.
              </p>
            ) : (
              <ul className="space-y-1 text-xs text-[var(--ink)]">
                {completedToday.map((a) => (
                  <li key={a.id}>• {a.title}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Unfinished — carry forward or keep unscheduled */}
          {unfinishedToday.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--ink-strong)]">
                Unfinished from today
              </p>
              {unfinishedToday.map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium text-[var(--ink-strong)]">{a.title}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="soft"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => void handleCarryForward(a.id)}
                    >
                      <CalendarPlus className="h-3 w-3" />
                      Tomorrow
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => void handleKeepUnscheduled(a.id)}
                    >
                      <Inbox className="h-3 w-3" />
                      Unschedule
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Mood */}
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[var(--ink-strong)]">How did today feel?</p>
            <div className="flex flex-wrap gap-1.5">
              {MOODS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMood(mood === m.id ? undefined : m.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                    mood === m.id
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink)]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reflection note */}
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--ink-strong)]">
              Short note (optional)
            </span>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="One win, one lesson, or something to let go of..."
              className="min-h-[76px]"
            />
          </label>

          {/* Tomorrow priorities */}
          {openCandidates.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--ink-strong)] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                Tomorrow’s priorities ({tomorrowIds.length}/3)
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {openCandidates.slice(0, 12).map((a) => {
                  const selected = tomorrowIds.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      onClick={() => toggleTomorrow(a.id)}
                      className={`rounded-full border px-2.5 py-1 text-xs cursor-pointer transition-colors truncate max-w-[200px] ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)] font-semibold'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--ink-strong)]'
                      }`}
                    >
                      {a.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
              Not yet
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSave()}>
              Close out today
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
