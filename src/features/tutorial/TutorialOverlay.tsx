import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  Compass,
  GraduationCap,
  Inbox,
  Keyboard,
  LayoutGrid,
  Lightbulb,
  Plug,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { useActivities } from '@/hooks/useLiveData';
import { db } from '@/services/database/db';
import { loadSampleStudentData } from '@/services/database/sampleData';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { SchedulingBadge } from '@/components/shared/SharedComponents';
import {
  ESSENTIAL_GUIDES,
  KEYBOARD_SHORTCUTS,
  SCHEDULING_LEGEND,
  TUTORIAL_STEPS,
  type EssentialGuide,
} from './tutorialSteps';
import { AnimatedGuideDemo } from './AnimatedGuideDemo';
import { TourSpotlight } from './TourSpotlight';

const GUIDE_ICONS: Record<EssentialGuide['icon'], React.ComponentType<{ className?: string }>> = {
  sun: Sun,
  sparkles: Sparkles,
  layout: LayoutGrid,
  calendar: CalendarDays,
  inbox: Inbox,
  graduation: GraduationCap,
  plug: Plug,
  settings: Settings,
};

export function TutorialOverlay() {
  const open = useUiStore((s) => s.tutorialOpen);
  const mode = useUiStore((s) => s.tutorialMode);
  const stepIndex = useUiStore((s) => s.tutorialStep);
  const closeTutorial = useUiStore((s) => s.closeTutorial);
  const setTutorialStep = useUiStore((s) => s.setTutorialStep);
  const setTutorialMode = useUiStore((s) => s.setTutorialMode);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const setCalendarView = useUiStore((s) => s.setCalendarView);
  const openQuickCapture = useUiStore((s) => s.openQuickCapture);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const pushToast = useUndoStore((s) => s.pushToast);
  const activities = useActivities();

  const [selectedGuideId, setSelectedGuideId] = useState<string>(ESSENTIAL_GUIDES[0]!.id);
  const [guideBeat, setGuideBeat] = useState<number>(0);

  const clampedIdx = Math.max(0, Math.min(TUTORIAL_STEPS.length - 1, stepIndex));
  const step = TUTORIAL_STEPS[clampedIdx]!;
  const isLast = clampedIdx === TUTORIAL_STEPS.length - 1;
  const progressPct = Math.round(((clampedIdx + 1) / TUTORIAL_STEPS.length) * 100);
  const activeGuide =
    ESSENTIAL_GUIDES.find((g) => g.id === selectedGuideId) ?? ESSENTIAL_GUIDES[0]!;

  // Navigate the live workspace to match the current tutorial step
  useEffect(() => {
    if (!open || mode !== 'tour') return;
    setActiveNav(step.nav);
    if (step.calendarView) {
      setCalendarView(step.calendarView);
    }
  }, [open, mode, step.nav, step.calendarView, setActiveNav, setCalendarView]);

  // ArrowLeft / ArrowRight step navigation when tour card is open
  useEffect(() => {
    if (!open || mode !== 'tour') return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.key === 'ArrowRight' && !isLast) {
        e.preventDefault();
        setTutorialStep(clampedIdx + 1);
      } else if (e.key === 'ArrowLeft' && clampedIdx > 0) {
        e.preventDefault();
        setTutorialStep(clampedIdx - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, mode, clampedIdx, isLast, setTutorialStep]);

  const markCompletedAndClose = async (completedMessage?: string) => {
    await db.userPreferences.update('default', {
      tutorialCompleted: true,
      updatedAt: new Date().toISOString(),
    });
    closeTutorial();
    if (completedMessage) {
      pushToast({ message: completedMessage, tone: 'success' });
    }
  };

  const handleGuideTryAction = (guide: EssentialGuide) => {
    closeTutorial();
    if (guide.tryAction.nav) {
      setActiveNav(guide.tryAction.nav);
    }
    if (guide.tryAction.calendarView) {
      setCalendarView(guide.tryAction.calendarView);
    }
    if (guide.tryAction.openModal === 'quick_capture') {
      openQuickCapture();
    } else if (guide.tryAction.openModal === 'find_time') {
      openFindTime();
    }
  };

  return (
    <>
      <TourSpotlight
        selector={step.spotlightSelector}
        label={step.spotlightLabel}
        active={open && mode === 'tour'}
      />
      <AnimatePresence>
      {open &&
        (mode === 'tour' ? (
          <motion.aside
            key="tempo-tour-card"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 32 }}
            aria-label="Tempo interactive tour"
            className="fixed z-[var(--z-floating)] left-3 right-3 bottom-[calc(4.6rem+env(safe-area-inset-bottom))] md:left-auto md:right-5 md:bottom-5 md:w-[420px] max-h-[78dvh] flex flex-col rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] overflow-hidden"
          >
            {/* Header & mode switch */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
              <div className="flex items-center gap-0.5 rounded-[var(--radius-xs)] bg-[var(--bg)] border border-[var(--border)] p-0.5 text-[11px]">
                <button
                  onClick={() => setTutorialMode('tour')}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--surface)] px-2 py-0.5 font-semibold text-[var(--ink-strong)] shadow-[var(--shadow-xs)] cursor-pointer"
                >
                  <Compass className="h-3 w-3 text-[var(--accent-strong)]" />
                  Tour
                </button>
                <button
                  onClick={() => setTutorialMode('guides')}
                  className="inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  <BookOpen className="h-3 w-3" />
                  How-To
                </button>
                <button
                  onClick={() => setTutorialMode('reference')}
                  className="inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  <Keyboard className="h-3 w-3" />
                  Shortcuts
                </button>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-semibold text-[var(--muted)] tabular-nums">
                  {clampedIdx + 1} / {TUTORIAL_STEPS.length}
                </span>
                <button
                  onClick={() => void markCompletedAndClose()}
                  aria-label="Close tutorial"
                  className="rounded-[var(--radius-xs)] p-1 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <Progress value={progressPct} className="h-1 rounded-none border-0" />

            {/* Step Body */}
            <div className="flex-1 overflow-y-auto tempo-scroll p-4 space-y-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-3"
                >
                  <div className="space-y-1">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-strong)]">
                      {step.eyebrow}
                    </p>
                    <h2 className="font-display text-lg font-extrabold tracking-tight text-[var(--ink-strong)] leading-snug">
                      {step.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-[var(--muted)]">
                      {step.description}
                    </p>
                  </div>

                  {/* Compact animated workflow demo */}
                  <AnimatedGuideDemo guideId={step.demoGuideId} compact />

                  {/* Concrete numbered How to operate steps */}
                  <div className="space-y-1.5">
                    <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--ink-strong)]">
                      How to operate
                    </p>
                    <ol className="space-y-1.5">
                      {step.howToOperate.map((item, i) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 rounded-[var(--radius-xs)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-[11.5px] leading-snug text-[var(--ink)]"
                        >
                          <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[10px] font-bold text-[var(--accent-strong)] tabular-nums">
                            {i + 1}
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Compact scheduling legend on the Calendar Visuals step */}
                  {step.id === 'calendar-visuals' && (
                    <div className="flex flex-wrap gap-1.5">
                      <SchedulingBadge type="fixed" />
                      <SchedulingBadge type="flexible" />
                      <SchedulingBadge type="tentative" />
                      <SchedulingBadge type="deadline" />
                    </div>
                  )}

                  {step.proTip && (
                    <div className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-[var(--free-border)] bg-[var(--free-bg)] px-2.5 py-2 text-[11px] leading-snug text-[var(--ink)]">
                      <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[var(--accent-strong)]" />
                      <span>{step.proTip}</span>
                    </div>
                  )}

                  {/* Contextual interactive CTA */}
                  {step.actionKind === 'sample_week' && activities.length === 0 && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="w-full"
                      onClick={async () => {
                        await loadSampleStudentData(new Date());
                        pushToast({ message: 'Loaded sample student week', tone: 'success' });
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Load sample student week to explore
                    </Button>
                  )}
                  {step.actionKind === 'quick_capture' && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="w-full"
                      onClick={() => openQuickCapture()}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      Try Quick Capture (Ctrl+K)
                    </Button>
                  )}
                  {step.actionKind === 'find_time' && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="w-full"
                      onClick={() => openFindTime()}
                    >
                      <Search className="h-3.5 w-3.5" />
                      Try Find Time
                    </Button>
                  )}
                  {step.actionKind === 'open_plan_week' && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="w-full"
                      onClick={() => setActiveNav('plan')}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      Open Plan My Week
                    </Button>
                  )}
                  {step.actionKind === 'open_academic' && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="w-full"
                      onClick={() => setActiveNav('academic')}
                    >
                      <GraduationCap className="h-3.5 w-3.5" />
                      Open Academic Hub
                    </Button>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Footer navigation */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--surface-subtle)] px-4 py-2.5">
              <div className="flex items-center gap-1">
                {TUTORIAL_STEPS.map((s, idx) => (
                  <button
                    key={s.id}
                    onClick={() => setTutorialStep(idx)}
                    aria-label={`Go to step ${idx + 1}: ${s.title}`}
                    className={cn(
                      'h-1.5 rounded-full transition-all cursor-pointer',
                      idx === clampedIdx
                        ? 'w-4 bg-[var(--accent)]'
                        : 'w-1.5 bg-[var(--border-strong)] hover:bg-[var(--muted)]',
                    )}
                  />
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {clampedIdx === 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => void markCompletedAndClose()}
                  >
                    Skip
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => setTutorialStep(clampedIdx - 1)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back
                  </Button>
                )}

                {isLast ? (
                  <Button
                    variant="primary"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() =>
                      void markCompletedAndClose('Tour complete — enjoy Tempo at your own pace!')
                    }
                  >
                    <Check className="h-3.5 w-3.5" />
                    Finish
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => setTutorialStep(clampedIdx + 1)}
                  >
                    Next
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </motion.aside>
        ) : (
          <div
            key="tempo-reference-modal"
            className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-3 sm:p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeTutorial}
              className="absolute inset-0 bg-black/30 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Tempo guide and keyboard shortcuts"
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className={cn(
                'relative z-10 flex w-full max-h-[88dvh] flex-col rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-lg)] overflow-hidden',
                mode === 'guides' ? 'max-w-4xl' : 'max-w-3xl',
              )}
            >
              {/* Modal Header */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-[var(--border)] bg-[var(--surface-subtle)] px-4 sm:px-5 py-3">
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="h-4 w-4 text-[var(--accent-strong)] shrink-0" />
                    <h2 className="font-display text-sm sm:text-base font-bold text-[var(--ink-strong)] truncate">
                      Tempo Guide & Shortcuts
                    </h2>
                  </div>
                  <button
                    onClick={closeTutorial}
                    aria-label="Close guide"
                    className="sm:hidden rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                  <div className="inline-flex items-center gap-0.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--bg)] p-0.5 text-[11px] shrink-0">
                    <button
                      onClick={() => setTutorialMode('guides')}
                      className={cn(
                        'rounded-[4px] px-2.5 py-1 font-semibold transition-all cursor-pointer whitespace-nowrap',
                        mode === 'guides'
                          ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
                      )}
                    >
                      How-To Guides
                    </button>
                    <button
                      onClick={() => setTutorialMode('reference')}
                      className={cn(
                        'rounded-[4px] px-2.5 py-1 font-semibold transition-all cursor-pointer whitespace-nowrap',
                        mode === 'reference'
                          ? 'bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                          : 'text-[var(--muted)] hover:text-[var(--ink-strong)]',
                      )}
                    >
                      Shortcuts & Legend
                    </button>
                  </div>

                  <Button
                    variant="soft"
                    size="sm"
                    className="h-7 text-xs shrink-0"
                    onClick={() => {
                      setTutorialStep(0);
                      setTutorialMode('tour');
                    }}
                  >
                    <Compass className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Start 7-step tour</span>
                    <span className="sm:hidden">Tour</span>
                  </Button>
                  <button
                    onClick={closeTutorial}
                    aria-label="Close guide"
                    className="hidden sm:inline-flex rounded-[var(--radius-xs)] p-1.5 text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--ink-strong)] cursor-pointer shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {mode === 'guides' ? (
                <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
                  {/* Left Topic Rail (desktop) / Horizontal pill strip (mobile) */}
                  <nav
                    aria-label="Essential guides"
                    className="shrink-0 md:w-64 border-b md:border-b-0 md:border-r border-[var(--border)] bg-[var(--surface-subtle)]/55 overflow-x-auto md:overflow-y-auto tempo-scroll no-scrollbar p-2.5 md:p-3 flex md:flex-col gap-1.5"
                  >
                    {ESSENTIAL_GUIDES.map((g) => {
                      const Icon = GUIDE_ICONS[g.icon];
                      const active = g.id === activeGuide.id;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setSelectedGuideId(g.id)}
                          className={cn(
                            'flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left transition-all cursor-pointer shrink-0 md:w-full border',
                            active
                              ? 'border-[var(--accent)]/40 bg-[var(--surface)] text-[var(--ink-strong)] shadow-[var(--shadow-xs)]'
                              : 'border-transparent text-[var(--muted)] hover:bg-[var(--surface)]/70 hover:text-[var(--ink-strong)]',
                          )}
                        >
                          <Icon
                            className={cn(
                              'h-4 w-4 shrink-0',
                              active ? 'text-[var(--accent-strong)]' : 'text-[var(--muted)]',
                            )}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate whitespace-nowrap">
                              {g.title}
                            </p>
                            <p className="hidden md:block text-[10.5px] text-[var(--muted)] truncate">
                              {g.subtitle}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </nav>

                  {/* Right Detail Pane */}
                  <div className="flex-1 min-w-0 overflow-y-auto tempo-scroll p-4 sm:p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <h3 className="font-display text-xl font-extrabold tracking-tight text-[var(--ink-strong)]">
                          {activeGuide.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-[var(--muted)]">
                          {activeGuide.subtitle}
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleGuideTryAction(activeGuide)}
                        className="shrink-0"
                      >
                        Go there & try it
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <div className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs text-[var(--ink)]">
                      <span className="font-semibold text-[var(--accent-strong)] uppercase tracking-wider text-[10.5px] mr-2">
                        When to use
                      </span>
                      {activeGuide.whenToUse}
                    </div>

                    {/* Interactive looping animated demo synced to walkthrough steps */}
                    <AnimatedGuideDemo
                      guideId={activeGuide.id}
                      activeBeat={guideBeat}
                      onBeatChange={setGuideBeat}
                    />

                    <div className="space-y-2.5">
                      <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                        Step-by-step walkthrough
                      </h4>
                      <ol className="space-y-2.5">
                        {activeGuide.steps.map((s, idx) => {
                          const linkedBeat = Math.min(3, idx);
                          const isBeatActive = guideBeat === linkedBeat && idx < 4;
                          return (
                            <li
                              key={s.action}
                              onClick={() => setGuideBeat(linkedBeat)}
                              className={cn(
                                'flex items-start gap-3 rounded-[var(--radius-md)] border p-3 cursor-pointer transition-colors',
                                isBeatActive
                                  ? 'border-[var(--accent)]/55 bg-[var(--accent-soft)]/30'
                                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]',
                              )}
                            >
                              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[11px] font-bold text-[var(--accent-ink)] tabular-nums">
                                {idx + 1}
                              </span>
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-xs sm:text-sm font-bold text-[var(--ink-strong)]">
                                  {s.action}
                                </p>
                                <p className="text-xs leading-relaxed text-[var(--muted)]">
                                  {s.detail}
                                </p>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    </div>

                    {activeGuide.examples && activeGuide.examples.length > 0 && (
                      <div className="space-y-2">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                          Syntax examples
                        </h4>
                        <div className="rounded-[var(--radius-md)] border border-[var(--border)] overflow-hidden divide-y divide-[var(--border)] text-xs">
                          {activeGuide.examples.map((ex) => (
                            <div
                              key={ex.input}
                              className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-3 py-2 bg-[var(--surface)]"
                            >
                              <span className="font-medium text-[var(--ink-strong)]">
                                “{ex.input}”
                              </span>
                              <span className="text-[11px] font-semibold text-[var(--accent-strong)] shrink-0">
                                → {ex.result}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rounded-[var(--radius-md)] border border-[var(--free-border)] bg-[var(--free-bg)] p-3.5 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-strong)] flex items-center gap-1.5">
                        <Lightbulb className="h-3.5 w-3.5" />
                        Good to know
                      </p>
                      <ul className="space-y-1 text-xs text-[var(--ink)]">
                        {activeGuide.tips.map((tip) => (
                          <li key={tip} className="flex items-start gap-2">
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto tempo-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Keyboard Shortcuts */}
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
                      <Keyboard className="h-3.5 w-3.5" />
                      Keyboard Shortcuts
                    </h3>
                    <div className="space-y-1.5">
                      {KEYBOARD_SHORTCUTS.map((sc) => (
                        <div
                          key={sc.label}
                          className="flex items-center justify-between gap-3 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-1.5 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="text-[var(--ink)]">{sc.label}</span>
                            {sc.scope && (
                              <span className="ml-1.5 text-[10px] text-[var(--muted)]">
                                ({sc.scope})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {sc.keys.map((k, i) => (
                              <span key={`${k}_${i}`} className="inline-flex items-center gap-1">
                                {i > 0 && (
                                  <span className="text-[10px] text-[var(--muted)]">+</span>
                                )}
                                <kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--ink-strong)] shadow-[var(--shadow-xs)]">
                                  {k}
                                </kbd>
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Visual Language Legend */}
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                      Scheduling Visual Language
                    </h3>
                    <div className="space-y-2">
                      {SCHEDULING_LEGEND.map((item) => (
                        <div
                          key={item.type}
                          className="flex items-start gap-2.5 rounded-[var(--radius-xs)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
                        >
                          <SchedulingBadge type={item.type} className="shrink-0 mt-0.5" />
                          <span className="text-[var(--muted)] leading-snug">{item.desc}</span>
                        </div>
                      ))}
                    </div>
                    <div className="rounded-[var(--radius-md)] border border-[var(--free-border)] bg-[var(--free-bg)] p-3 text-xs text-[var(--ink)]">
                      <strong>Tip:</strong> Switch to the <strong>How-To Guides</strong> tab above for step-by-step operational walkthroughs of every Tempo workflow.
                    </div>
                  </section>
                </div>
              )}
            </motion.div>
          </div>
        ))}
    </AnimatePresence>
    </>
  );
}
