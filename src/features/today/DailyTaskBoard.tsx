import { useMemo, useState, type FormEvent } from 'react';
import { addDays, format, isSameDay, parseISO, startOfDay } from 'date-fns';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Flag,
  GripVertical,
  KanbanSquare,
  ListPlus,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react';
import { useReflection } from '@/hooks/useLiveData';
import {
  createActivity,
  restoreDailyBoardTaskStatus,
  setDailyBoardTaskStatus,
  updateActivity,
  type DailyBoardColumn,
} from '@/services/activities/activityService';
import { useUndoStore } from '@/stores/undoStore';
import {
  cn,
  formatClockTime,
  formatDuration,
  getDeadlineDate,
  toDateKey,
} from '@/lib/utils';
import type {
  Activity,
  LifeSpace,
  Project,
  RecurrenceRule,
  ScheduledSession,
  UserPreferences,
} from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface DailyBoardItem {
  activity: Activity;
  column: DailyBoardColumn;
  daySessions: ScheduledSession[];
  primarySession?: ScheduledSession;
  space?: LifeSpace;
  project?: Project;
  isDueOnBoardDay: boolean;
  isPriority: boolean;
  sortTimeMs: number | null;
}

interface ColumnConfig {
  id: DailyBoardColumn;
  label: string;
  ariaLabel: string;
  emptyText: string;
  dotClass: string;
}

const BOARD_COLUMNS: ColumnConfig[] = [
  {
    id: 'todo',
    label: 'To Do',
    ariaLabel: 'To Do column',
    emptyText: 'Nothing queued here yet.',
    dotClass: 'bg-[var(--muted)]',
  },
  {
    id: 'in_progress',
    label: 'In Progress',
    ariaLabel: 'In Progress column',
    emptyText: 'Drag a task here when you start.',
    dotClass: 'bg-[var(--warning)]',
  },
  {
    id: 'completed',
    label: 'Completed',
    ariaLabel: 'Completed column',
    emptyText: 'Completed items land here.',
    dotClass: 'bg-[var(--accent)]',
  },
];

function statusToColumn(status: Activity['status']): DailyBoardColumn {
  if (status === 'completed') return 'completed';
  if (status === 'in_progress') return 'in_progress';
  return 'todo';
}

function isBoardColumn(id: string): id is DailyBoardColumn {
  return id === 'todo' || id === 'in_progress' || id === 'completed';
}

