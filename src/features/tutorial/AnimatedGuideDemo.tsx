import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Clock,
  Coffee,
  Download,
  Flag,
  Lock,
  MousePointerClick,
  Pause,
  Play,
  Shield,
  Sparkles,
} from 'lucide-react';
import { usePreferences } from '@/hooks/useLiveData';
import { cn } from '@/lib/utils';

interface DemoMeta {
  captions: [string, string, string, string];
  cursor: [
    { x: string; y: string; click?: boolean },
    { x: string; y: string; click?: boolean },
    { x: string; y: string; click?: boolean },
    { x: string; y: string; click?: boolean },
  ];
}

const DEMO_META: Record<string, DemoMeta> = {
  'daily-rhythm': {
    captions: [
      'Spot your open window right in NOW',
      'Click “What can I do?” and pick 30m · Medium',
      'Protect any open pocket as personal rest',
      'Close calmly with “I’m done for today”',
    ],
    cursor: [
      { x: '26%', y: '34%' },
      { x: '34%', y: '68%', click: true },
      { x: '76%', y: '44%', click: true },
      { x: '76%', y: '78%', click: true },
    ],
  },
  'quick-capture': {
    captions: [
      'Press Ctrl+K from anywhere in Tempo',
      'Type naturally — Tempo parses locally',
      'Review chips and tag a Life Space in one tap',
      'Press Enter — saved directly to Calendar',
    ],
    cursor: [
      { x: '22%', y: '22%', click: true },
      { x: '56%', y: '30%' },
      { x: '32%', y: '64%', click: true },
      { x: '80%', y: '78%', click: true },
    ],
  },
  'plan-week': {
    captions: [
      'Check Usable vs. Unscheduled in the ledger',
      'Grab a multi-hour task from “To plan”',
      'Place it onto open Wed & Fri pockets',
      'Split Plan books 2 linked sessions cleanly',
    ],
    cursor: [
      { x: '50%', y: '18%' },
      { x: '22%', y: '56%', click: true },
      { x: '62%', y: '58%', click: true },
      { x: '82%', y: '74%', click: true },
    ],
  },
  'calendar-availability': {
    captions: [
      'Overlapping events merge — zero double-counting',
      'Bright open windows show real free time',
      'Toggle Find Time → “Split across days”',
      'Balanced sessions slot into Tue & Thu',
    ],
    cursor: [
      { x: '25%', y: '44%' },
      { x: '62%', y: '32%' },
      { x: '68%', y: '66%', click: true },
      { x: '46%', y: '74%', click: true },
    ],
  },
  'activities-reschedule': {
    captions: [
      'One Activity links multiple Calendar sessions',
      'Complete Mon 2h — parent stays active',
      'Open Smart Reschedule on Wed 2h',
      'Slide cleanly to Thu — parent stays intact',
    ],
    cursor: [
      { x: '50%', y: '20%' },
      { x: '24%', y: '62%', click: true },
      { x: '54%', y: '62%', click: true },
      { x: '80%', y: '62%', click: true },
    ],
  },
  'projects-academic': {
    captions: [
      'Imported CS 301 deadline lands as a flag',
      'Click “Prep plan” on the assignment',
      'Adjust editable template steps & lengths',
      'Apply — 3 study blocks book before Friday',
    ],
    cursor: [
      { x: '28%', y: '26%' },
      { x: '78%', y: '28%', click: true },
      { x: '46%', y: '58%' },
      { x: '76%', y: '80%', click: true },
    ],
  },
  'connections-canvas': {
    captions: [
      'Paste an email, syllabus, or upload .ics',
      'Scanner extracts structured deadline rows',
      'Edit dates or review duplicates inline',
      'Connect — deadline flag shows source badge',
    ],
    cursor: [
      { x: '34%', y: '26%' },
      { x: '50%', y: '52%' },
      { x: '64%', y: '56%', click: true },
      { x: '78%', y: '78%', click: true },
    ],
  },
  'routines-settings': {
    captions: [
      'Track calm weekly dots — no streak guilt',
      'Preview & switch between 5 calm themes',
      'Set Quiet Hours for active-tab reminders',
      'Export JSON Backup (API keys stripped)',
    ],
    cursor: [
      { x: '28%', y: '34%', click: true },
      { x: '68%', y: '36%', click: true },
      { x: '32%', y: '72%' },
      { x: '76%', y: '74%', click: true },
    ],
  },
};

