import { create } from 'zustand';
import { createId } from '@/lib/utils';

export interface ToastItem {
  id: string;
  message: string;
  description?: string;
  tone?: 'default' | 'success' | 'warning' | 'danger';
  undo?: () => Promise<void> | void;
  durationMs?: number;
}

interface UndoState {
  toasts: ToastItem[];
  lastUndo: (() => Promise<void> | void) | null;
  pushToast: (toast: Omit<ToastItem, 'id'>) => string;
  dismissToast: (id: string) => void;
  triggerLastUndo: () => Promise<void>;
}

export const useUndoStore = create<UndoState>((set, get) => ({
  toasts: [],
  lastUndo: null,
  pushToast: (toast) => {
    const id = createId('toast');
    const item: ToastItem = { id, durationMs: toast.undo ? 6500 : 3800, ...toast };
    set((s) => ({
      toasts: [...s.toasts.slice(-3), item],
      lastUndo: toast.undo ?? s.lastUndo,
    }));
    const ms = item.durationMs ?? 4000;
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, ms);
    }
    return id;
  },
  dismissToast: (id) =>
    set((s) => ({
      toasts: s.toasts.filter((t) => t.id !== id),
    })),
  triggerLastUndo: async () => {
    const undo = get().lastUndo;
    if (!undo) return;
    set({ lastUndo: null });
    await undo();
    get().pushToast({ message: 'Undone', tone: 'default', durationMs: 2200 });
  },
}));
