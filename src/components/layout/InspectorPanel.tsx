import { AnimatePresence, motion } from 'motion/react';
import { useUiStore } from '@/stores/uiStore';
import { useIsMobile } from '@/hooks/useMediaQuery';
import { ActivityInspector } from '@/features/activities/ActivityInspector';

export function InspectorPanel() {
  const inspector = useUiStore((s) => s.inspector);
  const closeInspector = useUiStore((s) => s.closeInspector);
  const isMobile = useIsMobile();

  return (
    <AnimatePresence>
      {inspector && inspector.kind === 'activity' && (
        isMobile ? (
          <div className="md:hidden fixed inset-0 z-[var(--z-inspector)] flex flex-col justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeInspector}
              className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 flex max-h-[88dvh] flex-col rounded-t-[24px] border-t border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] overflow-hidden"
            >
              <div className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-[var(--border-strong)] shrink-0" />
              <ActivityInspector
                activityId={inspector.id}
                sessionId={inspector.sessionId}
                recurrenceInstanceDate={inspector.recurrenceInstanceDate}
                onClose={closeInspector}
              />
            </motion.aside>
          </div>
        ) : (
          <motion.aside
            initial={{ x: '100%', opacity: 0.7 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.7 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            aria-label="Activity details"
            className="hidden md:flex shrink-0 flex-col w-[var(--inspector-width)] h-dvh sticky top-0 border-l border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-md)] z-[var(--z-inspector)] overflow-hidden"
          >
            <ActivityInspector
              activityId={inspector.id}
              sessionId={inspector.sessionId}
              recurrenceInstanceDate={inspector.recurrenceInstanceDate}
              onClose={closeInspector}
            />
          </motion.aside>
        )
      )}
    </AnimatePresence>
  );
}
