import { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AppShell } from '@/components/layout/AppShell';
import { ensureSeeded } from '@/services/database/seedDefaults';
import { useUiStore } from '@/stores/uiStore';
import { TodayPage } from '@/features/today/TodayPage';

// Route-level code splitting keeps the initial Today bundle lean
const PlanWeekPage = lazy(() =>
  import('@/features/plan/PlanWeekPage').then((m) => ({ default: m.PlanWeekPage })),
);
const CalendarPage = lazy(() =>
  import('@/features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage })),
);
const InboxPage = lazy(() =>
  import('@/features/inbox/InboxPage').then((m) => ({ default: m.InboxPage })),
);
const ProjectsPage = lazy(() =>
  import('@/features/projects/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
);
const AcademicHubPage = lazy(() =>
  import('@/features/academic/AcademicHubPage').then((m) => ({ default: m.AcademicHubPage })),
);
const RoutinesPage = lazy(() =>
  import('@/features/routines/RoutinesPage').then((m) => ({ default: m.RoutinesPage })),
);
const InsightsPage = lazy(() =>
  import('@/features/insights/InsightsPage').then((m) => ({ default: m.InsightsPage })),
);
const ConnectionsPage = lazy(() =>
  import('@/features/connections/ConnectionsPage').then((m) => ({ default: m.ConnectionsPage })),
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[50dvh] items-center justify-center text-xs text-[var(--muted)]">
      <div className="flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse" />
        <span>Loading view...</span>
      </div>
    </div>
  );
}

export function App() {
  const activeNav = useUiStore((s) => s.activeNav);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void ensureSeeded().then(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg)] text-[var(--muted)]">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)] animate-pulse" />
          <span className="font-display text-sm font-semibold tracking-tight text-[var(--ink-strong)]">
            Tempo
          </span>
        </div>
      </div>
    );
  }

  return (
    <AppShell>
      <AnimatePresence mode="wait">
        <motion.div
          key={activeNav}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
        >
          <Suspense fallback={<RouteFallback />}>
            {activeNav === 'today' && <TodayPage />}
            {activeNav === 'plan' && <PlanWeekPage />}
            {activeNav === 'calendar' && <CalendarPage />}
            {activeNav === 'inbox' && <InboxPage />}
            {activeNav === 'projects' && <ProjectsPage />}
            {activeNav === 'academic' && <AcademicHubPage />}
            {activeNav === 'routines' && <RoutinesPage />}
            {activeNav === 'insights' && <InsightsPage />}
            {activeNav === 'connections' && <ConnectionsPage />}
            {activeNav === 'settings' && <SettingsPage />}
          </Suspense>
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}
