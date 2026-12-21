import { create } from 'zustand';
import { db } from '@/services/database/db';
import { createId } from '@/lib/utils';

interface FocusState {
  activeActivityId: string | null;
  activeSessionId: string | null;
  activeTitle: string;
  startedAt: string | null;
  elapsedSeconds: number;
  running: boolean;
  expanded: boolean;

  start: (activityId: string, title: string, sessionId?: string) => void;
  pause: () => void;
  resume: () => void;
  tick: () => void;
  setExpanded: (expanded: boolean) => void;
  cancel: () => void;
  finish: () => Promise<number>;
}

export const useFocusStore = create<FocusState>((set, get) => ({
  activeActivityId: null,
  activeSessionId: null,
  activeTitle: '',
  startedAt: null,
  elapsedSeconds: 0,
  running: false,
  expanded: false,

  start: (activityId, title, sessionId) =>
    set({
      activeActivityId: activityId,
      activeSessionId: sessionId ?? null,
      activeTitle: title,
      startedAt: new Date().toISOString(),
      elapsedSeconds: 0,
      running: true,
      expanded: false,
    }),
  pause: () => set({ running: false }),
  resume: () => set({ running: true }),
  tick: () => {
    if (!get().running) return;
    set((s) => ({ elapsedSeconds: s.elapsedSeconds + 1 }));
  },
  setExpanded: (expanded) => set({ expanded }),
  cancel: () =>
    set({
      activeActivityId: null,
      activeSessionId: null,
      activeTitle: '',
      startedAt: null,
      elapsedSeconds: 0,
      running: false,
      expanded: false,
    }),
  finish: async () => {
    const state = get();
    if (!state.activeActivityId || !state.startedAt) return 0;
    const durationMinutes = Math.max(1, Math.round(state.elapsedSeconds / 60));
    const endedAt = new Date().toISOString();

    await db.transaction('rw', db.focusSessions, db.activities, db.scheduledSessions, async () => {
      await db.focusSessions.put({
        id: createId('focus'),
        activityId: state.activeActivityId!,
        sessionId: state.activeSessionId ?? undefined,
        startedAt: state.startedAt!,
        endedAt,
        durationMinutes,
        completed: true,
      });

      const act = await db.activities.get(state.activeActivityId!);
      if (act) {
        await db.activities.update(act.id, {
          actualDuration: (act.actualDuration ?? 0) + durationMinutes,
          updatedAt: endedAt,
        });
      }
      if (state.activeSessionId) {
        const sess = await db.scheduledSessions.get(state.activeSessionId);
        if (sess) {
          await db.scheduledSessions.update(sess.id, {
            actualDuration: (sess.actualDuration ?? 0) + durationMinutes,
            updatedAt: endedAt,
          });
        }
      }
    });

    get().cancel();
    return durationMinutes;
  },
}));
