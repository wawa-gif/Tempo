import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  addDays,
  addMinutes,
  differenceInMinutes,
  format,
  isSameDay,
  isToday,
  startOfDay,
  startOfWeek,
} from 'date-fns';
import {
  CheckCircle2,
  Flag,
  GripVertical,
  HelpCircle,
  Lock,
  Moon,
  Plus,
  Repeat,
} from 'lucide-react';
import type { Activity, CalendarBlockItem, RecurrenceEditScope, UserPreferences } from '@/types/domain';
import {
  cn,
  formatClockTime,
  formatDuration,
  getDeadlineDate,
  roundToQuarterHour,
  toDateKey,
  toMinutesFromMidnight,
} from '@/lib/utils';
import { layoutOverlappingBlocks } from '@/services/scheduling/overlapLayout';
import {
  createScheduledSession,
  moveScheduledSession,
  restoreScheduledSession,
  updateScheduledSession,
} from '@/services/activities/activityService';
import { applyRecurrenceOccurrenceEdit } from '@/services/recurrence/recurrenceService';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { useIsMobile } from '@/hooks/useMediaQuery';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const HOUR_HEIGHT = 56; // px per hour

function DraggableCalendarBlock({
  item,
  top,
  height,
  column,
  totalColumns,
  timeFormat,
  onSelect,
  onResizeStart,
}: {
  item: CalendarBlockItem;
  top: number;
  height: number;
  column: number;
  totalColumns: number;
  timeFormat: UserPreferences['timeFormat'];
  onSelect: () => void;
  onResizeStart: (e: React.PointerEvent, item: CalendarBlockItem) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: item.key,
    data: { kind: 'block', item },
  });

  const widthPct = 100 / totalColumns;
  const leftPct = widthPct * column;
  const isCompleted = item.status === 'completed';
  const isFixed = item.isFixed;
  const isTentative = item.schedulingType === 'tentative';
  const isFlexible = !isFixed && !isTentative;

  return (
    <div
      ref={setNodeRef}
      style={{
        top: `${top}px`,
        height: `${Math.max(24, height)}px`,
        left: `calc(${leftPct}% + 2px)`,
        width: `calc(${widthPct}% - 4px)`,
        borderLeftColor: item.spaceColor,
        backgroundColor: isTentative
          ? undefined
          : isFixed
            ? `color-mix(in srgb, ${item.spaceColor} 16%, var(--surface))`
            : 'var(--surface)',
      }}
      className={cn(
        'group absolute z-10 flex flex-col overflow-hidden rounded-[var(--radius-xs)] py-1 text-left transition-shadow select-none',
        totalColumns >= 2 ? 'px-1' : 'px-2',
        isFixed && 'border border-[var(--border-strong)] border-l-[3.5px] shadow-[var(--shadow-xs)]',
        isFlexible && 'border border-dashed border-[var(--border-strong)] border-l-[3px] shadow-[var(--shadow-xs)]',
        isTentative && 'tempo-hatch border border-[var(--border-strong)] border-l-[3px] bg-[color-mix(in_srgb,var(--surface)_75%,transparent)]',
        isCompleted && 'opacity-60',
        isDragging && 'opacity-30',
        'hover:z-20 hover:shadow-[var(--shadow-md)]',
      )}
    >
      <div
        {...attributes}
        {...listeners}
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        className="flex-1 min-h-0 cursor-pointer flex flex-col gap-0.5"
      >
        <div className="flex items-start justify-between gap-0.5">
          <span
            className={cn(
              'text-[11px] font-semibold leading-tight text-[var(--ink-strong)] break-words min-w-0',
              height >= 56 ? 'line-clamp-3' : height >= 42 ? 'line-clamp-2' : 'truncate',
              isCompleted && 'line-through',
            )}
          >
            {item.title}
          </span>
          {totalColumns < 2 && (
            <span className="shrink-0 text-[var(--muted)] mt-0.5">
              {isCompleted ? (
                <CheckCircle2 className="h-3 w-3 text-[var(--success)]" />
              ) : item.kind === 'recurrence' ? (
                <Repeat className="h-2.5 w-2.5" />
              ) : isFixed ? (
                <Lock className="h-2.5 w-2.5" />
              ) : isTentative ? (
                <HelpCircle className="h-2.5 w-2.5" />
              ) : (
                <GripVertical className="h-2.5 w-2.5 opacity-60" />
              )}
            </span>
          )}
        </div>
        {height >= 38 && (
          <span className="text-[10px] text-[var(--muted)] tabular-nums truncate">
            {formatClockTime(item.start, timeFormat)} – {formatClockTime(item.end, timeFormat)}
          </span>
        )}
        {height >= 58 && item.location && (
          <span className="text-[10px] text-[var(--muted)] truncate">{item.location}</span>
        )}
      </div>

      {/* Bottom resize handle */}
      <div
        onPointerDown={(e) => onResizeStart(e, item)}
        title="Drag to resize duration"
        className="absolute bottom-0 left-0 right-0 h-2 cursor-ns-resize opacity-0 group-hover:opacity-100 bg-gradient-to-t from-[var(--accent-soft)] to-transparent"
      />
    </div>
  );
}