function BoardCardContent({
  item,
  timeFormat,
  isOverlay,
  onMove,
  onOpenInspector,
  onStartFocus,
}: {
  item: DailyBoardItem;
  timeFormat: UserPreferences['timeFormat'];
  isOverlay?: boolean;
  onMove?: (activityId: string, target: DailyBoardColumn) => void;
  onOpenInspector?: (activityId: string, sessionId?: string) => void;
  onStartFocus?: (activityId: string, title: string, sessionId?: string) => void;
}) {
  const { activity, column, primarySession, space, project, isDueOnBoardDay, isPriority } = item;
  const doneSubs = activity.subtasks.filter((s) => s.completed).length;
  const totalSubs = activity.subtasks.length;
  const stripeColor = space?.color ?? 'var(--accent)';

  const stopProp = (e: React.PointerEvent | React.MouseEvent) => {
    e.stopPropagation();
  };

  return (
    <div
      className={cn(
        'relative rounded-[var(--radius-sm)] border bg-[var(--surface)] pl-3.5 pr-2.5 py-2.5 space-y-2 overflow-hidden transition-colors',
        isOverlay
          ? 'border-[var(--accent)] shadow-[var(--shadow-lg)] rotate-[0.5deg]'
          : 'border-[var(--border)] shadow-[var(--shadow-xs)] hover:border-[var(--border-strong)]',
        column === 'completed' && !isOverlay && 'opacity-75 bg-[var(--surface-subtle)]',
      )}
    >
      {/* Life Space Accent Stripe */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-0 bottom-0 w-1"
        style={{ backgroundColor: stripeColor }}
      />

      {/* Title row */}
      <div className="flex items-start gap-1.5 min-w-0">
        <span
          aria-hidden="true"
          className="mt-0.5 text-[var(--muted)] shrink-0 cursor-grab active:cursor-grabbing"
          title="Drag to move column"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </span>

        <button
          type="button"
          onPointerDown={stopProp}
          onClick={(e) => {
            stopProp(e);
            onOpenInspector?.(activity.id, primarySession?.id);
          }}
          className={cn(
            'min-w-0 flex-1 text-left text-xs font-semibold text-[var(--ink-strong)] leading-snug hover:text-[var(--accent-strong)] cursor-pointer break-words',
            column === 'completed' && 'line-through text-[var(--muted)]',
          )}
        >
          {activity.title}
        </button>
      </div>

      {/* Compact Metadata */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-5 text-[10.5px] text-[var(--muted)] tabular-nums">
        {primarySession && (
          <span className="inline-flex items-center gap-0.5 font-medium text-[var(--ink)]">
            <Clock className="h-2.5 w-2.5 shrink-0" />
            {formatClockTime(parseISO(primarySession.startTime), timeFormat)}–
            {formatClockTime(parseISO(primarySession.endTime), timeFormat)}
          </span>
        )}
        {!primarySession && activity.estimatedDuration ? (
          <span className="inline-flex items-center gap-0.5">
            <Clock className="h-2.5 w-2.5 shrink-0" />
            {formatDuration(activity.estimatedDuration)}
          </span>
        ) : null}
        {isDueOnBoardDay && (
          <Badge variant="warning" className="px-1.5 py-0 text-[10px]">
            <Flag className="h-2.5 w-2.5 mr-0.5" />
            Due
          </Badge>
        )}
        {isPriority && column !== 'completed' && (
          <Badge variant="accent" className="px-1.5 py-0 text-[10px]">
            Priority
          </Badge>
        )}
        {activity.priority === 'high' && !isPriority && column !== 'completed' && (
          <Badge variant="danger" className="px-1.5 py-0 text-[10px]">
            High
          </Badge>
        )}
        {totalSubs > 0 && (
          <span>
            {doneSubs}/{totalSubs} subtasks
          </span>
        )}
        {space && <span className="truncate max-w-[120px]">{space.name}</span>}
        {!space && project && <span className="truncate max-w-[120px]">{project.title}</span>}
      </div>

      {/* Accessible 1-Click Controls */}
      {!isOverlay && onMove && (
        <div
          className="flex flex-wrap items-center justify-end gap-1 pt-1 pl-5 border-t border-[var(--border)]/60"
          onPointerDown={stopProp}
        >
          {column === 'todo' && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  stopProp(e);
                  onMove(activity.id, 'in_progress');
                }}
                aria-label={`Start ${activity.title}`}
                className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-strong)] hover:border-[var(--accent)] hover:text-[var(--accent-strong)] cursor-pointer transition-colors"
              >
                <Play className="h-2.5 w-2.5" />
                Start
              </button>
              <button
                type="button"
                onClick={(e) => {
                  stopProp(e);
                  onMove(activity.id, 'completed');
                }}
                aria-label={`Mark ${activity.title} done`}
                title="Mark completed"
                className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-transparent px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--muted)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-strong)] cursor-pointer transition-colors"
              >
                <Check className="h-3 w-3" />
                Done
              </button>
            </>
          )}

          {column === 'in_progress' && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  stopProp(e);
                  onMove(activity.id, 'todo');
                }}
                aria-label={`Move ${activity.title} back to To Do`}
                title="Move back to To Do"
                className="inline-flex items-center gap-0.5 rounded-[var(--radius-xs)] border border-transparent px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-strong)] cursor-pointer transition-colors mr-auto"
              >
                <ArrowLeft className="h-2.5 w-2.5" />
                To Do
              </button>
              {onStartFocus && (
                <button
                  type="button"
                  onClick={(e) => {
                    stopProp(e);
                    onStartFocus(activity.id, activity.title, primarySession?.id);
                  }}
                  aria-label={`Start focus timer for ${activity.title}`}
                  title="Start focus timer"
                  className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer transition-colors"
                >
                  <Timer className="h-2.5 w-2.5" />
                  Focus
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  stopProp(e);
                  onMove(activity.id, 'completed');
                }}
                aria-label={`Complete ${activity.title}`}
                className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--accent)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--accent-strong)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)] cursor-pointer transition-colors"
              >
                <Check className="h-3 w-3" />
                Complete
              </button>
            </>
          )}

          {column === 'completed' && (
            <button
              type="button"
              onClick={(e) => {
                stopProp(e);
                onMove(activity.id, 'todo');
              }}
              aria-label={`Reopen ${activity.title}`}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-strong)] cursor-pointer transition-colors"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Reopen
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function DraggableBoardCard({
  item,
  timeFormat,
  onMove,
  onOpenInspector,
  onStartFocus,
}: {
  item: DailyBoardItem;
  timeFormat: UserPreferences['timeFormat'];
  onMove: (activityId: string, target: DailyBoardColumn) => void;
  onOpenInspector: (activityId: string, sessionId?: string) => void;
  onStartFocus: (activityId: string, title: string, sessionId?: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.activity.id,
    data: { currentColumn: item.column },
  });

  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        'touch-manipulation outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[var(--radius-sm)]',
        isDragging && 'opacity-30',
      )}
    >
      <BoardCardContent
        item={item}
        timeFormat={timeFormat}
        onMove={onMove}
        onOpenInspector={onOpenInspector}
        onStartFocus={onStartFocus}
      />
    </div>
  );
}

