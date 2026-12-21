import { useEffect } from 'react';
import { Check, Maximize2, Minimize2, Pause, Play, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useFocusStore } from '@/stores/focusStore';
import { useUndoStore } from '@/stores/undoStore';
import { Button } from '@/components/ui/button';

function formatElapsed(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FocusTimerBar() {
  const {
    activeActivityId,
    activeTitle,
    elapsedSeconds,
    running,
    expanded,
    pause,
    resume,
    tick,
    cancel,
    finish,
    setExpanded,
  } = useFocusStore();
  const pushToast = useUndoStore((s) => s.pushToast);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [running, tick]);

  const handleFinish = async () => {
    const mins = await finish();
    pushToast({
      message: `Logged ${mins}m of focused time`,
      description: activeTitle,
      tone: 'success',
    });
  };

  return (
    <AnimatePresence>
      {activeActivityId && (
        expanded ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[var(--z-modal)] flex flex-col items-center justify-center bg-[color-mix(in_srgb,var(--bg)_96%,transparent)] backdrop-blur-md p-6"
          >
            <button
              onClick={() => setExpanded(false)}
              aria-label="Minimize focus view"
              className="absolute top-6 right-6 rounded-full p-2.5 text-[var(--muted)] hover:bg-[var(--surface-subtle)] cursor-pointer"
            >
              <Minimize2 className="h-5 w-5" />
            </button>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--accent-strong)]">
              {running ? 'Focusing' : 'Paused'}
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[var(--ink-strong)] text-center max-w-lg">
              {activeTitle}
            </h2>
            <p className="mt-8 font-display text-6xl sm:text-7xl font-extrabold tracking-tight text-[var(--ink-strong)] tabular-nums">
              {formatElapsed(elapsedSeconds)}
            </p>
            <p className="mt-3 text-sm text-[var(--muted)]">
              Actual time is recorded separately from your estimate.
            </p>
            <div className="mt-10 flex items-center gap-3">
              <Button
                variant="outline"
                size="lg"
                onClick={running ? pause : resume}
              >
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? 'Pause' : 'Resume'}
              </Button>
              <Button variant="primary" size="lg" onClick={() => void handleFinish()}>
                <Check className="h-4 w-4" />
                Finish & log time
              </Button>
              <Button variant="ghost" size="lg" onClick={cancel}>
                Cancel
              </Button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-5 right-4 z-[var(--z-floating)] flex items-center gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--ink-strong)] px-4 py-2 text-[var(--bg)] shadow-[var(--shadow-lg)]"
          >
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{
                backgroundColor: running ? '#98D2A4' : '#E0AD58',
              }}
            />
            <span className="max-w-[130px] sm:max-w-[180px] truncate text-xs font-medium">
              {activeTitle}
            </span>
            <span className="font-mono text-sm font-bold tabular-nums">
              {formatElapsed(elapsedSeconds)}
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={running ? pause : resume}
                aria-label={running ? 'Pause focus' : 'Resume focus'}
                className="rounded-full p-1.5 hover:bg-white/15 cursor-pointer"
              >
                {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <button
                onClick={() => void handleFinish()}
                aria-label="Finish and log focus session"
                className="rounded-full p-1.5 text-[#98D2A4] hover:bg-white/15 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setExpanded(true)}
                aria-label="Expand focus mode"
                className="rounded-full p-1.5 hover:bg-white/15 cursor-pointer"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={cancel}
                aria-label="Cancel focus timer"
                className="rounded-full p-1.5 opacity-70 hover:opacity-100 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )
      )}
    </AnimatePresence>
  );
}
