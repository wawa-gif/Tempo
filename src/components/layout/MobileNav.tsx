import {
  CalendarDays,
  FolderKanban,
  GraduationCap,
  HelpCircle,
  Inbox,
  LayoutGrid,
  LineChart,
  MoreHorizontal,
  Plug,
  Plus,
  Repeat,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/uiStore';
import { useLifeSpaces } from '@/hooks/useLiveData';
import type { NavSection } from '@/types/domain';
import { SpaceIcon } from '@/components/shared/SpaceIcon';

const BOTTOM_ITEMS: {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'today', label: 'Today', icon: Sun },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
];

const MORE_ITEMS: {
  id: NavSection;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'plan', label: 'Plan Week', description: 'Unscheduled work beside capacity', icon: LayoutGrid },
  { id: 'academic', label: 'Academic Hub', description: 'Terms, courses & exam prep', icon: GraduationCap },
  { id: 'routines', label: 'Routines', description: 'Recurring & frequency habits', icon: Repeat },
  { id: 'insights', label: 'Insights', description: 'Time distribution & budgets', icon: LineChart },
  { id: 'connections', label: 'Connections', description: 'Sync Canvas, Gmail & ICS feeds', icon: Plug },
  { id: 'settings', label: 'Settings', description: 'Themes, hours, backup & data', icon: Settings },
];

export function MobileNav() {
  const activeNav = useUiStore((s) => s.activeNav);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const openTutorial = useUiStore((s) => s.openTutorial);
  const mobileMoreOpen = useUiStore((s) => s.mobileMoreOpen);
  const setMobileMoreOpen = useUiStore((s) => s.setMobileMoreOpen);
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const toggleSpaceFilter = useUiStore((s) => s.toggleSpaceFilter);
  const clearSpaceFilters = useUiStore((s) => s.clearSpaceFilters);
  const spaces = useLifeSpaces();

  const isMoreActive =
    activeNav === 'plan' ||
    activeNav === 'academic' ||
    activeNav === 'routines' ||
    activeNav === 'insights' ||
    activeNav === 'connections' ||
    activeNav === 'settings';

  return (
    <>
      {/* Floating Quick Capture FAB */}
      <button
        onClick={() => openQuickCapture()}
        aria-label="Quick capture"
        className="md:hidden fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[var(--z-floating)] flex h-13 w-13 items-center justify-center rounded-full bg-[var(--ink-strong)] text-[var(--bg)] shadow-[var(--shadow-lg)] active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="h-6 w-6" />
      </button>

      {/* Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-[var(--z-sidebar)] border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--sidebar)_94%,transparent)] backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-15">
          {BOTTOM_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveNav(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors',
                  active ? 'text-[var(--accent-strong)]' : 'text-[var(--muted)]',
                )}
              >
                {active && (
                  <span
                    className="absolute top-0 h-[2.5px] w-8 rounded-b-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
                <Icon className="h-[19px] w-[19px]" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            onClick={() => setMobileMoreOpen(true)}
            className={cn(
              'relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium cursor-pointer transition-colors',
              isMoreActive ? 'text-[var(--accent-strong)]' : 'text-[var(--muted)]',
            )}
          >
            {isMoreActive && (
              <span
                className="absolute top-0 h-[2.5px] w-8 rounded-b-full"
                style={{ backgroundColor: 'var(--accent)' }}
              />
            )}
            <MoreHorizontal className="h-[19px] w-[19px]" />
            <span>More</span>
          </button>
        </div>
      </nav>

      {/* More bottom sheet */}
      <AnimatePresence>
        {mobileMoreOpen && (
          <div className="md:hidden fixed inset-0 z-[var(--z-modal)] flex flex-col justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMoreOpen(false)}
              className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="relative rounded-t-[24px] border-t border-[var(--border-strong)] bg-[var(--surface)] px-5 pt-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[var(--shadow-lg)] max-h-[80dvh] overflow-y-auto"
            >
              <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]" />
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-base font-bold text-[var(--ink-strong)]">
                  Explore Tempo
                </h2>
                <button
                  onClick={() => setMobileMoreOpen(false)}
                  aria-label="Close menu"
                  className="rounded-full p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="space-y-1.5">
                {MORE_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => setActiveNav(item.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-[var(--radius-md)] border px-3.5 py-3 text-left transition-colors cursor-pointer',
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink-strong)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--ink)]',
                      )}
                    >
                      <Icon className="h-5 w-5 text-[var(--accent-strong)] shrink-0" />
                      <div>
                        <p className="text-sm font-semibold">{item.label}</p>
                        <p className="text-xs text-[var(--muted)]">{item.description}</p>
                      </div>
                    </button>
                  );
                })}
                <button
                  onClick={() => openTutorial('tour', 0)}
                  className="flex w-full items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-3 text-left text-[var(--ink)] transition-colors cursor-pointer"
                >
                  <HelpCircle className="h-5 w-5 text-[var(--accent-strong)] shrink-0" />
                  <div>
                    <p className="text-sm font-semibold">Guide & Tour</p>
                    <p className="text-xs text-[var(--muted)]">Interactive walkthrough & shortcuts</p>
                  </div>
                </button>
              </div>

              <div className="mt-5 pt-4 border-t border-[var(--border)]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    Life Spaces Filter
                  </span>
                  {activeSpaceIds.length > 0 && (
                    <button
                      onClick={clearSpaceFilters}
                      className="text-xs font-medium text-[var(--accent-strong)] cursor-pointer"
                    >
                      Show all
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {spaces.map((sp) => {
                    const selected = activeSpaceIds.includes(sp.id);
                    return (
                      <button
                        key={sp.id}
                        onClick={() => toggleSpaceFilter(sp.id)}
                        className={cn(
                          'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                          selected
                            ? 'border-transparent text-white'
                            : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)]',
                        )}
                        style={selected ? { backgroundColor: sp.color } : undefined}
                      >
                        <SpaceIcon name={sp.icon} className="h-3.5 w-3.5" />
                        <span>{sp.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
