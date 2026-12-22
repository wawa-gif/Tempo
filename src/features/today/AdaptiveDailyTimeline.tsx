import { format } from 'date-fns';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  MapPin,
  MoreHorizontal,
  Play,
  Plus,
  Shield,
  Sparkles,
} from 'lucide-react';
import type { Activity, CalendarBlockItem, TimeFormatMode } from '@/types/domain';
import { cn, formatClockTime, formatDuration } from '@/lib/utils';
import { SchedulingBadge } from '@/components/shared/SharedComponents';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

export type TimelineEntry =
  | { kind: 'block'; start: Date; end: Date; block: CalendarBlockItem }
  | { kind: 'free'; start: Date; end: Date; durationMinutes: number };

export function AdaptiveDailyTimeline({
  entries,
  todayKey,
  timeFormat,
  collapseInactive,
  hiddenPastCount,
  onToggleCollapseInactive,
  onPlanInSlot,
  onProtectSlot,
  onFindWhatFits,
  onToggleComplete,
  onOpenInspector,
  onStartFocus,
  onReschedule,
}: {
  entries: TimelineEntry[];
  todayKey: string;
  timeFormat: TimeFormatMode;
  collapseInactive: boolean;
  hiddenPastCount: number;
  onToggleCollapseInactive: () => void;
  onPlanInSlot: (dateKey: string, startHHMM: string, durationMinutes: number) => void;
  onProtectSlot: (start: Date, end: Date) => void;
  onFindWhatFits: (durationMinutes: number) => void;
  onToggleComplete: (block: CalendarBlockItem) => void;
  onOpenInspector: (block: CalendarBlockItem) => void;
  onStartFocus: (block: CalendarBlockItem) => void;
  onReschedule: (activity: Activity) => void;
}) {
  return (
    <section className="tempo-card p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
            Later · Daily Timeline
          </h2>
          <p className="text-xs text-[var(--muted)]">
            Commitments and open pockets side by side—schedule, protect rest, or see what fits.
          </p>
        </div>
        <button
          onClick={onToggleCollapseInactive}
          className="text-xs font-medium text-[var(--accent-strong)] hover:underline cursor-pointer"
        >
          {collapseInactive
            ? hiddenPastCount > 0
              ? `Show ${hiddenPastCount} earlier gap${hiddenPastCount === 1 ? '' : 's'}`
              : 'Show earlier gaps'
            : 'Fold past gaps'}
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] p-6 text-center space-y-2">
          <p className="text-sm font-semibold text-[var(--ink-strong)]">A completely open day</p>
          <p className="text-xs text-[var(--muted)]">
            Enjoy the quiet or reserve a calm block for what matters most.
          </p>
          <button
            onClick={() => onPlanInSlot(todayKey, '10:00', 60)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Plan a block
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, idx) => {
            if (entry.kind === 'free') {
              return (
                <div
                  key={`free_${idx}`}
                  className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0">
                    <span className="text-[11px] font-medium text-[var(--accent-strong)] tabular-nums whitespace-nowrap">
                      {formatClockTime(entry.start, timeFormat)} –{' '}
                      {formatClockTime(entry.end, timeFormat)}
                    </span>
                    <span className="text-xs font-bold text-[var(--accent-strong)] tabular-nums">
                      {formatDuration(entry.durationMinutes)} available
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onFindWhatFits(Math.min(180, entry.durationMinutes))}
                      title="See tasks that fit inside this window"
                      className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-1 text-[11px] font-medium text-[var(--accent-strong)] hover:bg-[var(--accent-soft)] cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span className="hidden sm:inline">What fits?</span>
                    </button>
                    <button
                      onClick={() => onProtectSlot(entry.start, entry.end)}
                      title="Protect this time for personal rest"
                      className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-1 text-[11px] font-medium text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer"
                    >
                      <Shield className="h-3 w-3" />
                      <span className="hidden sm:inline">Protect</span>
                    </button>
                    <button
                      onClick={() =>
                        onPlanInSlot(
                          todayKey,
                          format(entry.start, 'HH:mm'),
                          Math.min(90, entry.durationMinutes),
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--surface)] border border-[var(--border)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-strong)] hover:border-[var(--accent)] cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Plan
                    </button>
                  </div>
                </div>
              );
            }

            const b = entry.block;
            const isDone = b.status === 'completed';
            return (
              <div
                key={b.key}
                style={{ borderLeftColor: b.spaceColor }}
                className={cn(
                  'flex items-start gap-3 rounded-[var(--radius-md)] border border-[var(--border)] border-l-4 bg-[var(--surface)] px-3.5 py-3 transition-all hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-xs)]',
                  !b.isFixed && 'border-dashed',
                  b.schedulingType === 'tentative' && 'tempo-hatch',
                  isDone && 'opacity-60',
                )}
              >
                <button
                  onClick={() => onToggleComplete(b)}
                  aria-label={isDone ? 'Mark incomplete' : 'Mark complete'}
                  className="mt-0.5 text-[var(--accent-strong)] cursor-pointer shrink-0"
                >
                  {isDone ? (
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  ) : (
                    <Circle className="h-4.5 w-4.5 text-[var(--muted)] hover:text-[var(--accent-strong)]" />
                  )}
                </button>

                <button
                  onClick={() => onOpenInspector(b)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p
                      className={cn(
                        'text-sm font-semibold text-[var(--ink-strong)] truncate',
                        isDone && 'line-through',
                      )}
                    >
                      {b.title}
                    </p>
                    <SchedulingBadge type={b.schedulingType} />
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)] tabular-nums">
                    <span>
                      {formatClockTime(b.start, timeFormat)} – {formatClockTime(b.end, timeFormat)}
                    </span>
                    {b.location && (
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {b.location}
                      </span>
                    )}
                  </div>
                </button>

                {/* Accessible contextual menu (keyboard & touch alternative to drag/hover) */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      aria-label={`Actions for ${b.title}`}
                      className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-strong)] cursor-pointer shrink-0"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => onStartFocus(b)}>
                      <Play className="h-3.5 w-3.5" />
                      Start Focus
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onToggleComplete(b)}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isDone ? 'Mark incomplete' : 'Mark complete'}
                    </DropdownMenuItem>
                    {!b.isFixed && (
                      <DropdownMenuItem onClick={() => onReschedule(b.activity)}>
                        <CalendarClock className="h-3.5 w-3.5" />
                        Smart reschedule
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => onOpenInspector(b)}>
                      Open details
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