function DraggableInboxChip({ activity }: { activity: Activity }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `inbox_${activity.id}`,
    data: { kind: 'inbox', activity },
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={cn(
        'flex items-center gap-2 rounded-[var(--radius-sm)] border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-2 text-xs cursor-grab active:cursor-grabbing hover:border-[var(--accent)] transition-colors',
        isDragging && 'opacity-40',
      )}
    >
      <GripVertical className="h-3.5 w-3.5 shrink-0 text-[var(--muted)]" />
      <div className="min-w-0 flex-1">
        <p className="font-medium text-[var(--ink-strong)] truncate">{activity.title}</p>
        {activity.estimatedDuration && (
          <p className="text-[10px] text-[var(--muted)] tabular-nums">
            {formatDuration(activity.estimatedDuration)}
          </p>
        )}
      </div>
    </div>
  );
}

function DayColumn({
  day,
  blocks,
  deadlines,
  visibleStartMin,
  visibleEndMin,
  preferences,
  onSlotClick,
  onRangeCreate,
  onSelectBlock,
  onResizeStart,
}: {
  day: Date;
  blocks: CalendarBlockItem[];
  deadlines: Activity[];
  visibleStartMin: number;
  visibleEndMin: number;
  preferences: UserPreferences;
  onSlotClick: (day: Date, startMin: number) => void;
  onRangeCreate: (day: Date, startMin: number, endMin: number) => void;
  onSelectBlock: (item: CalendarBlockItem) => void;
  onResizeStart: (e: React.PointerEvent, item: CalendarBlockItem) => void;
}) {
  const dateKey = toDateKey(day);
  const { setNodeRef, isOver } = useDroppable({
    id: `day_${dateKey}`,
    data: { day, dateKey },
  });

  const colRef = useRef<HTMLDivElement>(null);
  const [dragRange, setDragRange] = useState<{ startMin: number; endMin: number } | null>(null);
  const totalHeight = ((visibleEndMin - visibleStartMin) / 60) * HOUR_HEIGHT;
  const positioned = useMemo(() => layoutOverlappingBlocks(blocks), [blocks]);

  const hours: number[] = [];
  for (let m = visibleStartMin; m < visibleEndMin; m += 60) hours.push(m);

  // Current time indicator
  const now = new Date();
  const showNowLine = isToday(day);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const nowTop = ((nowMin - visibleStartMin) / 60) * HOUR_HEIGHT;

  const getMinutesFromClientY = (clientY: number) => {
    const rect = colRef.current?.getBoundingClientRect();
    if (!rect) return visibleStartMin;
    const relY = Math.max(0, Math.min(totalHeight, clientY - rect.top));
    return visibleStartMin + roundToQuarterHour((relY / HOUR_HEIGHT) * 60);
  };

  return (
    <div
      ref={(el) => {
        setNodeRef(el);
        colRef.current = el;
      }}
      style={{ height: `${totalHeight}px` }}
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as HTMLElement).closest('[data-block-layer]')) return;
        const startMin = getMinutesFromClientY(e.clientY);
        setDragRange({ startMin, endMin: startMin + 30 });

        const onMove = (ev: PointerEvent) => {
          const curMin = getMinutesFromClientY(ev.clientY);
          setDragRange({
            startMin: Math.min(startMin, curMin),
            endMin: Math.max(startMin + 15, curMin),
          });
        };
        const onUp = (ev: PointerEvent) => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          const endMin = getMinutesFromClientY(ev.clientY);
          setDragRange(null);
          if (Math.abs(endMin - startMin) >= 30) {
            onRangeCreate(
              day,
              Math.min(startMin, endMin),
              Math.max(startMin, endMin),
            );
          } else {
            onSlotClick(day, startMin);
          }
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      }}
      className={cn(
        'relative flex-1 border-l border-[var(--border)] select-none transition-colors',
        isOver && 'bg-[var(--accent-soft)]',
        isToday(day) && 'bg-[color-mix(in_srgb,var(--accent)_3.5%,transparent)]',
      )}
    >
      {/* Hour grid lines & period shading */}
      {hours.map((m) => {
        const top = ((m - visibleStartMin) / 60) * HOUR_HEIGHT;
        const hour = Math.floor(m / 60);
        const isOutsidePlanning =
          m < toMinutesFromMidnight(preferences.planningHours.start) ||
          m >= toMinutesFromMidnight(preferences.planningHours.end);
        return (
          <div
            key={m}
            style={{ top: `${top}px`, height: `${HOUR_HEIGHT}px` }}
            className={cn(
              'absolute left-0 right-0 border-t border-[var(--border)] pointer-events-none',
              isOutsidePlanning && 'bg-[color-mix(in_srgb,var(--surface-subtle)_60%,transparent)]',
            )}
          >
            <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-[color-mix(in_srgb,var(--border)_60%,transparent)]" />
            {(hour === 8 || hour === 12 || hour === 17) && (
              <span className="sr-only">
                {hour === 8 ? 'Morning' : hour === 12 ? 'Afternoon' : 'Evening'}
              </span>
            )}
          </div>
        );
      })}

      {/* Deadline flag markers (never block time!) */}
      {deadlines.map((dl) => {
        const dlDate = getDeadlineDate(dl.deadline, dl.deadlineHasTime);
        if (!dlDate || !dl.deadlineHasTime) return null;
        const dlMin = dlDate.getHours() * 60 + dlDate.getMinutes();
        if (dlMin < visibleStartMin || dlMin > visibleEndMin) return null;
        const top = ((dlMin - visibleStartMin) / 60) * HOUR_HEIGHT;
        return (
          <button
            key={`dl_${dl.id}`}
            onClick={(e) => {
              e.stopPropagation();
              useUiStore.getState().openInspector({ kind: 'activity', id: dl.id });
            }}
            style={{ top: `${top}px` }}
            className="absolute left-0 right-0 z-20 flex items-center gap-1 -translate-y-1/2 cursor-pointer group"
          >
            <span className="inline-flex items-center gap-1 rounded-r-full bg-[var(--warning)] px-1.5 py-0.5 text-[10px] font-semibold text-white shadow-sm">
              <Flag className="h-2.5 w-2.5" />
              <span className="truncate max-w-[100px]">{dl.title}</span>
            </span>
            <span className="flex-1 h-[1.5px] bg-[var(--warning)] opacity-70" />
          </button>
        );
      })}

      {/* Drag-to-create ghost selection */}
      {dragRange && (
        <div
          style={{
            top: `${((dragRange.startMin - visibleStartMin) / 60) * HOUR_HEIGHT}px`,
            height: `${Math.max(16, ((dragRange.endMin - dragRange.startMin) / 60) * HOUR_HEIGHT)}px`,
          }}
          className="absolute left-1 right-1 z-30 rounded-[var(--radius-xs)] border-2 border-dashed border-[var(--accent)] bg-[var(--accent-soft)] pointer-events-none px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-strong)]"
        >
          New · {formatDuration(dragRange.endMin - dragRange.startMin)}
        </div>
      )}

      {/* Blocks layer */}
      <div data-block-layer className="absolute inset-0 pointer-events-none">
        {positioned.map(({ item, column, totalColumns }) => {
          const sMin = item.start.getHours() * 60 + item.start.getMinutes();
          const eMin = item.end.getHours() * 60 + item.end.getMinutes();
          const clampedStart = Math.max(visibleStartMin, sMin);
          const clampedEnd = Math.min(visibleEndMin, eMin <= sMin ? sMin + 60 : eMin);
          if (clampedEnd <= visibleStartMin || clampedStart >= visibleEndMin) return null;
          const top = ((clampedStart - visibleStartMin) / 60) * HOUR_HEIGHT;
          const height = ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT;
          return (
            <div key={item.key} className="pointer-events-auto">
              <DraggableCalendarBlock
                item={item}
                top={top}
                height={height}
                column={column}
                totalColumns={totalColumns}
                timeFormat={preferences.timeFormat}
                onSelect={() => onSelectBlock(item)}
                onResizeStart={onResizeStart}
              />
            </div>
          );
        })}
      </div>

      {/* Live current time line */}
      {showNowLine && nowMin >= visibleStartMin && nowMin <= visibleEndMin && (
        <div
          style={{ top: `${nowTop}px` }}
          className="pointer-events-none absolute left-0 right-0 z-25 flex items-center -translate-y-1/2"
        >
          <span className="h-2.5 w-2.5 -ml-1.5 rounded-full bg-[var(--danger)] shadow-sm" />
          <span className="h-[2px] flex-1 bg-[var(--danger)]" />
        </div>
      )}
    </div>
  );
}

