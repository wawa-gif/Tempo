import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  Inbox,
  LayoutGrid,
  LineChart,
  Plug,
  Plus,
  Repeat,
  Settings,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import { useActivities, useIncomingDeadlines, usePreferences } from '@/hooks/useLiveData';
import { db } from '@/services/database/db';
import type { NavSection } from '@/types/domain';
import { LifeSpaceSidebarSection } from '@/features/life-spaces/LifeSpaceSidebarSection';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export interface NavItemDef {
  id: NavSection;
  label: string;
  shortcut: string;
  group: 'plan' | 'organize' | 'space';
  icon: React.ComponentType<{ className?: string }>;
}

export const PRIMARY_NAV_ITEMS: NavItemDef[] = [
  { id: 'today', label: 'Today', shortcut: 'G T', group: 'plan', icon: Sun },
  { id: 'plan', label: 'Plan Week', shortcut: 'G W', group: 'plan', icon: LayoutGrid },
  { id: 'calendar', label: 'Calendar', shortcut: 'G C', group: 'plan', icon: CalendarDays },
  { id: 'inbox', label: 'Inbox', shortcut: 'G I', group: 'plan', icon: Inbox },
  { id: 'projects', label: 'Projects', shortcut: 'G P', group: 'organize', icon: FolderKanban },
  { id: 'academic', label: 'Academic', shortcut: 'G A', group: 'organize', icon: GraduationCap },
  { id: 'routines', label: 'Routines', shortcut: 'G R', group: 'organize', icon: Repeat },
  { id: 'insights', label: 'Insights', shortcut: 'G N', group: 'space', icon: LineChart },
  { id: 'connections', label: 'Connections', shortcut: 'G X', group: 'space', icon: Plug },
  { id: 'settings', label: 'Settings', shortcut: 'G S', group: 'space', icon: Settings },
];

const NAV_GROUPS: { id: NavItemDef['group']; label: string }[] = [
  { id: 'plan', label: 'Plan' },
  { id: 'organize', label: 'Organize' },
  { id: 'space', label: 'Space' },
];

