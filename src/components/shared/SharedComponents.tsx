import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Flag,
  GripVertical,
  HelpCircle,
  Inbox,
  Lock,
  Repeat,
  RotateCcw,
  X,
} from 'lucide-react';
import { cn, safeHexColor } from '@/lib/utils';
import type { LifeSpace, SchedulingType } from '@/types/domain';
import { useUndoStore } from '@/stores/undoStore';
import { Button } from '@/components/ui/button';
import { SpaceIcon } from './SpaceIcon';
import { AnimatePresence, motion } from 'motion/react';

export const SCHEDULING_META: Record<
  SchedulingType,
  { label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }
> = {
  fixed: { label: 'Fixed', shortLabel: 'Fixed', icon: Lock },
  flexible: { label: 'Flexible', shortLabel: 'Flexible', icon: GripVertical },
  time_window: { label: 'Time window', shortLabel: 'Window', icon: CalendarClock },
  deadline: { label: 'Deadline', shortLabel: 'Due', icon: Flag },
  frequency: { label: 'Frequency', shortLabel: 'Routine', icon: Repeat },
  tentative: { label: 'Tentative', shortLabel: 'Maybe', icon: HelpCircle },
  unscheduled: { label: 'Unscheduled', shortLabel: 'Inbox', icon: Inbox },
};

export function SchedulingBadge({
  type,
  className,
}: {
  type: SchedulingType;
  className?: string;
}) {
  const meta = SCHEDULING_META[type];
  const Icon = meta.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-1.5 py-0.5 text-[11px] font-medium leading-4',
        type === 'fixed' && 'bg-[var(--surface-subtle)] text-[var(--ink-strong)] border border-[var(--border-strong)]',
        type === 'flexible' && 'border border-dashed border-[var(--border-strong)] text-[var(--muted)]',
        type === 'tentative' && 'tempo-hatch border border-[var(--border-strong)] text-[var(--muted)]',
        type === 'deadline' && 'bg-[var(--warning-soft)] text-[var(--warning)]',
        type === 'frequency' && 'bg-[var(--accent-soft)] text-[var(--accent-strong)]',
        type === 'time_window' && 'bg-[var(--info-soft)] text-[var(--info)]',
        type === 'unscheduled' && 'bg-[var(--surface-subtle)] text-[var(--muted)]',
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{meta.shortLabel}</span>
    </span>
  );
}

export function SpacePill({
  space,
  compact = false,
  className,
}: {
  space?: LifeSpace;
  compact?: boolean;
  className?: string;
}) {
  if (!space) return null;
  const color = safeHexColor(space.color);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full text-[11px] font-medium leading-4 whitespace-nowrap',
        compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5',
        className,
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 15%, transparent)`,
        color: `color-mix(in srgb, ${color} 82%, var(--ink-strong))`,
      }}
    >
      {compact ? (
        <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
      ) : (
        <SpaceIcon name={space.icon} className="h-3 w-3 shrink-0" style={{ color }} />
      )}
      <span className="truncate max-w-[120px]">{space.name}</span>
    </span>
  );
}

export function EmptyState({
  icon: Icon = Clock,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[color-mix(in_srgb,var(--surface)_60%,transparent)] px-6 py-10 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-strong)]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="font-display text-base font-semibold text-[var(--ink-strong)]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--muted)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function UndoToastHost() {
  const toasts = useUndoStore((s) => s.toasts);
  const dismissToast = useUndoStore((s) => s.dismissToast);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 md:bottom-5 left-1/2 z-[var(--z-toast)] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 flex-col gap-2"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="pointer-events-auto flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--ink-strong)] px-3.5 py-2.5 text-sm text-[var(--bg)] shadow-[var(--shadow-lg)]"
          >
            <div className="flex items-center gap-2 min-w-0">
              {toast.tone === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#98D2A4]" />}
              <div className="min-w-0">
                <p className="font-medium truncate">{toast.message}</p>
                {toast.description && (
                  <p className="text-xs opacity-75 truncate">{toast.description}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {toast.undo && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2.5 text-xs font-semibold text-[#C8E0BD] hover:bg-white/10 hover:text-white"
                  onClick={async () => {
                    await toast.undo?.();
                    dismissToast(toast.id);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo
                </Button>
              )}
              <button
                aria-label="Dismiss notification"
                onClick={() => dismissToast(toast.id)}
                className="rounded p-1 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
