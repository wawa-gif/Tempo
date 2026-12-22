import { useMemo, useState } from 'react';
import { CalendarPlus, Clock, Coffee, Play, Sparkles, X, Zap } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { recommendNextActions } from '@/services/scheduling/recommendationService';
import { useFocusStore } from '@/stores/focusStore';
import { useUiStore } from '@/stores/uiStore';
import { formatDuration } from '@/lib/utils';
import type { EnergyLevel } from '@/types/domain';
import { SpacePill } from '@/components/shared/SharedComponents';

const TIME_FILTERS = [
  { label: '5m', value: 5 },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '1h', value: 60 },
  { label: '2h', value: 120 },
  { label: 'Any', value: 9999 },
];

export function WhatCanIDoModal({
  open,
  onOpenChange,
  initialMinutes = 60,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMinutes?: number;
}) {
  const { activities, projects, spaces } = useTempoSnapshot();
  const startFocus = useFocusStore((s) => s.start);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const openInspector = useUiStore((s) => s.openInspector);

  const [maxMinutes, setMaxMinutes] = useState(initialMinutes);
  const [energy, setEnergy] = useState<'all' | EnergyLevel>('all');
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);

  const recs = useMemo(
    () =>
      recommendNextActions({
        activities,
        projects,
        availableMinutes: maxMinutes < 9000 ? maxMinutes : undefined,
        maxDurationMinutes: maxMinutes < 9000 ? maxMinutes : undefined,
        energyFilter: energy,
        dismissedIds,
        limit: 6,
      }),
    [activities, projects, maxMinutes, energy, dismissedIds],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent-strong)]" />
            What Can I Do Right Now?
          </DialogTitle>
          <DialogDescription>
            Deterministic suggestions matching your open window, energy, deadlines, and prerequisites. Rest is always a valid choice.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Time filter */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1">
              <Clock className="h-3 w-3" /> Time available
            </span>
            <div className="flex flex-wrap gap-1.5">
              {TIME_FILTERS.map((f) => (
                <button
                  key={f.label}
                  onClick={() => setMaxMinutes(f.value)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium tabular-nums cursor-pointer transition-colors ${
                    maxMinutes === f.value
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink)] hover:border-[var(--accent)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Energy filter */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1">
              <Zap className="h-3 w-3" /> Current energy
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'low', 'medium', 'high'] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setEnergy(lvl)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium capitalize cursor-pointer transition-colors ${
                    energy === lvl
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                      : 'border-[var(--border-strong)] bg-[var(--surface-subtle)] text-[var(--ink)]'
                  }`}
                >
                  {lvl === 'all' ? 'Any energy' : lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Recommendations */}
          <div className="space-y-2 max-h-[44dvh] overflow-y-auto tempo-scroll">
            {recs.length === 0 ? (
              <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] p-5 text-center space-y-2">
                <Coffee className="h-5 w-5 text-[var(--accent-strong)] mx-auto" />
                <p className="text-sm font-semibold text-[var(--ink-strong)]">
                  Nothing needs to fit right now
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Take a genuine break, hydrate, or relax with the time you have.
                </p>
              </div>
            ) : (
              recs.map((r) => (
                <div
                  key={r.activity.id}
                  className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => {
                        onOpenChange(false);
                        openInspector({ kind: 'activity', id: r.activity.id });
                      }}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <p className="text-sm font-semibold text-[var(--ink-strong)] truncate hover:text-[var(--accent-strong)]">
                        {r.activity.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <SpacePill
                          space={r.activity.spaceId ? spaceMap.get(r.activity.spaceId) : undefined}
                          compact
                        />
                        <span className="text-[11px] font-medium text-[var(--muted)] tabular-nums">
                          ~{formatDuration(r.remainingMinutes)}
                        </span>
                        {r.activity.energyLevel && (
                          <Badge variant="neutral" className="capitalize">
                            {r.activity.energyLevel}
                          </Badge>
                        )}
                      </div>
                    </button>
                    <button
                      onClick={() => setDismissedIds((prev) => [...prev, r.activity.id])}
                      aria-label={`Dismiss ${r.activity.title}`}
                      className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Explainable reasons */}
                  <div className="flex flex-wrap gap-1">
                    {r.reasons.map((reason) => (
                      <span
                        key={reason}
                        className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--accent-strong)]"
                      >
                        {reason}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => {
                        onOpenChange(false);
                        openFindTime(r.activity.id);
                      }}
                    >
                      <CalendarPlus className="h-3 w-3" />
                      Schedule
                    </Button>
                    <Button
                      size="sm"
                      variant="primary"
                      className="h-7 text-xs"
                      onClick={() => {
                        startFocus(r.activity.id, r.activity.title);
                        onOpenChange(false);
                      }}
                    >
                      <Play className="h-3 w-3" />
                      Start focus
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-[var(--border)]">
            {dismissedIds.length > 0 ? (
              <button
                onClick={() => setDismissedIds([])}
                className="text-xs font-medium text-[var(--accent-strong)] hover:underline cursor-pointer"
              >
                Reset dismissed ({dismissedIds.length})
              </button>
            ) : (
              <span className="text-[11px] text-[var(--muted)]">
                Or simply keep this time free.
              </span>
            )}
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Keep time free
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
