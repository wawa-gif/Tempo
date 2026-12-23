import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  format,
  subDays,
  subMonths,
  subWeeks,
  subYears,
} from 'date-fns';
import {
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Moon,
  Search,
  Sun,
} from 'lucide-react';
import { useUiStore } from '@/stores/uiStore';
import { usePreferences } from '@/hooks/useLiveData';
import { fromDateKey, toDateKey } from '@/lib/utils';
import type { CalendarViewMode } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const VIEW_TABS: { id: CalendarViewMode; label: string }[] = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'agenda', label: 'Agenda' },
  { id: 'availability', label: 'Availability' },
  { id: 'workload', label: 'Workload' },
];

export function CalendarToolbar() {
  const calendarView = useUiStore((s) => s.calendarView);
  const setCalendarView = useUiStore((s) => s.setCalendarView);
  const calendarDateKey = useUiStore((s) => s.calendarDateKey);
  const setCalendarDateKey = useUiStore((s) => s.setCalendarDateKey);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const openQuickComplete = useUiStore((s) => s.openQuickComplete);
  const inboxTrayOpen = useUiStore((s) => s.inboxTrayOpen);
  const setInboxTrayOpen = useUiStore((s) => s.setInboxTrayOpen);
  const collapseSleepingHours = useUiStore((s) => s.collapseSleepingHours);
  const setCollapseSleepingHours = useUiStore((s) => s.setCollapseSleepingHours);
  const preferences = usePreferences();

  const currentDate = fromDateKey(calendarDateKey);

  const stepDate = (dir: -1 | 1) => {
    let next = currentDate;
    if (calendarView === 'day') next = dir > 0 ? addDays(currentDate, 1) : subDays(currentDate, 1);
    else if (
      calendarView === 'week' ||
      calendarView === 'timeline' ||
      calendarView === 'availability' ||
      calendarView === 'workload'
    )
      next = dir > 0 ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1);
    else if (calendarView === 'month' || calendarView === 'agenda')
      next = dir > 0 ? addMonths(currentDate, 1) : subMonths(currentDate, 1);
    else if (calendarView === 'year')
      next = dir > 0 ? addYears(currentDate, 1) : subYears(currentDate, 1);
    setCalendarDateKey(toDateKey(next));
  };

  const titleLabel =
    calendarView === 'year'
      ? format(currentDate, 'yyyy')
      : calendarView === 'day'
        ? format(currentDate, 'EEEE, MMM d, yyyy')
        : format(currentDate, 'MMMM yyyy');

  const showGridControls = calendarView === 'day' || calendarView === 'week';

  return (
    <header className="sticky top-0 z-[var(--z-topbar)] border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_94%,transparent)] backdrop-blur-md px-4 md:px-6 py-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: date nav & editorial title */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="flex items-center rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] overflow-hidden">
            <button
              onClick={() => stepDate(-1)}
              aria-label="Previous period"
              className="p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-strong)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              onClick={() => setCalendarDateKey(toDateKey(new Date()))}
              className="border-x border-[var(--border)] px-2.5 py-1 text-xs font-semibold text-[var(--ink-strong)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              Today
            </button>
            <button
              onClick={() => stepDate(1)}
              aria-label="Next period"
              className="p-1.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] hover:text-[var(--ink-strong)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <h1 className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-[var(--ink-strong)] truncate">
            {titleLabel}
          </h1>
          <span className="hidden lg:inline-block text-[11px] font-medium text-[var(--muted)] border border-[var(--border)] rounded-full px-2 py-0.5 tabular-nums">
            {preferences.timeZone}
          </span>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5">
          {showGridControls && (
            <>
              <Button
                variant={collapseSleepingHours ? 'soft' : 'outline'}
                size="sm"
                onClick={() => setCollapseSleepingHours(!collapseSleepingHours)}
                title="Collapse inactive / sleeping hours"
                className="text-xs"
              >
                {collapseSleepingHours ? (
                  <Moon className="h-3.5 w-3.5" />
                ) : (
                  <Sun className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {collapseSleepingHours ? 'Quiet hrs folded' : 'All 24h'}
                </span>
              </Button>
              <Button
                variant={inboxTrayOpen ? 'soft' : 'outline'}
                size="sm"
                onClick={() => setInboxTrayOpen(!inboxTrayOpen)}
                className="hidden lg:inline-flex text-xs"
              >
                <Inbox className="h-3.5 w-3.5" />
                Inbox Tray
              </Button>
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => openQuickComplete('auto')}
            className="text-xs"
            title="Select and mark multiple completed dues at once"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
            <span className="hidden sm:inline">Quick Complete</span>
          </Button>
          <Button
            data-tour="calendar-find-time"
            variant="primary"
            size="sm"
            onClick={() => openFindTime()}
            className="text-xs"
          >
            <Search className="h-3.5 w-3.5" />
            Find Time
          </Button>
        </div>
      </div>

      {/* View switcher */}
      <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
        <div
          data-tour="calendar-views"
          role="tablist"
          aria-label="Calendar views"
          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-1"
        >
          {VIEW_TABS.map((tab) => {
            const active = calendarView === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setCalendarView(tab.id)}
                className={cn(
                  'whitespace-nowrap rounded-[var(--radius-xs)] px-2.5 py-1 text-xs font-medium transition-all cursor-pointer',
                  active
                    ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)] border border-[var(--border)]'
                    : 'border border-transparent text-[var(--muted)] hover:text-[var(--ink-strong)]',
                  (tab.id === 'availability' || tab.id === 'workload' || tab.id === 'timeline') &&
                    !active &&
                    'text-[var(--accent-strong)]',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