function BoardColumn({
  config,
  items,
  timeFormat,
  onMove,
  onOpenInspector,
  onStartFocus,
  footer,
}: {
  config: ColumnConfig;
  items: DailyBoardItem[];
  timeFormat: UserPreferences['timeFormat'];
  onMove: (activityId: string, target: DailyBoardColumn) => void;
  onOpenInspector: (activityId: string, sessionId?: string) => void;
  onStartFocus: (activityId: string, title: string, sessionId?: string) => void;
  footer?: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: config.id });

  return (
    <div
      ref={setNodeRef}
      role="region"
      aria-label={config.ariaLabel}
      className={cn(
        'flex min-w-0 flex-col rounded-[var(--radius-md)] border p-2.5 min-h-[210px] transition-colors',
        isOver
          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
          : 'border-[var(--border)] bg-[var(--surface-subtle)]',
      )}
    >
      {/* Column Header */}
      <div className="flex items-center justify-between gap-2 px-1 pb-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          {config.id === 'completed' ? (
            <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-strong)] shrink-0" />
          ) : config.id === 'in_progress' ? (
            <span className={cn('h-2 w-2 rounded-full shrink-0', config.dotClass)} />
          ) : (
            <Circle className="h-3.5 w-3.5 text-[var(--muted)] shrink-0" />
          )}
          <h3 className="text-xs font-bold text-[var(--ink-strong)] truncate">{config.label}</h3>
        </div>
        <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted)] tabular-nums shrink-0">
          {items.length}
        </span>
      </div>

      {/* Cards */}
      <div className="flex flex-col gap-2 flex-1 min-w-0">
        {items.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-[var(--radius-sm)] border border-dashed border-[var(--border)] px-3 py-6 text-center text-[11px] text-[var(--muted)]">
            {config.emptyText}
          </div>
        ) : (
          items.map((item) => (
            <DraggableBoardCard
              key={item.activity.id}
              item={item}
              timeFormat={timeFormat}
              onMove={onMove}
              onOpenInspector={onOpenInspector}
              onStartFocus={onStartFocus}
            />
          ))
        )}
      </div>

      {footer && <div className="pt-2.5 mt-2 border-t border-[var(--border)]/70">{footer}</div>}
    </div>
  );
}

