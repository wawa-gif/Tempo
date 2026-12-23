import { useEffect, useMemo, useState } from 'react';
import { startOfDay } from 'date-fns';
import { CheckCheck, CheckCircle2, Flag, Search } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, SelectNative } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { SpacePill } from '@/components/shared/SharedComponents';
import { SourceBadge } from '@/components/shared/SourceBadge';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import {
  completeActivitiesBatch,
  restoreActivitiesCompletion,
} from '@/services/activities/activityService';
import { cn, formatDeadlineDisplay, getDeadlineDate } from '@/lib/utils';

type FilterTab = 'past_due' | 'deadlines' | 'all';

export function QuickCompleteModal() {
  const open = useUiStore((s) => s.quickCompleteOpen);
  const requestedFilter = useUiStore((s) => s.quickCompleteFilter);
  const close = useUiStore((s) => s.closeQuickComplete);
  const { activities, spaces, preferences } = useTempoSnapshot();
  const pushToast = useUndoStore((s) => s.pushToast);

  const [tab, setTab] = useState<FilterTab>('deadlines');
  const [search, setSearch] = useState('');
  const [spaceFilter, setSpaceFilter] = useState('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const todayStartMs = startOfDay(new Date()).getTime();
  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);

  const openActivities = useMemo(
    () =>
      activities.filter(
        (a) =>
          a.status !== 'completed' &&
          a.status !== 'archived' &&
          !a.archivedAt &&
          !a.recurrenceRuleId,
      ),
    [activities],
  );

  const pastDueItems = useMemo(
    () =>
      openActivities
        .filter((a) => {
          if (!a.deadline) return false;
          const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
          return dl ? dl.getTime() < todayStartMs : false;
        })
        .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')),
    [openActivities, todayStartMs],
  );

  const deadlineItems = useMemo(
    () =>
      openActivities
        .filter((a) => Boolean(a.deadline))
        .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? '')),
    [openActivities],
  );

  // Pick a helpful initial tab when opening
  useEffect(() => {
    if (!open) return;
    setSearch('');
    setSpaceFilter('all');
    setSelectedIds([]);
    if (requestedFilter === 'past_due' || requestedFilter === 'deadlines' || requestedFilter === 'all') {
      setTab(requestedFilter);
    } else if (pastDueItems.length > 0) {
      setTab('past_due');
    } else if (deadlineItems.length > 0) {
      setTab('deadlines');
    } else {
      setTab('all');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, requestedFilter]);

  const baseList = useMemo(() => {
    if (tab === 'past_due') return pastDueItems;
    if (tab === 'deadlines') return deadlineItems;
    return [...openActivities].sort((a, b) => {
      const aDl = a.deadline ?? '9999-12-31';
      const bDl = b.deadline ?? '9999-12-31';
      return aDl.localeCompare(bDl) || a.title.localeCompare(b.title);
    });
  }, [tab, pastDueItems, deadlineItems, openActivities]);

  const shownItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return baseList.filter((a) => {
      if (spaceFilter !== 'all' && a.spaceId !== spaceFilter) return false;
      if (q) {
        const course = a.externalSource?.courseName?.toLowerCase() ?? '';
        return a.title.toLowerCase().includes(q) || course.includes(q);
      }
      return true;
    });
  }, [baseList, search, spaceFilter]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const selectAllShown = () => {
    const shownIds = shownItems.map((a) => a.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...shownIds])));
  };

  const selectPastDue = () => {
    const overdueIds = pastDueItems.map((a) => a.id);
    setSelectedIds((prev) => Array.from(new Set([...prev, ...overdueIds])));
  };

  const handleCompleteSelected = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    try {
      const snap = await completeActivitiesBatch(selectedIds);
      const count = snap.activities.length;
      const sessCount = snap.sessions.length;
      close();
      pushToast({
        message: `Completed ${count} item${count === 1 ? '' : 's'}`,
        description:
          sessCount > 0
            ? `Also checked off ${sessCount} linked calendar session${sessCount === 1 ? '' : 's'}.`
            : 'Progress updated across Tempo.',
        tone: 'success',
        undo: async () => {
          await restoreActivitiesCompletion(snap);
        },
      });
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: { id: FilterTab; label: string; count: number }[] = [
    { id: 'past_due', label: 'Past due', count: pastDueItems.length },
    { id: 'deadlines', label: 'Deadlines & dues', count: deadlineItems.length },
    { id: 'all', label: 'All open', count: openActivities.length },
  ];

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && close()}>
      <DialogContent className="max-w-2xl max-h-[88dvh] flex flex-col p-0 overflow-hidden gap-0">
        <DialogHeader className="px-5 pt-5 pb-3 mb-0 border-b border-[var(--border)] shrink-0">
          <div className="flex items-center gap-2">
            <CheckCheck className="h-4.5 w-4.5 text-[var(--accent-strong)]" />
            <DialogTitle className="text-base">Quick Complete</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            Catch up in one step — select everything you already finished and check it off together (with Undo).
          </DialogDescription>
        </DialogHeader>

        {/* Tabs & Filters */}
        <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-subtle)]/55 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-0.5 text-xs">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] px-2.5 py-1 font-semibold cursor-pointer transition-all whitespace-nowrap',
                    tab === t.id
                      ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                      : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
                  )}
                >
                  <span>{t.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0 text-[10px] tabular-nums',
                      t.id === 'past_due' && t.count > 0
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)]',
                    )}
                  >
                    {t.count}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by title or course..."
                aria-label="Filter activities to complete"
                className="h-8 pl-8 text-xs"
              />
            </div>
            <SelectNative
              value={spaceFilter}
              onChange={(e) => setSpaceFilter(e.target.value)}
              aria-label="Filter by Life Space"
              className="h-8 w-36 text-xs"
            >
              <option value="all">All spaces</option>
              {spaces.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </SelectNative>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <button
              type="button"
              disabled={shownItems.length === 0}
              onClick={selectAllShown}
              className="font-semibold text-[var(--accent-strong)] hover:underline disabled:opacity-40 cursor-pointer"
            >
              Select all shown ({shownItems.length})
            </button>
            {pastDueItems.length > 0 && (
              <>
                <span className="text-[var(--border-strong)]">·</span>
                <button
                  type="button"
                  onClick={selectPastDue}
                  className="font-semibold text-[var(--danger)] hover:underline cursor-pointer"
                >
                  Select past due ({pastDueItems.length})
                </button>
              </>
            )}
            {selectedIds.length > 0 && (
              <>
                <span className="text-[var(--border-strong)]">·</span>
                <button
                  type="button"
                  onClick={() => setSelectedIds([])}
                  className="font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  Clear selection
                </button>
              </>
            )}
          </div>
        </div>

        {/* Checklist */}
        <div className="flex-1 min-h-[180px] overflow-y-auto tempo-scroll px-5 py-3 space-y-1.5">
          {shownItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-[var(--muted)] space-y-1.5">
              <CheckCircle2 className="h-7 w-7 text-[var(--accent-strong)]" />
              <p className="font-semibold text-[var(--ink-strong)]">All caught up here!</p>
              <p>No incomplete items match this filter.</p>
            </div>
          ) : (
            shownItems.map((act) => {
              const checked = selectedIds.includes(act.id);
              const space = act.spaceId ? spaceMap.get(act.spaceId) : undefined;
              const dlDate = act.deadline
                ? getDeadlineDate(act.deadline, act.deadlineHasTime)
                : null;
              const isPastDue = Boolean(dlDate && dlDate.getTime() < todayStartMs);

              return (
                <label
                  key={act.id}
                  className={cn(
                    'flex items-center gap-3 rounded-[var(--radius-md)] border px-3 py-2.5 cursor-pointer transition-all',
                    checked
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/70'
                      : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleId(act.id)}
                    aria-label={`Select ${act.title}`}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-[var(--ink-strong)] truncate">
                      {act.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[var(--muted)]">
                      <SpacePill space={space} compact />
                      {act.externalSource && (
                        <SourceBadge
                          provider={act.externalSource.provider}
                          courseName={act.externalSource.courseName}
                        />
                      )}
                      {act.deadline && (
                        <span className="inline-flex items-center gap-0.5 tabular-nums">
                          <Flag className="h-2.5 w-2.5 text-[var(--warning)]" />
                          {formatDeadlineDisplay(
                            act.deadline,
                            act.deadlineHasTime,
                            preferences.timeFormat,
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  {isPastDue && (
                    <Badge variant="danger" className="shrink-0 text-[10px]">
                      Past due
                    </Badge>
                  )}
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-5 py-3 shrink-0">
          <span className="text-xs font-semibold text-[var(--muted)] tabular-nums">
            {selectedIds.length} selected
          </span>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={close}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="primary"
              disabled={selectedIds.length === 0 || submitting}
              onClick={() => void handleCompleteSelected()}
            >
              <CheckCheck className="h-4 w-4" />
              Complete {selectedIds.length > 0 ? selectedIds.length : ''} item
              {selectedIds.length === 1 ? '' : 's'}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
