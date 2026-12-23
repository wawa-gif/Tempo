import { useMemo, useState } from 'react';
import {
  Archive,
  CalendarPlus,
  Check,
  CheckCheck,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Inbox,
  MoreHorizontal,
  Play,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import {
  archiveActivity,
  completeActivitiesBatch,
  createActivity,
  deleteActivityPermanently,
  duplicateActivity,
  restoreActivitiesCompletion,
  restoreActivitySnapshot,
  toggleActivityComplete,
  updateActivity,
} from '@/services/activities/activityService';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { useFocusStore } from '@/stores/focusStore';
import { cn, formatDuration } from '@/lib/utils';
import type { EnergyLevel } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input, SelectNative } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { EmptyState, SchedulingBadge, SpacePill } from '@/components/shared/SharedComponents';

export function InboxPage() {
  const { activities, spaces, projects } = useTempoSnapshot();
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const openInspector = useUiStore((s) => s.openInspector);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const startFocus = useFocusStore((s) => s.start);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [quickTitle, setQuickTitle] = useState('');
  const [energyFilter, setEnergyFilter] = useState<'all' | EnergyLevel>('all');
  const [tab, setTab] = useState<'unscheduled' | 'all_open' | 'completed'>('unscheduled');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkSpaceId, setBulkSpaceId] = useState('');

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const filtered = useMemo(() => {
    return activities
      .filter((a) => {
        if (a.recurrenceRuleId) return false;
        if (activeSpaceIds.length > 0 && (!a.spaceId || !activeSpaceIds.includes(a.spaceId))) {
          return false;
        }
        if (energyFilter !== 'all' && a.energyLevel !== energyFilter) return false;
        if (tab === 'unscheduled') {
          return a.schedulingType === 'unscheduled' && a.status !== 'completed';
        }
        if (tab === 'completed') {
          return a.status === 'completed';
        }
        return a.status !== 'completed';
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [activities, activeSpaceIds, energyFilter, tab]);

  const handleQuickAdd = async () => {
    const t = quickTitle.trim();
    if (!t) return;
    const act = await createActivity({
      title: t,
      type: 'task',
      schedulingType: 'unscheduled',
      spaceId: activeSpaceIds.length === 1 ? activeSpaceIds[0] : undefined,
    });
    setQuickTitle('');
    pushToast({
      message: `Captured "${act.title}"`,
      tone: 'success',
      undo: async () => {
        await deleteActivityPermanently(act.id);
      },
    });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleBulkAssignSpace = async () => {
    if (!bulkSpaceId || selectedIds.length === 0) return;
    for (const id of selectedIds) {
      await updateActivity(id, { spaceId: bulkSpaceId });
    }
    pushToast({ message: `Updated ${selectedIds.length} activities`, tone: 'success' });
    setSelectedIds([]);
  };

  const handleBulkComplete = async () => {
    if (selectedIds.length === 0) return;
    const snap = await completeActivitiesBatch(selectedIds);
    const count = snap.activities.length;
    setSelectedIds([]);
    pushToast({
      message: `Completed ${count} item${count === 1 ? '' : 's'}`,
      tone: 'success',
      undo: async () => {
        await restoreActivitiesCompletion(snap);
      },
    });
  };

  const handleBulkArchive = async () => {
    for (const id of selectedIds) await archiveActivity(id);
    pushToast({ message: `Archived ${selectedIds.length} activities` });
    setSelectedIds([]);
  };

  const handleBulkDelete = async () => {
    for (const id of selectedIds) await deleteActivityPermanently(id);
    pushToast({ message: `Deleted ${selectedIds.length} activities` });
    setSelectedIds([]);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
      <header className="space-y-1">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
          Inbox
        </h1>
        <p className="text-sm text-[var(--muted)]">
          A frictionless home for intentions with no date yet. Leave things here indefinitely or schedule when the time feels right.
        </p>
      </header>

      {/* Frictionless title-only capture bar */}
      <div data-tour="inbox-capture" className="flex gap-2 tempo-card p-2">
        <Input
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void handleQuickAdd()}
          placeholder="Capture something unscheduled — just a title..."
          className="border-transparent bg-transparent focus-visible:ring-0 focus-visible:border-transparent text-base"
        />
        <Button variant="primary" onClick={() => void handleQuickAdd()} disabled={!quickTitle.trim()}>
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1">
          {(
            [
              { id: 'unscheduled', label: 'Unscheduled' },
              { id: 'all_open', label: 'All open' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'rounded-[var(--radius-xs)] px-3 py-1 text-xs font-medium cursor-pointer transition-all',
                tab === t.id
                  ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
                  : 'border border-transparent text-[var(--muted)] hover:text-[var(--ink-strong)]',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Zap className="h-3.5 w-3.5 text-[var(--muted)]" />
          <SelectNative
            value={energyFilter}
            onChange={(e) => setEnergyFilter(e.target.value as 'all' | EnergyLevel)}
            className="h-8 w-36 text-xs"
            aria-label="Filter by energy level"
          >
            <option value="all">Any energy</option>
            <option value="low">Low energy</option>
            <option value="medium">Medium energy</option>
            <option value="high">High energy</option>
          </SelectNative>
        </div>
      </div>

      {/* Bulk actions toolbar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--accent)] bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs">
          <span className="font-semibold text-[var(--accent-strong)]">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <SelectNative
              value={bulkSpaceId}
              onChange={(e) => setBulkSpaceId(e.target.value)}
              className="h-7 w-36 text-xs"
            >
              <option value="">Assign space...</option>
              {spaces.map((sp) => (
                <option key={sp.id} value={sp.id}>
                  {sp.name}
                </option>
              ))}
            </SelectNative>
            <Button size="sm" variant="primary" className="h-7 text-xs" onClick={() => void handleBulkComplete()}>
              <CheckCheck className="h-3 w-3" />
              Mark done
            </Button>
            <Button size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void handleBulkAssignSpace()}>
              <Check className="h-3 w-3" />
              Apply
            </Button>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => void handleBulkArchive()}>
              <Archive className="h-3 w-3" />
              Archive
            </Button>
            <Button size="sm" variant="danger" className="h-7 text-xs" onClick={() => void handleBulkDelete()}>
              <Trash2 className="h-3 w-3" />
              Delete
            </Button>
            <button
              onClick={() => setSelectedIds([])}
              className="text-[var(--muted)] hover:text-[var(--ink-strong)] ml-1 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={tab === 'unscheduled' ? 'Your Inbox is calm and clear' : 'No matching activities'}
          description={
            tab === 'unscheduled'
              ? 'Type a thought above or press Ctrl+K anytime to capture ideas without choosing a date.'
              : 'Try adjusting your energy level or Life Space filters.'
          }
        />
      ) : (
        <div className="space-y-2">
          {filtered.map((act) => {
            const done = act.status === 'completed';
            const checked = selectedIds.includes(act.id);
            const space = act.spaceId ? spaceMap.get(act.spaceId) : undefined;
            const project = act.projectId ? projectMap.get(act.projectId) : undefined;
            return (
              <div
                key={act.id}
                className={cn(
                  'group flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-[var(--radius-md)] border bg-[var(--surface)] px-3.5 py-3 transition-all hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-xs)]',
                  checked ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)]',
                  done && 'opacity-60',
                )}
              >
                <Checkbox
                  checked={checked}
                  onCheckedChange={() => toggleSelect(act.id)}
                  aria-label={`Select ${act.title}`}
                />
                <button
                  onClick={() => void toggleActivityComplete(act.id)}
                  aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                  className="text-[var(--accent-strong)] cursor-pointer shrink-0"
                >
                  {done ? (
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  ) : (
                    <Circle className="h-4.5 w-4.5 text-[var(--muted)] hover:text-[var(--accent-strong)]" />
                  )}
                </button>

                <button
                  onClick={() => openInspector({ kind: 'activity', id: act.id })}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <p
                    className={cn(
                      'text-sm font-semibold text-[var(--ink-strong)] truncate',
                      done && 'line-through',
                    )}
                  >
                    {act.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted)]">
                    <SpacePill space={space} compact />
                    {project && (
                      <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 font-medium">
                        {project.title}
                      </span>
                    )}
                    {act.estimatedDuration && (
                      <span className="flex items-center gap-0.5 tabular-nums">
                        <Clock className="h-3 w-3" />
                        {formatDuration(act.estimatedDuration)}
                      </span>
                    )}
                    {act.energyLevel && (
                      <span className="capitalize">{act.energyLevel} energy</span>
                    )}
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <SchedulingBadge type={act.schedulingType} />
                  {!done && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => openFindTime(act.id)}
                    >
                      <CalendarPlus className="h-3 w-3" />
                      Schedule
                    </Button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={`More actions for ${act.title}`}
                        className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-strong)] cursor-pointer"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => openFindTime(act.id)}>
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Find time & schedule
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => startFocus(act.id, act.title)}>
                        <Play className="h-3.5 w-3.5" />
                        Start focus
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => void toggleActivityComplete(act.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {done ? 'Reopen activity' : 'Mark complete'}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={async () => {
                          const copy = await duplicateActivity(act.id);
                          if (copy) {
                            pushToast({
                              message: `Duplicated "${copy.title}"`,
                              tone: 'success',
                              undo: async () => {
                                await deleteActivityPermanently(copy.id);
                              },
                            });
                          }
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onSelect={async () => {
                          const prev = await archiveActivity(act.id);
                          if (prev) {
                            pushToast({
                              message: `Archived "${prev.title}"`,
                              undo: async () => {
                                await restoreActivitySnapshot(prev);
                              },
                            });
                          }
                        }}
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className="text-[var(--danger)] focus:text-[var(--danger)]"
                        onSelect={async () => {
                          const snap = await deleteActivityPermanently(act.id);
                          if (snap.activity) {
                            pushToast({
                              message: `Deleted "${snap.activity.title}"`,
                              undo: async () => {
                                await restoreActivitySnapshot(
                                  snap.activity!,
                                  snap.sessions,
                                  snap.rule,
                                );
                              },
                            });
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete permanently
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
