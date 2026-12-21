import { useEffect, useState } from 'react';
import { addDays, format } from 'date-fns';
import { CalendarPlus, CheckCircle2, Moon, Sparkles } from 'lucide-react';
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
import { db } from '@/services/database/db';
import { useUndoStore } from '@/stores/undoStore';
import { useUiStore } from '@/stores/uiStore';
import { fromDateKey, toDateKey } from '@/lib/utils';

const MOODS = [
  { id: 'calm', label: 'Calm' },
  { id: 'focused', label: 'Focused' },
  { id: 'energized', label: 'Energized' },
  { id: 'tired', label: 'Tired' },
  { id: 'scattered', label: 'Scattered' },
] as const;

export function DailyReflectionPanel({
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
  const openFindTime = useUiStore((s) => s.openFindTime);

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

  const handleSave = async () => {
    const now = new Date().toISOString();
    const tomorrowKey = toDateKey(addDays(fromDateKey(dateKey), 1));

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

    pushToast({ message: 'Reflection saved gently', tone: 'success' });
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
            Evening Reflection
          </DialogTitle>
          <DialogDescription>
            Completely optional. Close out {format(fromDateKey(dateKey), 'EEEE, MMM d')} with clarity.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Completed recap */}
          <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
            <p className="text-xs font-semibold text-[var(--ink-strong)] flex items-center gap-1.5 mb-2">
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
              Completed today ({completedToday.length})
            </p>
            {completedToday.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                Rest and progress that isn’t checked off count too.
              </p>
            ) : (
              <ul className="space-y-1 text-xs text-[var(--ink)]">
                {completedToday.map((a) => (
                  <li key={a.id}>• {a.title}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Unfinished items */}
          {unfinishedToday.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--ink-strong)]">
                Unfinished — reschedule if helpful
              </p>
              {unfinishedToday.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] px-3 py-1.5 text-xs"
                >
                  <span className="truncate">{a.title}</span>
                  <Button
                    variant="soft"
                    size="sm"
                    className="h-6 text-[11px] px-2"
                    onClick={() => {
                      onOpenChange(false);
                      openFindTime(a.id);
                    }}
                  >
                    <CalendarPlus className="h-3 w-3" />
                    Find time
                  </Button>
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

          {/* Notes */}
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--ink-strong)]">
              Short reflection
            </span>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="What went well? What can wait until next week?"
              className="min-h-[84px]"
            />
          </label>

          {/* Tomorrow priorities */}
          {openCandidates.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[var(--ink-strong)] flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                Tomorrow’s priorities ({tomorrowIds.length}/3)
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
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
              Close
            </Button>
            <Button variant="primary" size="sm" onClick={() => void handleSave()}>
              Save reflection
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
