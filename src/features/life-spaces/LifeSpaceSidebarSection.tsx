import { Layers, Settings2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLifeSpaces } from '@/hooks/useLiveData';
import { useUiStore } from '@/stores/uiStore';
import { SpaceIcon } from '@/components/shared/SpaceIcon';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function LifeSpaceSidebarSection({ collapsed }: { collapsed: boolean }) {
  const spaces = useLifeSpaces();
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const toggleSpaceFilter = useUiStore((s) => s.toggleSpaceFilter);
  const clearSpaceFilters = useUiStore((s) => s.clearSpaceFilters);
  const setSpaceManagerOpen = useUiStore((s) => s.setSpaceManagerOpen);

  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1.5">
        {spaces.map((sp) => {
          const selected = activeSpaceIds.includes(sp.id);
          return (
            <Tooltip key={sp.id}>
              <TooltipTrigger asChild>
                <button
                  onClick={() => toggleSpaceFilter(sp.id)}
                  aria-label={`Filter by ${sp.name}`}
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] border transition-all cursor-pointer',
                    selected
                      ? 'border-[var(--ink-strong)] bg-[var(--surface)] shadow-[var(--shadow-xs)]'
                      : 'border-transparent hover:bg-[var(--surface)]/50',
                  )}
                >
                  <span className="h-3 w-3 rounded-full" style={{ backgroundColor: sp.color }} />
                </button>
              </TooltipTrigger>
              <TooltipContent side="right">{sp.name}</TooltipContent>
            </Tooltip>
          );
        })}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              onClick={() => setSpaceManagerOpen(true)}
              aria-label="Manage Life Spaces"
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-xs)] text-[var(--muted)] hover:bg-[var(--surface)]/60 hover:text-[var(--ink-strong)] cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">Manage Life Spaces</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between px-2.5 pb-1">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--muted)]">
          <Layers className="h-3 w-3" />
          Life Spaces
        </span>
        <button
          onClick={() => setSpaceManagerOpen(true)}
          aria-label="Manage Life Spaces"
          className="rounded p-1 text-[var(--muted)] hover:bg-[var(--surface)]/60 hover:text-[var(--ink-strong)] transition-colors cursor-pointer"
        >
          <Settings2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <button
        onClick={clearSpaceFilters}
        className={cn(
          'flex w-full items-center gap-2 rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
          activeSpaceIds.length === 0
            ? 'bg-[var(--surface)]/80 text-[var(--ink-strong)]'
            : 'text-[var(--muted)] hover:bg-[var(--surface)]/45 hover:text-[var(--ink-strong)]',
        )}
      >
        <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
        <span className="flex-1 text-left">All spaces</span>
      </button>

      {spaces.map((sp) => {
        const selected = activeSpaceIds.includes(sp.id);
        return (
          <button
            key={sp.id}
            onClick={() => toggleSpaceFilter(sp.id)}
            className={cn(
              'flex w-full items-center gap-2 rounded-[var(--radius-xs)] px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
              selected
                ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
                : 'text-[var(--muted)] border border-transparent hover:bg-[var(--surface)]/45 hover:text-[var(--ink-strong)]',
            )}
          >
            <SpaceIcon name={sp.icon} className="h-3.5 w-3.5 shrink-0" style={{ color: sp.color }} />
            <span className="flex-1 text-left truncate">{sp.name}</span>
            <span
              className="h-2 w-2 rounded-full shrink-0 transition-transform"
              style={{
                backgroundColor: sp.color,
                opacity: selected || activeSpaceIds.length === 0 ? 1 : 0.35,
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
