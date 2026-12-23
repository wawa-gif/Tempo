import { differenceInMinutes } from 'date-fns';
import {
  CalendarClock,
  Check,
  Clock,
  Coffee,
  MapPin,
  Play,
  Sparkles,
} from 'lucide-react';
import type {
  Activity,
  CalendarBlockItem,
  LifeSpace,
  Project,
  TimeFormatMode,
} from '@/types/domain';
import type { RecommendedAction } from '@/services/scheduling/recommendationService';
import { formatClockTime, formatDuration } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { SpacePill } from '@/components/shared/SharedComponents';

export function NowNextLaterHero({
  nowBlock,
  nextBlock,
  freeMinutesUntilNext,
  fitRecommendations,
  spaceMap,
  projectMap,
  timeFormat,
  now,
  onStartFocus,
  onCompleteBlock,
  onOpenInspector,
  onOpenReschedule,
  onOpenWhatCanIDo,
}: {
  nowBlock: CalendarBlockItem | null;
  nextBlock: CalendarBlockItem | null;
  freeMinutesUntilNext: number;
  fitRecommendations: RecommendedAction[];
  spaceMap: Map<string, LifeSpace>;
  projectMap: Map<string, Project>;
  timeFormat: TimeFormatMode;
  now: Date;
  onStartFocus: (activityId: string, title: string, sessionId?: string) => void;
  onCompleteBlock: (block: CalendarBlockItem) => void;
  onOpenInspector: (activityId: string, sessionId?: string, recDate?: string) => void;
  onOpenReschedule: (activity: Activity) => void;
  onOpenWhatCanIDo: (minutes?: number) => void;
}) {
  return (
    <div data-tour="today-hero" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* NOW Card (7 cols) */}
      <section className="lg:col-span-7 tempo-card overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent-strong)] flex items-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: nowBlock ? 'var(--accent)' : 'var(--muted)' }}
            />
            Now
          </span>
          {nowBlock ? (
            <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
              {formatDuration(Math.max(1, differenceInMinutes(nowBlock.end, now)))} left
            </span>
          ) : (
            <span className="text-xs font-medium text-[var(--accent-strong)] tabular-nums">
              {freeMinutesUntilNext > 0
                ? `${formatDuration(freeMinutesUntilNext)} open`
                : 'Unscheduled'}
            </span>
          )}
        </div>

        {nowBlock ? (
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <button
                onClick={() =>
                  onOpenInspector(
                    nowBlock.activityId,
                    nowBlock.sessionId,
                    nowBlock.recurrenceInstanceDate,
                  )
                }
                className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--ink-strong)] hover:text-[var(--accent-strong)] text-left cursor-pointer leading-tight"
              >
                {nowBlock.title}
              </button>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                <span className="flex items-center gap-1 font-medium text-[var(--ink)] tabular-nums">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
                  {formatClockTime(nowBlock.start, timeFormat)} –{' '}
                  {formatClockTime(nowBlock.end, timeFormat)}
                </span>
                <SpacePill
                  space={nowBlock.activity.spaceId ? spaceMap.get(nowBlock.activity.spaceId) : undefined}
                  compact
                />
                {nowBlock.activity.projectId && projectMap.get(nowBlock.activity.projectId) && (
                  <span className="rounded bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink)]">
                    {projectMap.get(nowBlock.activity.projectId)!.title}
                  </span>
                )}
                {nowBlock.location && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {nowBlock.location}
                  </span>
                )}
              </div>
              {nowBlock.description && (
                <p className="text-xs text-[var(--muted)] line-clamp-2 pt-0.5">
                  {nowBlock.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                variant="primary"
                size="sm"
                onClick={() =>
                  onStartFocus(nowBlock.activityId, nowBlock.title, nowBlock.sessionId)
                }
              >
                <Play className="h-3.5 w-3.5" />
                Focus
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onCompleteBlock(nowBlock)}
              >
                <Check className="h-3.5 w-3.5" />
                Complete
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onOpenReschedule(nowBlock.activity)}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Reschedule
              </Button>
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--free-bg)] border border-[var(--free-border)] text-[var(--accent-strong)]">
                <Coffee className="h-4 w-4" />
              </div>
              <div>
                <p className="font-display text-lg font-bold text-[var(--ink-strong)]">
                  {nextBlock
                    ? `Open window for ${formatDuration(freeMinutesUntilNext)}`
                    : 'Nothing scheduled right now'}
                </p>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  Keep it restful, or pick an optional task that fits cleanly before your next commitment.
                </p>
              </div>
            </div>

            {fitRecommendations.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                {fitRecommendations.slice(0, 2).map((rec) => (
                  <button
                    key={rec.activity.id}
                    onClick={() => onStartFocus(rec.activity.id, rec.activity.title)}
                    className="group flex flex-col rounded-[var(--radius-sm)] border border-dashed border-[var(--free-border)] bg-[var(--free-bg)] px-3 py-2 text-left hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] transition-all cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                      {rec.activity.title}
                    </span>
                    <span className="text-[10.5px] text-[var(--accent-strong)] mt-0.5 tabular-nums">
                      ~{formatDuration(rec.remainingMinutes)} · {rec.reasons[0]}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <Button
                variant="soft"
                size="sm"
                onClick={() =>
                  onOpenWhatCanIDo(
                    freeMinutesUntilNext > 0 ? Math.min(180, freeMinutesUntilNext) : 60,
                  )
                }
              >
                <Sparkles className="h-3.5 w-3.5" />
                What can I do right now?
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* NEXT Card (5 cols) */}
      <section className="lg:col-span-5 tempo-card overflow-hidden flex flex-col">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--muted)]">
            Next
          </span>
          {nextBlock && (
            <span className="text-xs font-medium text-[var(--muted)] tabular-nums">
              In {formatDuration(Math.max(1, differenceInMinutes(nextBlock.start, now)))}
            </span>
          )}
        </div>

        {nextBlock ? (
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <button
                onClick={() =>
                  onOpenInspector(
                    nextBlock.activityId,
                    nextBlock.sessionId,
                    nextBlock.recurrenceInstanceDate,
                  )
                }
                className="font-display text-lg font-bold text-[var(--ink-strong)] hover:text-[var(--accent-strong)] text-left cursor-pointer leading-snug"
              >
                {nextBlock.title}
              </button>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
                <span className="font-medium text-[var(--ink)] tabular-nums">
                  {formatClockTime(nextBlock.start, timeFormat)} –{' '}
                  {formatClockTime(nextBlock.end, timeFormat)}
                </span>
                <SpacePill
                  space={
                    nextBlock.activity.spaceId ? spaceMap.get(nextBlock.activity.spaceId) : undefined
                  }
                  compact
                />
              </div>
              {nextBlock.location && (
                <p className="flex items-center gap-1 text-xs text-[var(--muted)]">
                  <MapPin className="h-3 w-3 shrink-0" />
                  <span className="truncate">{nextBlock.location}</span>
                </p>
              )}
              {nextBlock.activity.subtasks.filter((s) => !s.completed).length > 0 && (
                <p className="text-[11px] text-[var(--accent-strong)] font-medium pt-0.5">
                  Prep: {nextBlock.activity.subtasks.filter((s) => !s.completed).length} subtask(s) remaining
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  onOpenInspector(
                    nextBlock.activityId,
                    nextBlock.sessionId,
                    nextBlock.recurrenceInstanceDate,
                  )
                }
              >
                Open details
              </Button>
            </div>
          </div>
        ) : (
          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
            <p className="text-sm font-semibold text-[var(--ink-strong)]">
              Clear horizon ahead
            </p>
            <p className="text-xs text-[var(--muted)] mt-1">
              No further timed commitments scheduled today.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
