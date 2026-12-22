import { useEffect } from 'react';
import { db } from '@/services/database/db';
import { useUndoStore } from '@/stores/undoStore';
import {
  computeDueReminders,
  deliverReminders,
} from '@/services/notifications/reminderService';

/**
 * Foreground-only reminder scheduler mounted inside AppShell.
 * Uses deduplication table `db.deliveredReminders` so reminders never spam repeatedly.
 * Does NOT claim background push delivery while the browser tab is closed.
 */
export function ReminderHost() {
  const pushToast = useUndoStore((s) => s.pushToast);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      if (cancelled) return;
      const prefs = await db.userPreferences.get('default');
      if (!prefs?.reminders?.enabled) return;
      const [activities, sessions, delivered] = await Promise.all([
        db.activities.toArray(),
        db.scheduledSessions.toArray(),
        db.deliveredReminders.toArray(),
      ]);
      const deliveredKeys = new Set(delivered.map((d) => d.targetKey));
      const due = computeDueReminders({
        activities,
        sessions,
        reminders: prefs.reminders,
        deliveredKeys,
      });
      if (due.length > 0) {
        await deliverReminders(due.slice(0, 3), prefs, (c) => {
          pushToast({
            message: c.title,
            description: c.body,
            tone: c.kind === 'deadline' ? 'warning' : 'default',
          });
        });
      }
    };

    const initial = window.setTimeout(() => void check(), 6000);
    const interval = window.setInterval(() => void check(), 60_000);
    return () => {
      cancelled = true;
      window.clearTimeout(initial);
      window.clearInterval(interval);
    };
  }, [pushToast]);

  return null;
}