const DEFAULT_META = DEMO_META['daily-rhythm']!;

export function AnimatedGuideDemo({
  guideId,
  compact = false,
  activeBeat,
  onBeatChange,
}: {
  guideId: string;
  compact?: boolean;
  activeBeat?: number;
  onBeatChange?: (beat: number) => void;
}) {
  const preferences = usePreferences();
  const [internalBeat, setInternalBeat] = useState(0);
  const [playing, setPlaying] = useState(() => !preferences.reducedMotion);

  const meta = DEMO_META[guideId] ?? DEFAULT_META;
  const beat = activeBeat !== undefined ? Math.max(0, Math.min(3, activeBeat)) : internalBeat;

  const setBeat = (next: number) => {
    const clamped = ((next % 4) + 4) % 4;
    if (onBeatChange) onBeatChange(clamped);
    else setInternalBeat(clamped);
  };

  // Reset to beat 0 when switching guides
  useEffect(() => {
    if (onBeatChange) onBeatChange(0);
    else setInternalBeat(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guideId]);

  // Respect reduced motion preference dynamically
  useEffect(() => {
    if (preferences.reducedMotion) setPlaying(false);
  }, [preferences.reducedMotion]);

  // Auto-advance beats smoothly while playing
  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      if (onBeatChange) {
        onBeatChange((beat + 1) % 4);
      } else {
        setInternalBeat((b) => (b + 1) % 4);
      }
    }, 2800);
    return () => window.clearInterval(id);
  }, [playing, beat, onBeatChange]);

  const cursorTarget = meta.cursor[beat] ?? { x: '50%', y: '50%' };

  return (
    <div
      className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg)] overflow-hidden shadow-[var(--shadow-xs)]"
      aria-label="Interactive animated workflow demo"
    >
      {/* Mini control bar */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="inline-flex h-1.5 w-1.5 rounded-full bg-[var(--accent)] shrink-0" />
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-strong)] shrink-0">
            Interactive demo
          </span>
          <span className="hidden sm:inline text-[10.5px] text-[var(--muted)] truncate">
            · {meta.captions[beat]}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setBeat(idx)}
                aria-label={`Demo step ${idx + 1}`}
                className={cn(
                  'h-1.5 rounded-full transition-all cursor-pointer',
                  beat === idx
                    ? 'w-4 bg-[var(--accent)]'
                    : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--muted)]',
                )}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause demo' : 'Play demo'}
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-strong)] hover:border-[var(--accent)] cursor-pointer"
          >
            {playing ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
          </button>
        </div>
      </div>

      {/* Animated stage */}
      <div
        className={cn(
          'relative w-full overflow-hidden p-3 select-none',
          compact ? 'h-[158px]' : 'h-[228px]',
        )}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={`${guideId}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="relative h-full w-full"
          >
            {guideId === 'daily-rhythm' && <DailyRhythmScene beat={beat} compact={compact} />}
            {guideId === 'quick-capture' && <QuickCaptureScene beat={beat} compact={compact} />}
            {guideId === 'plan-week' && <PlanWeekScene beat={beat} compact={compact} />}
            {guideId === 'calendar-availability' && (
              <AvailabilityScene beat={beat} compact={compact} />
            )}
            {guideId === 'activities-reschedule' && (
              <ActivitiesScene beat={beat} compact={compact} />
            )}
            {guideId === 'projects-academic' && <AcademicScene beat={beat} compact={compact} />}
            {guideId === 'connections-canvas' && (
              <ConnectionsScene beat={beat} compact={compact} />
            )}
            {guideId === 'routines-settings' && <RoutinesScene beat={beat} compact={compact} />}
          </motion.div>
        </AnimatePresence>

        {/* Animated guided cursor */}
        {!preferences.reducedMotion && (
          <motion.div
            aria-hidden="true"
            animate={{
              left: cursorTarget.x,
              top: cursorTarget.y,
            }}
            transition={{ type: 'spring', stiffness: 200, damping: 24 }}
            className="pointer-events-none absolute z-20 -translate-x-1 -translate-y-1"
          >
            {cursorTarget.click && (
              <motion.span
                key={`ripple-${guideId}-${beat}`}
                initial={{ scale: 0.4, opacity: 0.75 }}
                animate={{ scale: 2.3, opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="absolute -inset-1.5 rounded-full border-2 border-[var(--accent)]"
              />
            )}
            <motion.div
              key={`click-${guideId}-${beat}`}
              animate={cursorTarget.click ? { scale: [1, 0.84, 1] } : { scale: 1 }}
              transition={{ duration: 0.35, delay: 0.25 }}
              className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--ink-strong)] text-[var(--bg)] shadow-[var(--shadow-md)] border border-[var(--surface)]"
            >
              <MousePointerClick className="h-3.5 w-3.5" />
            </motion.div>
          </motion.div>
        )}
      </div>

      {/* Caption strip visible on mobile / compact mode */}
      <div className="border-t border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)] flex items-center justify-between gap-2">
        <span className="truncate">
          <span className="font-bold text-[var(--accent-strong)] mr-1 tabular-nums">
            {beat + 1}/4
          </span>
          {meta.captions[beat]}
        </span>
      </div>
    </div>
  );
}

/* ---------- Scene 1: Daily Rhythm (Today) ---------- */
function DailyRhythmScene({ beat, compact }: { beat: number; compact: boolean }) {
  return (
    <div className={cn('grid grid-cols-12 h-full gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="col-span-7 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-2.5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="font-bold uppercase tracking-wider text-[9.5px] text-[var(--accent-strong)]">
              Now
            </span>
            <span className="text-[9.5px] font-semibold text-[var(--accent-strong)] tabular-nums">
              2h 15m open
            </span>
          </div>
          <div className="flex items-center gap-1.5 font-bold text-[var(--ink-strong)]">
            <Coffee className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
            Unscheduled window
          </div>
        </div>

        <div className="space-y-1.5">
          <motion.div
            animate={beat === 1 ? { scale: 1.03, borderColor: 'var(--accent)' } : { scale: 1 }}
            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-strong)] bg-[var(--accent-soft)] px-2 py-1 font-semibold text-[var(--accent-strong)]"
          >
            <Sparkles className="h-3 w-3" />
            What can I do right now?
          </motion.div>
          <AnimatePresence>
            {beat >= 1 && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center justify-between rounded-[var(--radius-xs)] border border-[var(--accent)]/40 bg-[var(--bg)] px-2 py-1"
              >
                <span className="font-semibold text-[var(--ink-strong)] truncate">
                  Review lecture notes
                </span>
                <span className="text-[9.5px] text-[var(--accent-strong)] font-semibold shrink-0 ml-1">
                  30m · Med
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="col-span-5 flex flex-col gap-2">
        <motion.div
          animate={
            beat >= 2
              ? { scale: 1.02 }
              : { scale: 1 }
          }
          className={cn(
            'flex-1 rounded-[var(--radius-sm)] border p-2 flex flex-col justify-between transition-colors duration-300',
            beat >= 2
              ? 'border-solid border-[var(--accent)]/60 bg-[var(--surface-subtle)]'
              : 'border-dashed border-[var(--border-strong)] bg-[var(--surface)]',
          )}
        >
          <span className="text-[9.5px] text-[var(--muted)] tabular-nums">3:30 – 4:30 PM</span>
          <div className="flex items-center justify-between gap-1">
            {beat >= 2 ? (
              <span className="inline-flex items-center gap-1 font-bold text-[var(--ink-strong)]">
                <Shield className="h-3 w-3 text-[var(--accent-strong)]" />
                Protected rest
              </span>
            ) : (
              <span className="font-semibold text-[var(--accent-strong)]">1h open · Protect</span>
            )}
          </div>
        </motion.div>

        <motion.div
          animate={{ scale: beat === 3 ? 1.03 : 1 }}
          className={cn(
            'rounded-[var(--radius-sm)] border px-2.5 py-2 font-semibold text-center transition-colors duration-300',
            beat === 3
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-strong)]',
          )}
        >
          {beat === 3 ? 'Carried forward ✓' : 'I’m done for today'}
        </motion.div>
      </div>
    </div>
  );
}

/* ---------- Scene 2: Quick Capture (Ctrl+K) ---------- */
function QuickCaptureScene({ beat, compact }: { beat: number; compact: boolean }) {
  const text =
    beat === 0
      ? ''
      : beat === 1
        ? 'Study algorithms tomorrow 2 PM for 2h'
        : 'Study algorithms tomorrow 2 PM for 2h';
  return (
    <div className={cn('h-full flex flex-col justify-between', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="flex items-center gap-2">
        <motion.kbd
          animate={beat === 0 ? { scale: [1, 0.9, 1.06, 1] } : { scale: 1 }}
          transition={{ duration: 0.45 }}
          className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--ink-strong)] shadow-[var(--shadow-xs)]"
        >
          Ctrl + K
        </motion.kbd>
        <div className="flex-1 rounded-[var(--radius-sm)] border-2 border-[var(--accent)] bg-[var(--surface)] px-2.5 py-1.5 font-medium text-[var(--ink-strong)] truncate">
          {text || <span className="text-[var(--muted)]">Type naturally...</span>}
          {beat === 1 && (
            <motion.span
              animate={{ opacity: [1, 0] }}
              transition={{ repeat: Infinity, duration: 0.6 }}
              className="inline-block ml-0.5 w-[2px] h-3 bg-[var(--accent)] align-middle"
            />
          )}
        </div>
      </div>

      <motion.div
        animate={{ opacity: beat >= 1 ? 1 : 0.45 }}
        className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-2 space-y-1.5"
      >
        <p className="font-bold text-[var(--ink-strong)]">
          {beat >= 1 ? 'Study algorithms' : 'Live parsed preview'}
        </p>
        <div className="flex flex-wrap gap-1">
          {beat >= 2 && (
            <>
              <motion.span
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-semibold tabular-nums"
              >
                Tomorrow · 2:00 PM
              </motion.span>
              <motion.span
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.08 }}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-semibold tabular-nums"
              >
                2h
              </motion.span>
              <motion.span
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.16 }}
                className="rounded-full bg-[var(--accent)] text-[var(--accent-ink)] px-2 py-0.5 font-semibold"
              >
                Academic ✓
              </motion.span>
            </>
          )}
        </div>
      </motion.div>

      <div className="flex items-center justify-end gap-2">
        <motion.div
          animate={{ scale: beat === 3 ? 1.04 : 1 }}
          className={cn(
            'inline-flex items-center gap-1 rounded-[var(--radius-xs)] border px-3 py-1 font-bold transition-colors duration-300',
            beat === 3
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-strong)]',
          )}
        >
          {beat === 3 ? (
            <>
              <Check className="h-3 w-3" /> Scheduled!
            </>
          ) : (
            'Add to Calendar'
          )}
        </motion.div>
      </div>
    </div>
  );
}

/* ---------- Scene 3: Plan My Week ---------- */
function PlanWeekScene({ beat, compact }: { beat: number; compact: boolean }) {
  return (
    <div className={cn('h-full flex flex-col gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      {/* Mini ledger */}
      <div className="grid grid-cols-3 gap-1.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-center tabular-nums">
        <div>
          <span className="text-[9px] text-[var(--muted)] block">Usable</span>
          <strong className="text-[var(--ink-strong)]">14h</strong>
        </div>
        <div>
          <span className="text-[9px] text-[var(--muted)] block">To plan</span>
          <strong className="text-[var(--warning)]">{beat >= 3 ? '8h' : '12h'}</strong>
        </div>
        <div>
          <span className="text-[9px] text-[var(--muted)] block">Buffer</span>
          <strong className="text-[var(--accent-strong)]">{beat >= 3 ? '6h' : '2h'}</strong>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-12 gap-2 min-h-0">
        {/* Left backlog */}
        <div className="col-span-5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1.5 space-y-1">
          <p className="text-[9px] font-bold uppercase text-[var(--muted)]">To plan</p>
          <motion.div
            animate={
              beat === 1
                ? { x: 14, y: -2, scale: 1.04, opacity: 1 }
                : beat >= 2
                  ? { x: 0, y: 0, opacity: 0.45, scale: 0.96 }
                  : { x: 0, y: 0, opacity: 1, scale: 1 }
            }
            className="rounded border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] px-1.5 py-1 font-semibold text-[var(--ink-strong)]"
          >
            Portfolio site · 4h
          </motion.div>
          <div className="rounded border border-[var(--border)] bg-[var(--bg)] px-1.5 py-1 text-[var(--muted)] truncate">
            Read chapter 5 · 1h
          </div>
        </div>

        {/* Right days */}
        <div className="col-span-7 grid grid-cols-2 gap-1.5">
          {(['Wed', 'Fri'] as const).map((day, i) => (
            <div
              key={day}
              className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1.5 flex flex-col gap-1"
            >
              <span className="text-[9.5px] font-bold text-[var(--ink-strong)]">{day}</span>
              <div className="h-4 rounded bg-[var(--surface-subtle)] px-1 flex items-center text-[9px] text-[var(--muted)]">
                Class
              </div>
              <motion.div
                animate={{ scale: beat >= 2 && (i === 0 || beat >= 3) ? 1.02 : 1 }}
                className={cn(
                  'flex-1 rounded border border-[var(--accent)] px-1.5 flex items-center font-semibold text-[var(--accent-strong)] transition-colors duration-300',
                  beat >= 2 && (i === 0 || beat >= 3)
                    ? 'border-solid bg-[var(--accent-soft)]'
                    : 'border-dashed bg-transparent',
                )}
              >
                {beat >= 2 ? (i === 0 ? 'Portfolio · 2h' : beat >= 3 ? 'Portfolio · 2h' : '+ Open') : '+ Open'}
              </motion.div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- Scene 4: Calendar Availability & Find Time ---------- */
function AvailabilityScene({ beat, compact }: { beat: number; compact: boolean }) {
  return (
    <div className={cn('h-full flex flex-col justify-between gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="grid grid-cols-3 gap-2 flex-1">
        {/* Merged overlapping column */}
        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1.5 flex flex-col gap-1">
          <span className="text-[9px] font-bold text-[var(--muted)]">Mon · Union</span>
          <div className="relative flex-1 rounded bg-[var(--bg)] overflow-hidden">
            <motion.div
              animate={beat >= 1 ? { left: '6%', right: '6%', width: '88%' } : { left: '4%', width: '50%' }}
              className="absolute top-1.5 h-6 rounded bg-[var(--accent)]/80 text-[8.5px] text-[var(--accent-ink)] font-bold flex items-center justify-center"
            >
              {beat >= 1 ? 'Merged' : 'Lab'}
            </motion.div>
            <motion.div
              animate={beat >= 1 ? { opacity: 0 } : { opacity: 1 }}
              className="absolute top-3.5 right-1 w-[46%] h-6 rounded bg-[var(--warning)]/80 text-[8.5px] text-white font-bold flex items-center justify-center"
            >
              Club
            </motion.div>
            <div className="absolute bottom-1 inset-x-1 text-[9px] font-semibold text-[var(--accent-strong)] text-center">
              Open 4h
            </div>
          </div>
        </div>

        {/* Tue */}
        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1.5 flex flex-col gap-1">
          <span className="text-[9px] font-bold text-[var(--muted)]">Tue</span>
          <motion.div
            animate={beat === 1 ? { scale: [1, 1.03, 1] } : {}}
            className={cn(
              'flex-1 rounded border flex items-center justify-center font-bold text-center px-1',
              beat >= 3
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                : 'border-dashed border-[var(--free-border)] bg-[var(--free-bg)] text-[var(--accent-strong)]',
            )}
          >
            {beat >= 3 ? 'Part 1 · 1h' : 'Open 2h'}
          </motion.div>
        </div>

        {/* Thu */}
        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-1.5 flex flex-col gap-1">
          <span className="text-[9px] font-bold text-[var(--muted)]">Thu</span>
          <div
            className={cn(
              'flex-1 rounded border flex items-center justify-center font-bold text-center px-1',
              beat >= 3
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                : 'border-dashed border-[var(--free-border)] bg-[var(--free-bg)] text-[var(--accent-strong)]',
            )}
          >
            {beat >= 3 ? 'Part 2 · 1h' : 'Open 2h'}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
        <span className="text-[var(--muted)] font-medium">Find Time mode:</span>
        <motion.span
          animate={beat === 2 ? { scale: 1.05 } : { scale: 1 }}
          className={cn(
            'rounded-full px-2 py-0.5 font-bold',
            beat >= 2
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'bg-[var(--surface-subtle)] text-[var(--ink-strong)]',
          )}
        >
          {beat >= 2 ? 'Split across days' : 'Single block'}
        </motion.span>
      </div>
    </div>
  );
}

/* ---------- Scene 5: Unified Activities & Smart Reschedule ---------- */
function ActivitiesScene({ beat, compact }: { beat: number; compact: boolean }) {
  return (
    <div className={cn('h-full flex flex-col justify-between items-center gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="w-full max-w-[240px] rounded-[var(--radius-sm)] border-2 border-[var(--accent)] bg-[var(--surface)] px-3 py-1.5 flex items-center justify-between">
        <span className="font-bold text-[var(--ink-strong)]">Finish Paper</span>
        <span className="text-[9.5px] font-semibold text-[var(--accent-strong)] tabular-nums">
          {beat >= 1 ? '2h / 4h' : '0h / 4h'}
        </span>
      </div>

      <div className="w-full grid grid-cols-3 gap-2 flex-1 items-center">
        <motion.div
          animate={beat >= 1 ? { opacity: 0.65 } : { opacity: 1 }}
          className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2 text-center space-y-0.5"
        >
          <p className="text-[9px] text-[var(--muted)]">Mon</p>
          <p className="font-bold text-[var(--ink-strong)]">2h</p>
          {beat >= 1 && (
            <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-[var(--accent-strong)]">
              <Check className="h-2.5 w-2.5" /> Done
            </span>
          )}
        </motion.div>

        <motion.div
          animate={beat === 3 ? { x: 40, opacity: 0.25 } : { x: 0, opacity: 1 }}
          transition={{ duration: 0.45 }}
          className="rounded-[var(--radius-xs)] border border-dashed border-[var(--accent)] bg-[var(--accent-soft)] p-2 text-center space-y-0.5"
        >
          <p className="text-[9px] text-[var(--muted)]">Wed</p>
          <p className="font-bold text-[var(--ink-strong)]">2h</p>
          {beat === 2 && (
            <span className="text-[9px] font-bold text-[var(--accent-strong)]">Reschedule</span>
          )}
        </motion.div>

        <motion.div
          animate={{ scale: beat === 3 ? 1.04 : 1 }}
          className={cn(
            'rounded-[var(--radius-xs)] border border-dashed p-2 text-center space-y-0.5 transition-colors duration-300',
            beat === 3
              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)]',
          )}
        >
          <p className="text-[9px] text-[var(--muted)]">Thu</p>
          <p className="font-bold text-[var(--accent-strong)]">{beat === 3 ? '2h moved' : 'Open'}</p>
          {beat === 3 && <p className="text-[8.5px] text-[var(--ink)]">Parent intact</p>}
        </motion.div>
      </div>
    </div>
  );
}

/* ---------- Scene 6: Projects & Academic Assignment Prep ---------- */
function AcademicScene({ beat, compact }: { beat: number; compact: boolean }) {
  return (
    <div className={cn('h-full flex flex-col justify-between gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="flex items-center justify-between rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--accent-ink)]">
            CS 301
          </span>
          <span className="font-bold text-[var(--ink-strong)] truncate">ML Project</span>
          <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-[var(--warning)] shrink-0">
            <Flag className="h-2.5 w-2.5" /> Fri
          </span>
        </div>
        <motion.span
          animate={beat === 1 ? { scale: 1.08 } : { scale: 1 }}
          className="rounded-[var(--radius-xs)] bg-[var(--accent-soft)] px-2 py-0.5 font-bold text-[var(--accent-strong)] shrink-0"
        >
          Prep plan
        </motion.span>
      </div>

      <AnimatePresence>
        {beat >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="grid grid-cols-3 gap-1.5"
          >
            {[
              { label: 'Dataset', dur: '2h', day: 'Mon' },
              { label: 'Model', dur: '3h', day: 'Wed' },
              { label: 'Tests', dur: '1h', day: 'Thu' },
            ].map((s, idx) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.1 }}
                className={cn(
                  'rounded-[var(--radius-xs)] border p-1.5 text-center',
                  beat === 3
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface)]',
                )}
              >
                <p className="font-bold text-[var(--ink-strong)]">{s.label}</p>
                <p className="text-[9.5px] text-[var(--muted)] tabular-nums">
                  {beat === 3 ? `${s.day} · ${s.dur}` : s.dur}
                </p>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-end">
        <span
          className={cn(
            'rounded-[var(--radius-xs)] px-2.5 py-1 font-bold',
            beat === 3
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-strong)]',
          )}
        >
          {beat === 3 ? '3 study sessions booked ✓' : 'Apply prep plan'}
        </span>
      </div>
    </div>
  );
}

/* ---------- Scene 7: Connections & Syllabus Scanner ---------- */
function ConnectionsScene({ beat, compact }: { beat: number; compact: boolean }) {
  return (
    <div className={cn('h-full flex flex-col justify-between gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--muted)] truncate">
        “CS 301 Lab Report due Friday at 11:59 PM”
      </div>

      <motion.div
        animate={{ opacity: beat >= 1 ? 1 : 0.35 }}
        className={cn(
          'rounded-[var(--radius-xs)] border p-2 flex items-center justify-between gap-2',
          beat === 2 ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50' : 'border-[var(--border)] bg-[var(--surface)]',
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="h-3.5 w-3.5 rounded bg-[var(--accent)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
            <Check className="h-2.5 w-2.5" />
          </span>
          <span className="font-bold text-[var(--ink-strong)] truncate">CS 301 Lab Report</span>
        </div>
        <span className="rounded border border-[var(--border-strong)] bg-[var(--bg)] px-1.5 py-0.5 tabular-nums font-semibold shrink-0">
          {beat >= 2 ? '2026-12-25' : 'Fri'}
        </span>
      </motion.div>

      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--warning)]">
          <Flag className="h-3 w-3" />
          {beat === 3 ? 'On Calendar · Canvas badge' : 'High confidence'}
        </span>
        <span
          className={cn(
            'rounded-[var(--radius-xs)] px-2.5 py-1 font-bold',
            beat === 3
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink-strong)]',
          )}
        >
          {beat === 3 ? 'Connected ✓' : 'Connect to Calendar'}
        </span>
      </div>
    </div>
  );
}

/* ---------- Scene 8: Routines, Themes & Backups ---------- */
function RoutinesScene({ beat, compact }: { beat: number; compact: boolean }) {
  const swatches = [
    { name: 'Matcha', color: '#728E6B', bg: '#F6F5ED' },
    { name: 'Midnight', color: '#6E9EF2', bg: '#18202E' },
    { name: 'Paper', color: '#B06D43', bg: '#FAF6EF' },
  ];
  const activeSwatch = beat >= 1 ? swatches[beat % swatches.length]! : swatches[0]!;

  return (
    <div className={cn('h-full flex flex-col justify-between gap-2', compact ? 'text-[10px]' : 'text-[11px]')}>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] p-2 space-y-1.5">
          <p className="font-bold text-[var(--ink-strong)]">Gym · 3×/wk</p>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2].map((d) => (
              <motion.span
                key={d}
                animate={{ scale: d === Math.min(2, beat) ? 1.15 : 1 }}
                className={cn(
                  'h-3.5 w-3.5 rounded-full border border-[var(--border-strong)] transition-colors duration-300',
                  d <= Math.min(2, beat) ? 'bg-[var(--accent)]' : 'bg-[var(--surface-subtle)]',
                )}
              />
            ))}
          </div>
          <p className="text-[9px] text-[var(--muted)]">No streak guilt</p>
        </div>

        <motion.div
          animate={{ scale: beat === 1 ? 1.03 : 1 }}
          className="rounded-[var(--radius-xs)] border border-[var(--border-strong)] p-2 flex flex-col justify-between transition-colors duration-300"
          style={{ backgroundColor: activeSwatch.bg }}
        >
          <span
            className="text-[9.5px] font-bold"
            style={{ color: activeSwatch.name === 'Midnight' ? '#E6ECF5' : '#354237' }}
          >
            {activeSwatch.name} theme
          </span>
          <div className="flex items-center gap-1.5">
            {swatches.map((s) => (
              <span
                key={s.name}
                className="h-3.5 w-3.5 rounded-full border border-white/60 shadow-sm"
                style={{ backgroundColor: s.color }}
              />
            ))}
          </div>
        </motion.div>
      </div>

      <div className="flex items-center justify-between rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5">
        <span className="inline-flex items-center gap-1 text-[var(--muted)]">
          <Clock className="h-3 w-3" /> Quiet hrs 22:00–07:00
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-0.5 font-bold',
            beat === 3
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'bg-[var(--surface-subtle)] text-[var(--ink-strong)]',
          )}
        >
          <Download className="h-3 w-3" />
          {beat === 3 ? 'Keys stripped ✓' : 'Export JSON'}
        </span>
      </div>
      {beat === 3 && (
        <span className="sr-only">
          <Lock className="h-3 w-3" /> Backup saved
        </span>
      )}
    </div>
  );
}
