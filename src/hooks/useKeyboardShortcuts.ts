import { useEffect, useRef } from 'react';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { toDateKey } from '@/lib/utils';

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select' ||
    target.isContentEditable ||
    target.closest('[role="dialog"]') !== null
  );
}

export function useKeyboardShortcuts() {
  const pendingGRef = useRef<number | null>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const ui = useUiStore.getState();

      // Quick Capture: Ctrl+K / Cmd+K (works even while typing)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (ui.quickCaptureOpen) {
          ui.closeQuickCapture();
        } else {
          ui.openQuickCapture();
        }
        return;
      }

      // Undo: Ctrl+Z / Cmd+Z (only when not focused in a text field)
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        if (!isTypingTarget(e.target)) {
          e.preventDefault();
          void useUndoStore.getState().triggerLastUndo();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (ui.quickCaptureOpen) {
          ui.closeQuickCapture();
        } else if (ui.quickCompleteOpen) {
          ui.closeQuickComplete();
        } else if (ui.tutorialOpen) {
          ui.closeTutorial();
        } else if (ui.findTimeOpen) {
          ui.closeFindTime();
        } else if (ui.inspector) {
          ui.closeInspector();
        }
        return;
      }

      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();

      // 'G' then section letter navigation
      if (pendingGRef.current && Date.now() - pendingGRef.current < 1200) {
        pendingGRef.current = null;
        if (key === 't') ui.setActiveNav('today');
        else if (key === 'w') ui.setActiveNav('plan');
        else if (key === 'c') ui.setActiveNav('calendar');
        else if (key === 'i') ui.setActiveNav('inbox');
        else if (key === 'p') ui.setActiveNav('projects');
        else if (key === 'a') ui.setActiveNav('academic');
        else if (key === 'r') ui.setActiveNav('routines');
        else if (key === 'n') ui.setActiveNav('insights');
        else if (key === 'x') ui.setActiveNav('connections');
        else if (key === 's') ui.setActiveNav('settings');
        else return;
        e.preventDefault();
        return;
      }

      if (key === 'g') {
        pendingGRef.current = Date.now();
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        if (ui.tutorialOpen && ui.tutorialMode === 'reference') {
          ui.closeTutorial();
        } else {
          ui.openTutorial('reference');
        }
        return;
      }

      if (key === 't' && ui.activeNav === 'calendar') {
        e.preventDefault();
        ui.setCalendarDateKey(toDateKey(new Date()));
      } else if (key === 'n') {
        e.preventDefault();
        ui.openQuickCapture();
      } else if (key === 'f' && ui.activeNav === 'calendar') {
        e.preventDefault();
        ui.openFindTime();
      }
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
}