export function DailyTaskBoard({
  activities,
  sessions,
  spaces,
  projects,
  recurrenceRules: _recurrenceRules,
  preferences,
  activeSpaceIds,
  onOpenInspector,
  onStartFocus,
}: {
  activities: Activity[];
  sessions: ScheduledSession[];
  spaces: LifeSpace[];
  projects: Project[];
  recurrenceRules: RecurrenceRule[];
  preferences: UserPreferences;
  activeSpaceIds: string[];
  onOpenInspector: (activityId: string, sessionId?: string) => void;
  onStartFocus: (activityId: string, title: string, sessionId?: string) => void;
}) {
  void _recurrenceRules;
  const pushToast = useUndoStore((s) => s.pushToast);

  const [dayOffset, setDayOffset] = useState(0);
  const [activeDragId, setActiveDragId] = useState<string | null>(null);
  const [quickTitle, setQuickTitle] = useState('');
  const [pullOpen, setPullOpen] = useState(false);

  const boardDate = useMemo(() => addDays(startOfDay(new Date()), dayOffset), [dayOffset]);
  const boardDateKey = useMemo(() => toDateKey(boardDate), [boardDate]);
  const reflection = useReflection(boardDateKey);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const prioritySet = useMemo(
    () => new Set(reflection?.priorityActivityIds ?? []),
    [reflection?.priorityActivityIds],
  );

  const dayLabel = useMemo(() => {
    if (dayOffset === 0) return `Today · ${format(boardDate, 'MMM d')}`;
    if (dayOffset === 1) return `Tomorrow · ${format(boardDate, 'MMM d')}`;
    if (dayOffset === -1) return `Yesterday · ${format(boardDate, 'MMM d')}`;
    return format(boardDate, 'EEE, MMM d');
  }, [dayOffset, boardDate]);

  // Build map of sessions occurring on `boardDateKey`
  const daySessionsByActivity = useMemo(() => {
    const map = new Map<string, ScheduledSession[]>();
    for (const s of sessions) {
      if (s.status === 'cancelled') continue;
      if (toDateKey(parseISO(s.startTime)) !== boardDateKey) continue;
      const list = map.get(s.activityId);
      if (list) {
        list.push(s);
      } else {
        map.set(s.activityId, [s]);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [sessions, boardDateKey]);

  // Partition planned activities for `boardDateKey`
  const { itemsByColumn, allItems, includedIds } = useMemo(() => {
    const grouped: Record<DailyBoardColumn, DailyBoardItem[]> = {
      todo: [],
      in_progress: [],
      completed: [],
    };
    const all: DailyBoardItem[] = [];
    const ids = new Set<string>();

    for (const a of activities) {
      if (a.recurrenceRuleId || a.status === 'archived' || a.archivedAt) continue;
      if (activeSpaceIds.length > 0 && (!a.spaceId || !activeSpaceIds.includes(a.spaceId))) {
        continue;
      }

      const daySess = daySessionsByActivity.get(a.id) ?? [];
      const hasSession = daySess.length > 0;
      const isPreferred = a.preferredDate === boardDateKey;
      const dlDate = getDeadlineDate(a.deadline, a.deadlineHasTime);
      const isDue = Boolean(dlDate && isSameDay(dlDate, boardDate));
      const isPriority = prioritySet.has(a.id);
      const completedOnDay =
        a.status === 'completed' &&
        Boolean(a.completedAt) &&
        toDateKey(parseISO(a.completedAt!)) === boardDateKey;

      if (!hasSession && !isPreferred && !isDue && !isPriority && !completedOnDay) {
        continue;
      }

      const primarySession = daySess[0];
      const column = statusToColumn(a.status);
      const item: DailyBoardItem = {
        activity: a,
        column,
        daySessions: daySess,
        primarySession,
        space: a.spaceId ? spaceMap.get(a.spaceId) : undefined,
        project: a.projectId ? projectMap.get(a.projectId) : undefined,
        isDueOnBoardDay: isDue,
        isPriority,
        sortTimeMs: primarySession ? parseISO(primarySession.startTime).getTime() : null,
      };
      grouped[column].push(item);
      all.push(item);
      ids.add(a.id);
    }

    const priorityRank = (p: Activity['priority']) =>
      p === 'high' ? 0 : p === 'medium' ? 1 : p === 'low' ? 2 : 3;

    for (const col of ['todo', 'in_progress', 'completed'] as const) {
      grouped[col].sort((a, b) => {
        if (a.sortTimeMs !== null && b.sortTimeMs !== null) return a.sortTimeMs - b.sortTimeMs;
        if (a.sortTimeMs !== null) return -1;
        if (b.sortTimeMs !== null) return 1;
        if (a.isPriority !== b.isPriority) return a.isPriority ? -1 : 1;
        if (a.isDueOnBoardDay !== b.isDueOnBoardDay) return a.isDueOnBoardDay ? -1 : 1;
        const pr = priorityRank(a.activity.priority) - priorityRank(b.activity.priority);
        if (pr !== 0) return pr;
        return a.activity.title.localeCompare(b.activity.title);
      });
    }

    return { itemsByColumn: grouped, allItems: all, includedIds: ids };
  }, [activities, activeSpaceIds, daySessionsByActivity, boardDateKey, boardDate, prioritySet, spaceMap, projectMap]);

  // Open tasks eligible to be pulled onto this day
  const pullCandidates = useMemo(
    () =>
      activities
        .filter((a) => {
          if (a.recurrenceRuleId || a.archivedAt) return false;
          if (a.status === 'completed' || a.status === 'archived') return false;
          if (includedIds.has(a.id)) return false;
          if (activeSpaceIds.length > 0 && (!a.spaceId || !activeSpaceIds.includes(a.spaceId))) {
            return false;
          }
          return true;
        })
        .sort((a, b) => {
          const rank = (p: Activity['priority']) =>
            p === 'high' ? 0 : p === 'medium' ? 1 : p === 'low' ? 2 : 3;
          return rank(a.priority) - rank(b.priority) || a.title.localeCompare(b.title);
        })
        .slice(0, 12),
    [activities, includedIds, activeSpaceIds],
  );

  const totalCount = allItems.length;
  const completedCount = itemsByColumn.completed.length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const activeDragItem = useMemo(
    () => (activeDragId ? allItems.find((i) => i.activity.id === activeDragId) ?? null : null),
    [activeDragId, allItems],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const handleMoveTask = async (activityId: string, target: DailyBoardColumn) => {
    const item = allItems.find((i) => i.activity.id === activityId);
    if (!item || item.column === target) return;

    const snapshot = await setDailyBoardTaskStatus(activityId, target, boardDateKey);
    if (!snapshot) return;

    const colLabel =
      target === 'completed' ? 'Completed' : target === 'in_progress' ? 'In Progress' : 'To Do';
    pushToast({
      message: `Moved "${item.activity.title}" to ${colLabel}`,
      tone: target === 'completed' ? 'success' : 'default',
      undo: async () => {
        await restoreDailyBoardTaskStatus(snapshot);
      },
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveDragId(String(event.active.id));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || !isBoardColumn(overId)) return;
    const activityId = String(event.active.id);
    void handleMoveTask(activityId, overId);
  };

  const handleQuickAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;

    const created = await createActivity({
      title: trimmed,
      type: 'task',
      schedulingType: 'flexible',
      status: 'todo',
      preferredDate: boardDateKey,
      spaceId: activeSpaceIds[0],
    });
    setQuickTitle('');
    pushToast({
      message: `Added "${created.title}" to ${dayOffset === 0 ? 'Today' : format(boardDate, 'MMM d')}`,
      tone: 'success',
    });
  };

  const handlePullTask = async (act: Activity) => {
    const prevPreferredDate = act.preferredDate;
    const prevStatus = act.status;
    await updateActivity(act.id, {
      preferredDate: boardDateKey,
      status: act.status === 'backlog' ? 'todo' : act.status,
    });
    setPullOpen(false);
    pushToast({
      message: `Planned "${act.title}" for ${dayOffset === 0 ? 'Today' : format(boardDate, 'MMM d')}`,
      tone: 'success',
      undo: async () => {
        await updateActivity(act.id, {
          preferredDate: prevPreferredDate,
          status: prevStatus,
        });
      },
    });
  };

  return (
    <section
      aria-label="Daily task board"
      className="tempo-card p-4 sm:p-5 space-y-4 min-w-0"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
              <KanbanSquare className="h-4 w-4 text-[var(--accent-strong)]" />
              Daily Board
            </h2>
            <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
              {dayLabel}
            </span>
          </div>
          <p className="text-xs text-[var(--muted)] tabular-nums">
            {totalCount === 0
              ? 'Drag tasks across To Do, In Progress, and Completed as your day unfolds.'
              : `${completedCount} of ${totalCount} done · Drag or tap to move across columns`}
          </p>
        </div>

        {/* Day switcher + Pull task */}
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-0.5">
            <button
              type="button"
              onClick={() => setDayOffset((d) => d - 1)}
              aria-label="Previous day"
              className="rounded-[4px] p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer transition-colors"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDayOffset(0)}
              className={cn(
                'rounded-[4px] px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors',
                dayOffset === 0
                  ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
              )}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setDayOffset(1)}
              className={cn(
                'rounded-[4px] px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors',
                dayOffset === 1
                  ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
              )}
            >
              Tomorrow
            </button>
            <button
              type="button"
              onClick={() => setDayOffset((d) => d + 1)}
              aria-label="Next day"
              className="rounded-[4px] p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer transition-colors"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {dayOffset !== 0 && dayOffset !== 1 && (
            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setDayOffset(0)}>
              Back to today
            </Button>
          )}

          <Popover open={pullOpen} onOpenChange={setPullOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 px-2.5 text-xs">
                <ListPlus className="h-3.5 w-3.5" />
                Pull task
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-2 space-y-1.5">
              <p className="px-1.5 pt-0.5 text-[11px] font-bold text-[var(--ink-strong)]">
                Plan an open task for {dayOffset === 0 ? 'today' : format(boardDate, 'MMM d')}
              </p>
              {pullCandidates.length === 0 ? (
                <p className="px-1.5 py-2 text-xs text-[var(--muted)]">
                  No other open tasks available to pull in.
                </p>
              ) : (
                <div className="max-h-60 overflow-y-auto space-y-1">
                  {pullCandidates.map((act) => {
                    const sp = act.spaceId ? spaceMap.get(act.spaceId) : undefined;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => void handlePullTask(act)}
                        className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-xs)] px-2 py-1.5 text-left hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[var(--ink-strong)] truncate">
                            {act.title}
                          </p>
                          <p className="text-[10.5px] text-[var(--muted)] truncate">
                            {sp?.name ?? (act.schedulingType === 'unscheduled' ? 'Inbox' : 'Open')}
                            {act.estimatedDuration ? ` · ${formatDuration(act.estimatedDuration)}` : ''}
                          </p>
                        </div>
                        <Plus className="h-3.5 w-3.5 text-[var(--accent-strong)] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              )}
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Progress Bar */}
      {totalCount > 0 && (
        <div className="flex items-center gap-3">
          <Progress value={pct} className="flex-1" />
          <span className="text-[11px] font-semibold text-[var(--accent-strong)] tabular-nums shrink-0">
            {pct}%
          </span>
        </div>
      )}

      {/* 3-Column Drag-and-Drop Board */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 min-w-0">
          {BOARD_COLUMNS.map((col) => (
            <BoardColumn
              key={col.id}
              config={col}
              items={itemsByColumn[col.id]}
              timeFormat={preferences.timeFormat}
              onMove={(id, target) => void handleMoveTask(id, target)}
              onOpenInspector={onOpenInspector}
              onStartFocus={onStartFocus}
              footer={
                col.id === 'todo' ? (
                  <form onSubmit={(e) => void handleQuickAdd(e)} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder={
                        dayOffset === 0
                          ? '+ Add task for today...'
                          : `+ Add task for ${format(boardDate, 'MMM d')}...`
                      }
                      aria-label={
                        dayOffset === 0
                          ? 'Add task for today'
                          : `Add task for ${format(boardDate, 'MMM d')}`
                      }
                      className="h-8 min-w-0 flex-1 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 text-xs text-[var(--ink-strong)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <Button
                      type="submit"
                      variant="soft"
                      size="sm"
                      disabled={!quickTitle.trim()}
                      className="h-8 px-2.5 text-xs shrink-0"
                    >
                      Add
                    </Button>
                  </form>
                ) : undefined
              }
            />
          ))}
        </div>

        <DragOverlay dropAnimation={null}>
          {activeDragItem ? (
            <div className="w-[260px] max-w-[85vw]">
              <BoardCardContent
                item={activeDragItem}
                timeFormat={preferences.timeFormat}
                isOverlay
              />
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
    </section>
  );
}
