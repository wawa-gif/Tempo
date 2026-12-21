import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AppShell } from '@/components/layout/AppShell';
import { ensureSeeded } from '@/services/database/seedDefaults';
import { useUiStore } from '@/stores/uiStore';
import { TodayPage } from '@/features/today/TodayPage';
import { CalendarPage } from '@/features/calendar/CalendarPage';
import { InboxPage } from '@/features/inbox/InboxPage';
import { ProjectsPage } from '@/features/projects/ProjectsPage';
import { RoutinesPage } from '@/features/routines/RoutinesPage';
import { InsightsPage } from '@/features/insights/InsightsPage';
import { ConnectionsPage } from '@/features/connections/ConnectionsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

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
          {activeNav === 'today' && <TodayPage />}
          {activeNav === 'calendar' && <CalendarPage />}
          {activeNav === 'inbox' && <InboxPage />}
          {activeNav === 'projects' && <ProjectsPage />}
          {activeNav === 'routines' && <RoutinesPage />}
          {activeNav === 'insights' && <InsightsPage />}
          {activeNav === 'connections' && <ConnectionsPage />}
          {activeNav === 'settings' && <SettingsPage />}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}