export function TimeGridView({
  mode,
  blocks,
  activities,
  preferences,
}: {
  mode: 'day' | 'week';
  blocks: CalendarBlockItem[];
  activities: Activity[];
  preferences: UserPreferences;
}) {
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const setCalendarDateKey = useUiStore((s) => s.setCalendarDateKey);
  const openInspector = useUiStore((s) => s.openInspector);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const inboxTrayOpen = useUiStore((s) => s.inboxTrayOpen);
  const collapseSleepingHours = useUiStore((s) => s.collapseSleepingHours);
  const setCollapseSleepingHours = useUiStore((s) => s.setCollapseSleepingHours);
  const pushToast = useUndoStore((s) => s.pushToast);
  const isMobile = useIsMobile();

  const [activeDragLabel, setActiveDragLabel] = useState<string | null>(null);
  const [pendingFixedMove, setPendingFixedMove] = useState<{
    item: CalendarBlockItem;
    newStart: Date;
    newEnd: Date;
  } | null>(null);
  const [pendingRecMove, setPendingRecMove] = useState<{
    item: CalendarBlockItem;
    newStart: Date;
    newEnd: Date;
  } | null>(null);

  const anchorDate = startOfDay(new Date(`${calendarDateKey}T00:00:00`));
  const days = useMemo(() => {
    if (mode === 'day' || (isMobile && mode === 'week')) return [anchorDate];
    const ws = startOfWeek(anchorDate, { weekStartsOn: preferences.weekStart });
    return Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  }, [mode, anchorDate, preferences.weekStart, isMobile]);

  const visibleStartMin = collapseSleepingHours
    ? toMinutesFromMidnight(preferences.visibleHours.start)
    : 0;
  const visibleEndMin = collapseSleepingHours
    ? Math.max(visibleStartMin + 60, toMinutesFromMidnight(preferences.visibleHours.end))
    : 24 * 60;

  const hours: number[] = [];
  for (let m = visibleStartMin; m < visibleEndMin; m += 60) hours.push(m);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const inboxItems = useMemo(
    () =>
      activities.filter(
        (a) =>
          a.schedulingType === 'unscheduled' &&
          a.status !== 'completed' &&
          a.status !== 'archived' &&
          !a.recurrenceRuleId,
      ),
    [activities],
  );

  const gridRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  // Scroll near morning on mount
  useEffect(() => {
    if (gridRef.current) {
      gridRef.current.scrollTop = Math.max(0, ((8 * 60 - visibleStartMin) / 60) * HOUR_HEIGHT - 40);
    }
  }, [visibleStartMin]);

  const handleDragStart = (event: DragStartEvent) => {
    const data = event.active.data.current as
      | { kind: 'block'; item: CalendarBlockItem }
      | { kind: 'inbox'; activity: Activity }
      | undefined;
    if (data?.kind === 'block') setActiveDragLabel(data.item.title);
    else if (data?.kind === 'inbox') setActiveDragLabel(data.activity.title);
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveDragLabel(null);
    const { active, over, delta } = event;
    if (!over) return;

    const data = active.data.current as
      | { kind: 'block'; item: CalendarBlockItem }
      | { kind: 'inbox'; activity: Activity }
      | undefined;
    const overData = over.data.current as { day: Date; dateKey: string } | undefined;
    if (!data || !overData) return;

    if (data.kind === 'inbox') {
      const start = addMinutes(startOfDay(overData.day), 10 * 60);
      const dur = data.activity.estimatedDuration ?? 60;
      await createScheduledSession({
        activityId: data.activity.id,
        startTime: start,
        endTime: addMinutes(start, dur),
        isFixed: false,
      });
      pushToast({
        message: `Scheduled "${data.activity.title}"`,
        description: `${format(start, 'EEE, MMM d')} · ${formatClockTime(start, preferences.timeFormat)}`,
        tone: 'success',
      });
      return;
    }

    const item = data.item;
    const origMin = item.start.getHours() * 60 + item.start.getMinutes();
    const deltaMinutes = roundToQuarterHour((delta.y / HOUR_HEIGHT) * 60);
    const newStartMin = Math.max(0, Math.min(23 * 60 + 30, origMin + deltaMinutes));
    const duration = Math.max(15, differenceInMinutes(item.end, item.start));
    const newStart = addMinutes(startOfDay(overData.day), newStartMin);
    const newEnd = addMinutes(newStart, duration);

    if (newStart.getTime() === item.start.getTime()) return;

    if (item.kind === 'recurrence') {
      setPendingRecMove({ item, newStart, newEnd });
      return;
    }

    if (item.isFixed) {
      setPendingFixedMove({ item, newStart, newEnd });
      return;
    }

    if (item.sessionId) {
      const prev = await moveScheduledSession(item.sessionId, newStart, newEnd);
      if (prev) {
        pushToast({
          message: `Moved "${item.title}"`,
          description: `${format(newStart, 'EEE, MMM d')} · ${formatClockTime(newStart, preferences.timeFormat)}`,
          undo: () => restoreScheduledSession(prev),
        });
      }
    }
  };

  const handleResizeStart = (e: React.PointerEvent, item: CalendarBlockItem) => {
    e.stopPropagation();
    e.preventDefault();
    const startY = e.clientY;
    const origDur = Math.max(15, differenceInMinutes(item.end, item.start));

    const onUp = async (ev: PointerEvent) => {
      window.removeEventListener('pointerup', onUp);
      const deltaMin = roundToQuarterHour(((ev.clientY - startY) / HOUR_HEIGHT) * 60);
      const nextDur = Math.max(15, origDur + deltaMin);
      if (nextDur === origDur) return;
      const newEnd = addMinutes(item.start, nextDur);
      if (item.kind === 'session' && item.sessionId) {
        await updateScheduledSession(item.sessionId, { endTime: newEnd.toISOString() });
        pushToast({ message: `Resized "${item.title}" to ${formatDuration(nextDur)}` });
      } else if (item.kind === 'recurrence' && item.recurrenceRuleId && item.recurrenceInstanceDate) {
        await applyRecurrenceOccurrenceEdit({
          ruleId: item.recurrenceRuleId,
          instanceDate: item.recurrenceInstanceDate,
          scope: 'single',
          patch: { start: item.start, end: newEnd },
        });
        pushToast({ message: `Updated occurrence duration to ${formatDuration(nextDur)}` });
      }
    };
    window.addEventListener('pointerup', onUp);
  };

  const formatSlotTime = (min: number) => {
    const d = addMinutes(startOfDay(new Date()), min);
    return formatClockTime(d, preferences.timeFormat);
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={(e) => void handleDragEnd(e)}>
      <div className="flex flex-1 min-h-0">
        {/* Optional Inbox Drag-to-Schedule Tray */}
        {inboxTrayOpen && (
          <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface-subtle)] p-3 gap-2 overflow-y-auto tempo-scroll">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Drag to schedule
              </h3>
              <p className="text-[11px] text-[var(--muted)] mt-0.5">
                Drop any Inbox activity onto a day column.
              </p>
            </div>
            {inboxItems.length === 0 ? (
              <p className="text-xs text-[var(--muted)] italic py-4">Inbox is clear.</p>
            ) : (
              inboxItems.map((act) => <DraggableInboxChip key={act.id} activity={act} />)
            )}
          </aside>
        )}

        {/* Main grid */}
        <div
          className="flex-1 flex flex-col min-w-0"
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            if (touchStartXRef.current === null || !isMobile) return;
            const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
            const diff = endX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(diff) > 70) {
              setCalendarDateKey(toDateKey(addDays(anchorDate, diff < 0 ? 1 : -1)));
            }
          }}
        >
          {/* Sticky Day Header + All-Day & Deadlines strip */}
          <div className="sticky top-[106px] z-20 flex border-b border-[var(--border)] bg-[var(--surface)]">
            <div className="w-[66px] sm:w-[74px] shrink-0 flex items-end justify-end pr-2 pb-2 text-[10px] font-medium text-[var(--muted)] whitespace-nowrap">
              All day
            </div>
            <div className="flex flex-1 min-w-0">
              {days.map((day) => {
                const today = isToday(day);
                const allDayBlocks = blocks.filter((b) => b.isAllDay && isSameDay(b.start, day));
                const dayDeadlines = activities.filter((a) => {
                  if (!a.deadline || a.status === 'archived' || a.archivedAt) return false;
                  const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
                  return dl ? isSameDay(dl, day) : false;
                });
                return (
                  <div
                    key={toDateKey(day)}
                    className="flex-1 min-w-0 border-l border-[var(--border)] px-1.5 py-2 flex flex-col gap-1"
                  >
                    <button
                      onClick={() => setCalendarDateKey(toDateKey(day))}
                      className="flex items-center gap-1.5 text-left cursor-pointer group"
                    >
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        {format(day, 'EEE')}
                      </span>
                      <span
                        className={cn(
                          'flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-bold tabular-nums',
                          today
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'text-[var(--ink-strong)] group-hover:bg-[var(--surface-subtle)]',
                        )}
                      >
                        {format(day, 'd')}
                      </span>
                    </button>
                    {(allDayBlocks.length > 0 || dayDeadlines.length > 0) && (
                      <div className="flex flex-col gap-0.5">
                        {dayDeadlines.map((dl) => (
                          <button
                            key={dl.id}
                            onClick={() => openInspector({ kind: 'activity', id: dl.id })}
                            className="flex items-center gap-1 rounded bg-[var(--warning-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--warning)] truncate cursor-pointer hover:brightness-95 text-left"
                          >
                            <Flag className="h-2.5 w-2.5 shrink-0" />
                            <span className="truncate">{dl.title}</span>
                          </button>
                        ))}
                        {allDayBlocks.map((b) => (
                          <button
                            key={b.key}
                            onClick={() =>
                              openInspector({
                                kind: 'activity',
                                id: b.activityId,
                                sessionId: b.sessionId,
                              })
                            }
                            style={{ backgroundColor: `color-mix(in srgb, ${b.spaceColor} 18%, var(--surface))` }}
                            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-strong)] truncate cursor-pointer text-left"
                          >
                            {b.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Folded early sleeping hours notice */}
          {collapseSleepingHours && visibleStartMin > 0 && (
            <button
              onClick={() => setCollapseSleepingHours(false)}
              className="flex items-center justify-center gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)] py-1 text-[11px] text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
            >
              <Moon className="h-3 w-3" />
              Sleeping hours (12 AM – {formatSlotTime(visibleStartMin)}) collapsed · Click to expand
            </button>
          )}

          {/* Scrollable Time Grid */}
          <div ref={gridRef} className="flex-1 overflow-y-auto tempo-scroll relative">
            <div className="flex min-w-0">
              {/* Time axis */}
              <div className="w-[66px] sm:w-[74px] shrink-0 relative bg-[var(--bg)]">
                {hours.map((m, idx) => (
                  <div
                    key={m}
                    style={{ height: `${HOUR_HEIGHT}px` }}
                    className="pr-2 flex items-start justify-end"
                  >
                    <span
                      className={cn(
                        'text-[10px] sm:text-[10.5px] font-medium text-[var(--muted)] tabular-nums whitespace-nowrap',
                        idx === 0 ? 'mt-0.5' : '-mt-2',
                      )}
                    >
                      {formatSlotTime(m)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Day Columns */}
              <div className="flex flex-1 min-w-0">
                {days.map((day) => {
                  const dayBlocks = blocks.filter((b) => !b.isAllDay && isSameDay(b.start, day));
                  const dayDeadlines = activities.filter((a) => {
                    if (!a.deadline || a.status === 'archived' || a.archivedAt) return false;
                    const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
                    return dl ? isSameDay(dl, day) : false;
                  });
                  return (
                    <DayColumn
                      key={toDateKey(day)}
                      day={day}
                      blocks={dayBlocks}
                      deadlines={dayDeadlines}
                      visibleStartMin={visibleStartMin}
                      visibleEndMin={visibleEndMin}
                      preferences={preferences}
                      onSlotClick={(d, min) => {
                        openQuickCapture({
                          date: toDateKey(d),
                          startTime: `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`,
                          estimatedDuration: 60,
                        });
                      }}
                      onRangeCreate={(d, sMin, eMin) => {
                        openQuickCapture({
                          date: toDateKey(d),
                          startTime: `${String(Math.floor(sMin / 60)).padStart(2, '0')}:${String(sMin % 60).padStart(2, '0')}`,
                          estimatedDuration: Math.max(15, eMin - sMin),
                        });
                      }}
                      onSelectBlock={(item) =>
                        openInspector({
                          kind: 'activity',
                          id: item.activityId,
                          sessionId: item.sessionId,
                          recurrenceInstanceDate: item.recurrenceInstanceDate,
                        })
                      }
                      onResizeStart={handleResizeStart}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {isMobile && mode === 'week' && (
            <p className="border-t border-[var(--border)] bg-[var(--surface-subtle)] py-1.5 text-center text-[11px] text-[var(--muted)]">
              Swipe left or right to switch days · Tap any slot to plan
            </p>
          )}
        </div>
      </div>

      <DragOverlay>
        {activeDragLabel && (
          <div className="rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold text-[var(--ink-strong)] shadow-[var(--shadow-lg)] flex items-center gap-1.5">
            <Plus className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
            {activeDragLabel}
          </div>
        )}
      </DragOverlay>

      {/* Confirmation before moving Fixed activity */}
      <Dialog
        open={Boolean(pendingFixedMove)}
        onOpenChange={(o) => !o && setPendingFixedMove(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Lock className="h-4 w-4 text-[var(--accent-strong)]" />
              Reschedule fixed activity?
            </DialogTitle>
            <DialogDescription>
              {pendingFixedMove && (
                <>
                  <strong>{pendingFixedMove.item.title}</strong> is locked as a fixed commitment.
                  Move it to{' '}
                  <span className="tabular-nums font-medium text-[var(--ink-strong)]">
                    {format(pendingFixedMove.newStart, 'EEE, MMM d')} at{' '}
                    {formatClockTime(pendingFixedMove.newStart, preferences.timeFormat)}
                  </span>
                  ?
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setPendingFixedMove(null)}>
              Keep locked
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={async () => {
                if (!pendingFixedMove?.item.sessionId) return;
                const prev = await moveScheduledSession(
                  pendingFixedMove.item.sessionId,
                  pendingFixedMove.newStart,
                  pendingFixedMove.newEnd,
                );
                if (prev) {
                  pushToast({
                    message: `Moved "${pendingFixedMove.item.title}"`,
                    undo: () => restoreScheduledSession(prev),
                  });
                }
                setPendingFixedMove(null);
              }}
            >
              Move anyway
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Recurrence scope dialog when dragging recurring occurrence */}
      <Dialog open={Boolean(pendingRecMove)} onOpenChange={(o) => !o && setPendingRecMove(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Repeat className="h-4 w-4 text-[var(--accent-strong)]" />
              Edit recurring activity
            </DialogTitle>
            <DialogDescription>
              Choose which occurrences of <strong>{pendingRecMove?.item.title}</strong> should move.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {(
              [
                { id: 'single', label: 'Only this occurrence', desc: 'Other dates remain unchanged.' },
                { id: 'future', label: 'This and future occurrences', desc: 'Splits series from this date.' },
                { id: 'all', label: 'All occurrences in series', desc: 'Shifts the entire schedule.' },
              ] as { id: RecurrenceEditScope; label: string; desc: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={async () => {
                  if (!pendingRecMove?.item.recurrenceRuleId || !pendingRecMove.item.recurrenceInstanceDate)
                    return;
                  await applyRecurrenceOccurrenceEdit({
                    ruleId: pendingRecMove.item.recurrenceRuleId,
                    instanceDate: pendingRecMove.item.recurrenceInstanceDate,
                    scope: opt.id,
                    patch: {
                      start: pendingRecMove.newStart,
                      end: pendingRecMove.newEnd,
                    },
                  });
                  pushToast({
                    message: `Updated ${opt.label.toLowerCase()}`,
                    tone: 'success',
                  });
                  setPendingRecMove(null);
                }}
                className="flex w-full flex-col rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
              >
                <span className="text-sm font-semibold text-[var(--ink-strong)]">{opt.label}</span>
                <span className="text-xs text-[var(--muted)]">{opt.desc}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </DndContext>
  );
}