export function DesktopSidebar() {
  const activeNav = useUiStore((s) => s.activeNav);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const openTutorial = useUiStore((s) => s.openTutorial);
  const preferences = usePreferences();
  const activities = useActivities();
  const incomingDeadlines = useIncomingDeadlines();
  const collapsed = preferences.sidebarCollapsed;

  const inboxCount = activities.filter(
    (a) =>
      a.schedulingType === 'unscheduled' &&
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.recurrenceRuleId,
  ).length;
  const pendingCount = incomingDeadlines.filter((i) => i.status === 'pending').length;

  const toggleCollapsed = async () => {
    await db.userPreferences.update('default', {
      sidebarCollapsed: !collapsed,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        'hidden md:flex shrink-0 flex-col border-r border-[var(--border)] bg-[var(--sidebar)] transition-[width] duration-200 ease-out h-dvh sticky top-0 z-[var(--z-sidebar)]',
        collapsed ? 'w-[var(--sidebar-collapsed-width)]' : 'w-[var(--sidebar-width)]',
      )}
    >
      {/* Brand header */}
      <div
        className={cn(
          'flex items-center h-[var(--topbar-height)] px-4 border-b border-[var(--border)]',
          collapsed ? 'justify-center px-2' : 'justify-between',
        )}
      >
        <button
          onClick={() => setActiveNav('today')}
          className="flex items-center gap-2.5 cursor-pointer group min-w-0"
          aria-label="Tempo home"
        >
          <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[color-mix(in_srgb,var(--accent)_45%,transparent)] bg-[var(--bg)] shadow-[var(--shadow-xs)] transition-transform group-hover:scale-105">
            <span className="font-display text-sm font-extrabold tracking-tighter text-[var(--ink-strong)]">
              T
            </span>
            <span
              className="absolute bottom-1.5 right-1.5 h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--accent)' }}
            />
          </div>
          {!collapsed && (
            <div className="flex flex-col text-left leading-none min-w-0">
              <span className="font-display text-[17px] font-extrabold tracking-tight text-[var(--ink-strong)]">
                Tempo
              </span>
              <span className="text-[10.5px] text-[var(--muted)] tracking-tight mt-0.5 truncate">
                Life, at your own pace
              </span>
            </div>
          )}
        </button>

        {!collapsed && (
          <button
            onClick={toggleCollapsed}
            aria-label="Collapse sidebar"
            className="rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink-strong)] transition-colors cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Quick Capture button */}
      <div className={cn('px-3 pt-3 pb-2', collapsed && 'px-2 flex justify-center')}>
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => openQuickCapture()}
                aria-label="Quick capture"
                className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] bg-[var(--accent)] text-[var(--accent-ink)] shadow-[var(--shadow-xs)] hover:brightness-95 transition-all cursor-pointer active:scale-95"
              >
                <Plus className="h-5 w-5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Quick Capture (Ctrl+K)</TooltipContent>
          </Tooltip>
        ) : (
          <button
            data-tour="quick-capture-btn"
            onClick={() => openQuickCapture()}
            className="group flex w-full items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] shadow-[var(--shadow-xs)] hover:brightness-95 transition-all cursor-pointer active:scale-[0.985]"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4 transition-transform group-hover:rotate-90" />
              Quick Capture
            </span>
            <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] tracking-tight opacity-85">
              ⌘K
            </kbd>
          </button>
        )}
      </div>

      {/* Main Nav */}
      <nav className="flex-1 overflow-y-auto tempo-scroll px-2.5 py-2 space-y-3">
        {NAV_GROUPS.map((group) => {
          const items = PRIMARY_NAV_ITEMS.filter((it) => it.group === group.id);
          return (
            <div key={group.id} className="space-y-0.5">
              {!collapsed && (
                <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]/80">
                  {group.label}
                </p>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                const navBtn = (
                  <button
                    key={item.id}
                    data-tour={item.id === 'academic' ? 'nav-academic' : undefined}
                    onClick={() => setActiveNav(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'relative flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-sm font-medium transition-colors cursor-pointer group',
                      collapsed && 'justify-center px-0 py-2',
                      isActive
                        ? 'text-[var(--ink-strong)]'
                        : 'text-[var(--muted)] hover:bg-[color-mix(in_srgb,var(--surface)_45%,transparent)] hover:text-[var(--ink-strong)]',
                    )}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="tempo-active-nav"
                        transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                        className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--surface)] shadow-[var(--shadow-xs)] border border-[var(--border)]"
                      />
                    )}
                    {isActive && !collapsed && (
                      <motion.span
                        layoutId="tempo-active-tick"
                        transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                        className="absolute left-0 top-1.5 bottom-1.5 w-[3.5px] rounded-r-full"
                        style={{ backgroundColor: 'var(--accent)' }}
                      />
                    )}
                    <Icon
                      className={cn(
                        'relative z-10 h-[17px] w-[17px] shrink-0 transition-transform',
                        isActive ? 'text-[var(--accent-strong)]' : 'group-hover:scale-105',
                      )}
                    />
                    {!collapsed && (
                      <span className="relative z-10 flex-1 text-left truncate">{item.label}</span>
                    )}
                    {!collapsed && item.id === 'inbox' && inboxCount > 0 && (
                      <span className="relative z-10 tabular-nums rounded-full bg-[var(--accent-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-strong)] leading-none">
                        {inboxCount}
                      </span>
                    )}
                    {!collapsed && item.id === 'connections' && pendingCount > 0 && (
                      <span className="relative z-10 tabular-nums rounded-full bg-[var(--warning-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--warning)] leading-none">
                        {pendingCount}
                      </span>
                    )}
                  </button>
                );

                return collapsed ? (
                  <Tooltip key={item.id}>
                    <TooltipTrigger asChild>{navBtn}</TooltipTrigger>
                    <TooltipContent side="right">
                      {item.label} ({item.shortcut})
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  navBtn
                );
              })}
            </div>
          );
        })}

        {/* Life Spaces Section */}
        <div className="pt-3 border-t border-[var(--border)]">
          <LifeSpaceSidebarSection collapsed={collapsed} />
        </div>
      </nav>

      {/* Persistent Guide & Tour footer + Expand toggle when collapsed */}
      <div className="border-t border-[var(--border)] p-2 flex flex-col gap-1">
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                onClick={() => openTutorial('tour', 0)}
                aria-label="Guide and tour"
                className="mx-auto rounded-[var(--radius-xs)] p-2 text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink-strong)] transition-colors cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right">Guide & Tour (?)</TooltipContent>
          </Tooltip>
        ) : (
          <button
            onClick={() => openTutorial('tour', 0)}
            className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium text-[var(--muted)] hover:bg-[color-mix(in_srgb,var(--surface)_50%,transparent)] hover:text-[var(--ink-strong)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 shrink-0" />
              Guide & Tour
            </span>
            <kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)]/60 px-1.5 py-0.5 font-mono text-[10px]">
              ?
            </kbd>
          </button>
        )}

        {collapsed && (
          <button
            onClick={toggleCollapsed}
            aria-label="Expand sidebar"
            className="mx-auto rounded-[var(--radius-xs)] p-2 text-[var(--muted)] hover:bg-[var(--accent-soft)] hover:text-[var(--ink-strong)] transition-colors cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </aside>
  );
}
