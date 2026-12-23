import { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  GraduationCap,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { addDays, format, isAfter, isBefore, startOfDay } from 'date-fns';
import {
  useAcademicTerms,
  useCourses,
  useTempoSnapshot,
} from '@/hooks/useLiveData';
import { db } from '@/services/database/db';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { calculateDayAvailability } from '@/services/scheduling/availabilityService';
import {
  cn,
  createId,
  formatDeadlineDisplay,
  formatDuration,
  getDeadlineDate,
} from '@/lib/utils';
import type { AcademicTerm, Course } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared/SharedComponents';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const COURSE_COLORS = ['#728E6B', '#4A7B9D', '#8C6BB1', '#C87D55', '#5C8A82', '#B55B5C'];

export function AcademicHubPage() {
  const { activities, sessions, recurrenceRules, spaces, projects, preferences } =
    useTempoSnapshot();
  const terms = useAcademicTerms();
  const courses = useCourses();
  const openInspector = useUiStore((s) => s.openInspector);
  const openAssignmentPrep = useUiStore((s) => s.openAssignmentPrep);
  const openQuickComplete = useUiStore((s) => s.openQuickComplete);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [selectedTermId, setSelectedTermId] = useState<string>('active');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [termModalOpen, setTermModalOpen] = useState(false);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  // Term form
  const [termName, setTermName] = useState('');
  const [termYear, setTermYear] = useState(String(new Date().getFullYear()));
  const [termStart, setTermStart] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [termEnd, setTermEnd] = useState(format(addDays(new Date(), 110), 'yyyy-MM-dd'));

  // Course form
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseInstructor, setCourseInstructor] = useState('');
  const [courseSchedule, setCourseSchedule] = useState('');
  const [courseColor, setCourseColor] = useState(COURSE_COLORS[0]!);
  const [courseNotes, setCourseNotes] = useState('');

  const academicSpace = useMemo(
    () => spaces.find((s) => s.name.toLowerCase().includes('academic')) ?? spaces[0],
    [spaces],
  );

  const activeTerms = useMemo(() => terms.filter((t) => !t.archivedAt), [terms]);
  const currentTerm = useMemo(() => {
    if (selectedTermId === 'active') {
      return activeTerms.find((t) => t.isActive) ?? activeTerms[0] ?? null;
    }
    return terms.find((t) => t.id === selectedTermId) ?? null;
  }, [selectedTermId, activeTerms, terms]);

  const visibleCourses = useMemo(
    () =>
      courses.filter((c) => {
        if (!showArchived && c.archivedAt) return false;
        if (currentTerm && c.termId && c.termId !== currentTerm.id) return false;
        return true;
      }),
    [courses, showArchived, currentTerm],
  );

  // Academic activities include explicit course links, academic life space, or Canvas imports
  const academicActivities = useMemo(() => {
    return activities.filter((a) => {
      if (a.status === 'archived' || a.archivedAt) return false;
      if (a.courseId) return true;
      if (academicSpace && a.spaceId === academicSpace.id) return true;
      if (a.externalSource?.provider === 'canvas_ics' || a.externalSource?.provider === 'canvas_api') {
        return true;
      }
      return false;
    });
  }, [activities, academicSpace]);

  const today = startOfDay(new Date());
  const next14Days = addDays(today, 14);

  const upcomingDeadlines = useMemo(() => {
    return academicActivities
      .filter((a) => a.status !== 'completed' && a.deadline)
      .map((a) => ({ activity: a, dl: getDeadlineDate(a.deadline, a.deadlineHasTime) }))
      .filter((x) => x.dl && !isBefore(x.dl, addDays(today, -1)))
      .sort((a, b) => (a.dl?.getTime() ?? 0) - (b.dl?.getTime() ?? 0));
  }, [academicActivities, today]);

  const upcomingExams = useMemo(
    () =>
      upcomingDeadlines.filter((x) =>
        /exam|midterm|final|quiz|test/i.test(x.activity.title),
      ),
    [upcomingDeadlines],
  );

  const remainingCourseworkMinutes = useMemo(() => {
    return academicActivities
      .filter((a) => a.status !== 'completed')
      .reduce((sum, a) => {
        const est = a.estimatedDuration ?? 60;
        const done = Math.min(est, a.actualDuration ?? 0);
        return sum + Math.max(0, est - done);
      }, 0);
  }, [academicActivities]);

  const availableStudyMinutes14d = useMemo(() => {
    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: today,
      rangeEnd: next14Days,
    });
    let total = 0;
    for (let i = 0; i < 14; i++) {
      const day = addDays(today, i);
      const avail = calculateDayAvailability({
        day,
        blocks,
        preferences,
        includeTentative: false,
      });
      total += avail.availableMinutes;
    }
    return total;
  }, [activities, sessions, recurrenceRules, spaces, today, next14Days, preferences]);

  const upcomingClasses = useMemo(() => {
    const blocks = materializeCalendarBlocks({
      activities: academicActivities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: today,
      rangeEnd: addDays(today, 7),
    });
    return blocks
      .filter((b) => !b.isAllDay && b.schedulingType !== 'deadline' && isAfter(b.end, new Date()))
      .sort((a, b) => a.start.getTime() - b.start.getTime())
      .slice(0, 6);
  }, [academicActivities, sessions, recurrenceRules, spaces, today]);

  const handleCreateTerm = async () => {
    if (!termName.trim()) return;
    const now = new Date().toISOString();
    const id = createId('term');
    // Set other terms inactive if none active yet
    if (activeTerms.length > 0) {
      for (const t of activeTerms) {
        if (t.isActive) await db.academicTerms.update(t.id, { isActive: false, updatedAt: now });
      }
    }
    const term: AcademicTerm = {
      id,
      name: termName.trim(),
      academicYear: termYear.trim() || String(new Date().getFullYear()),
      startDate: termStart,
      endDate: termEnd,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
    await db.academicTerms.put(term);
    setSelectedTermId(id);
    setTermName('');
    setTermModalOpen(false);
    pushToast({ message: `Created term "${term.name}"`, tone: 'success' });
  };

  const handleArchiveTerm = async (term: AcademicTerm) => {
    const now = new Date().toISOString();
    await db.academicTerms.update(term.id, {
      isActive: false,
      archivedAt: now,
      updatedAt: now,
    });
    setSelectedTermId('active');
    pushToast({ message: `Archived term "${term.name}" (history preserved)` });
  };

  const handleCreateCourse = async () => {
    if (!courseName.trim()) return;
    const now = new Date().toISOString();
    const course: Course = {
      id: createId('course'),
      termId: currentTerm?.id,
      spaceId: academicSpace?.id ?? 'space_academic',
      code: courseCode.trim().toUpperCase(),
      name: courseName.trim(),
      instructor: courseInstructor.trim() || undefined,
      scheduleSummary: courseSchedule.trim() || undefined,
      color: courseColor,
      notes: courseNotes.trim() || undefined,
      links: [],
      createdAt: now,
      updatedAt: now,
    };
    await db.courses.put(course);
    setCourseCode('');
    setCourseName('');
    setCourseInstructor('');
    setCourseSchedule('');
    setCourseNotes('');
    setCourseModalOpen(false);
    pushToast({ message: `Added course "${course.code ? `${course.code} ` : ''}${course.name}"`, tone: 'success' });
  };

  const handleDeleteCourse = async (courseId: string) => {
    await db.courses.delete(courseId);
    if (selectedCourseId === courseId) setSelectedCourseId(null);
    pushToast({ message: 'Course removed (activities preserved)' });
  };

  const matchActivitiesForCourse = (course: Course) => {
    const codeNorm = course.code.trim().toLowerCase();
    const nameNorm = course.name.trim().toLowerCase();
    return academicActivities.filter((a) => {
      if (a.courseId === course.id) return true;
      const extCourse = a.externalSource?.courseName?.toLowerCase() ?? '';
      if (codeNorm && (extCourse.includes(codeNorm) || a.title.toLowerCase().includes(codeNorm))) {
        return true;
      }
      if (nameNorm && extCourse.includes(nameNorm)) return true;
      return false;
    });
  };

  const selectedCourse = visibleCourses.find((c) => c.id === selectedCourseId) ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-strong)] flex items-center gap-1.5">
            <GraduationCap className="h-3.5 w-3.5" />
            Academic Hub
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
            {currentTerm ? currentTerm.name : 'Courses & Coursework'}
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Organize terms, courses, imported Canvas assignments, exams, and study plans on top of your existing Academic Life Space.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => openQuickComplete('deadlines')}>
            <CheckCheck className="h-3.5 w-3.5 text-[var(--accent-strong)]" />
            Quick Complete
          </Button>
          <Button variant="outline" size="sm" onClick={() => setActiveNav('connections')}>
            <ExternalLink className="h-3.5 w-3.5" />
            Canvas Sync
          </Button>
          <Button variant="outline" size="sm" onClick={() => setTermModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New term
          </Button>
          <Button variant="primary" size="sm" onClick={() => setCourseModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add course
          </Button>
        </div>
      </header>

      {/* Term Selector Ribbon */}
      {terms.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {terms
              .filter((t) => showArchived || !t.archivedAt)
              .map((t) => {
                const active = currentTerm?.id === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedTermId(t.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold cursor-pointer transition-colors',
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-strong)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink-strong)]',
                    )}
                  >
                    {t.name}
                    <span className="opacity-70 tabular-nums">{t.academicYear}</span>
                    {t.archivedAt && <Archive className="h-3 w-3" />}
                  </button>
                );
              })}
          </div>
          <div className="flex items-center gap-2 text-xs">
            {currentTerm && !currentTerm.archivedAt && (
              <button
                onClick={() => void handleArchiveTerm(currentTerm)}
                className="text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer inline-flex items-center gap-1"
              >
                <Archive className="h-3 w-3" />
                Archive term
              </button>
            )}
            <button
              onClick={() => setShowArchived((v) => !v)}
              className="text-[var(--accent-strong)] hover:underline cursor-pointer"
            >
              {showArchived ? 'Hide archived' : 'Show archived'}
            </button>
          </div>
        </div>
      )}

      {/* Honest Overview Strip (completion != grade) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="tempo-card p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Upcoming assignments
          </p>
          <p className="font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {upcomingDeadlines.length}
          </p>
          <p className="text-[11px] text-[var(--muted)]">
            {upcomingExams.length} exam{upcomingExams.length === 1 ? '' : 's'} detected
          </p>
        </div>
        <div className="tempo-card p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Remaining coursework
          </p>
          <p className="font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {formatDuration(remainingCourseworkMinutes)}
          </p>
          <p className="text-[11px] text-[var(--muted)]">Estimated effort left</p>
        </div>
        <div className="tempo-card p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Study capacity (14d)
          </p>
          <p className="font-display text-2xl font-extrabold text-[var(--accent-strong)] tabular-nums">
            {formatDuration(availableStudyMinutes14d)}
          </p>
          <p className="text-[11px] text-[var(--muted)]">Open planning hours</p>
        </div>
        <div className="tempo-card p-4 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
            Coursework progress
          </p>
          <p className="font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
            {academicActivities.length > 0
              ? `${Math.round((academicActivities.filter((a) => a.status === 'completed').length / academicActivities.length) * 100)}%`
              : '—'}
          </p>
          <p className="text-[11px] text-[var(--muted)]">Task completion, not grades</p>
        </div>
      </section>

      {/* Courses Grid + Detail */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--muted)]">
            Courses ({visibleCourses.length})
          </h2>
        </div>

        {visibleCourses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No courses added yet"
            description="Add your classes for this term to group Canvas assignments, exams, study sessions, and notes automatically by course code."
            action={
              <Button variant="primary" size="sm" onClick={() => setCourseModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Add first course
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {visibleCourses.map((course) => {
              const items = matchActivitiesForCourse(course);
              const done = items.filter((a) => a.status === 'completed').length;
              const pct = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
              const nextDl = items
                .filter((a) => a.status !== 'completed' && a.deadline)
                .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))[0];
              const isSelected = selectedCourseId === course.id;
              return (
                <button
                  key={course.id}
                  type="button"
                  onClick={() => setSelectedCourseId(isSelected ? null : course.id)}
                  className={cn(
                    'tempo-card p-4 text-left space-y-3 transition-all cursor-pointer hover:border-[var(--border-strong)]',
                    isSelected && 'border-[var(--accent)] ring-1 ring-[var(--accent)]/30',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span
                        className="inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-bold text-white"
                        style={{ backgroundColor: course.color }}
                      >
                        {course.code || 'Course'}
                      </span>
                      <h3 className="mt-1.5 font-display text-base font-bold text-[var(--ink-strong)] truncate">
                        {course.name}
                      </h3>
                      {course.instructor && (
                        <p className="text-xs text-[var(--muted)] truncate">{course.instructor}</p>
                      )}
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[var(--muted)]">
                      {done}/{items.length}
                    </span>
                  </div>

                  {course.scheduleSummary && (
                    <p className="text-xs text-[var(--muted)] flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                      {course.scheduleSummary}
                    </p>
                  )}

                  <div className="space-y-1">
                    <Progress value={pct} className="h-1.5" />
                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
                      <span className="tabular-nums">{pct}% items done</span>
                      {nextDl?.deadline && (
                        <span className="text-[var(--warning)] font-medium truncate max-w-[140px]">
                          Next: {formatDeadlineDisplay(nextDl.deadline, nextDl.deadlineHasTime, preferences.timeFormat)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Selected course detail panel */}
      {selectedCourse && (
        <section className="tempo-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-extrabold text-[var(--ink-strong)]">
                {selectedCourse.code ? `${selectedCourse.code} — ` : ''}
                {selectedCourse.name}
              </h3>
              {selectedCourse.notes && (
                <p className="text-xs text-[var(--muted)] mt-1">{selectedCourse.notes}</p>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-[var(--danger)]"
              onClick={() => void handleDeleteCourse(selectedCourse.id)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove course
            </Button>
          </div>
          <div className="space-y-1.5">
            {matchActivitiesForCourse(selectedCourse).length === 0 ? (
              <p className="text-xs text-[var(--muted)]">
                No linked assignments or sessions yet. Sync Canvas or assign this course code to an activity.
              </p>
            ) : (
              matchActivitiesForCourse(selectedCourse).map((act) => (
                <div
                  key={act.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
                >
                  <button
                    onClick={() => openInspector({ kind: 'activity', id: act.id })}
                    className="min-w-0 flex-1 text-left font-semibold text-[var(--ink-strong)] hover:underline cursor-pointer flex items-center gap-2"
                  >
                    {act.status === 'completed' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-strong)] shrink-0" />
                    ) : (
                      <Flag className="h-3.5 w-3.5 text-[var(--warning)] shrink-0" />
                    )}
                    <span className="truncate">{act.title}</span>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    {act.deadline && (
                      <span className="tabular-nums text-[var(--muted)]">
                        {formatDeadlineDisplay(act.deadline, act.deadlineHasTime, preferences.timeFormat)}
                      </span>
                    )}
                    {act.status !== 'completed' && act.deadline && (
                      <Button
                        size="sm"
                        variant="soft"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => openAssignmentPrep(act.id)}
                      >
                        <Sparkles className="h-3 w-3" />
                        Plan prep
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* Two-column: Upcoming Deadlines & Upcoming Classes/Study */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="tempo-card p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[var(--ink-strong)] flex items-center gap-2">
              <Flag className="h-4 w-4 text-[var(--warning)]" />
              Upcoming assignments & exams
            </h2>
            <Badge variant="neutral">{upcomingDeadlines.length}</Badge>
          </div>
          {upcomingDeadlines.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              No upcoming academic deadlines right now.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingDeadlines.slice(0, 8).map(({ activity: a }) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs"
                >
                  <button
                    onClick={() => openInspector({ kind: 'activity', id: a.id })}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p className="font-semibold text-[var(--ink-strong)] truncate">{a.title}</p>
                    <p className="text-[11px] text-[var(--muted)] tabular-nums">
                      {a.externalSource?.courseName ? `${a.externalSource.courseName} · ` : ''}
                      {formatDeadlineDisplay(a.deadline, a.deadlineHasTime, preferences.timeFormat)}
                    </p>
                  </button>
                  <Button
                    size="sm"
                    variant="soft"
                    className="h-7 px-2 text-[11px] shrink-0"
                    onClick={() => openAssignmentPrep(a.id)}
                  >
                    <Sparkles className="h-3 w-3" />
                    Prep plan
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="tempo-card p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-[var(--ink-strong)] flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--accent-strong)]" />
            Upcoming classes & study blocks
          </h2>
          {upcomingClasses.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">
              No academic sessions scheduled in the next 7 days.
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingClasses.map((b) => (
                <button
                  key={b.key}
                  onClick={() =>
                    openInspector({
                      kind: 'activity',
                      id: b.activityId,
                      sessionId: b.sessionId,
                    })
                  }
                  className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-left text-xs hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <span className="font-semibold text-[var(--ink-strong)] truncate">{b.title}</span>
                  <span className="text-[11px] text-[var(--muted)] tabular-nums shrink-0">
                    {format(b.start, 'EEE, MMM d · p')}
                  </span>
                </button>
              ))}
            </div>
          )}
          {projects.filter((p) => p.spaceId === academicSpace?.id && p.status !== 'archived').length > 0 && (
            <div className="pt-2 border-t border-[var(--border)]">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)] mb-1.5">
                Academic projects
              </p>
              <div className="flex flex-wrap gap-1.5">
                {projects
                  .filter((p) => p.spaceId === academicSpace?.id && p.status !== 'archived')
                  .map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setActiveNav('projects')}
                      className="rounded-full border border-[var(--border)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-[11px] font-medium hover:border-[var(--accent)] cursor-pointer"
                    >
                      {p.title}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Create Term Dialog */}
      <Dialog open={termModalOpen} onOpenChange={setTermModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Academic Term</DialogTitle>
            <DialogDescription>
              Keep past semesters archived without deleting historical assignments.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Term name</span>
              <Input
                value={termName}
                onChange={(e) => setTermName(e.target.value)}
                placeholder="e.g. Spring Semester"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Academic year</span>
              <Input value={termYear} onChange={(e) => setTermYear(e.target.value)} placeholder="2026-2027" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">Start date</span>
                <Input type="date" value={termStart} onChange={(e) => setTermStart(e.target.value)} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">End date</span>
                <Input type="date" value={termEnd} onChange={(e) => setTermEnd(e.target.value)} />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setTermModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" disabled={!termName.trim()} onClick={() => void handleCreateTerm()}>
                Create term
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Create Course Dialog */}
      <Dialog open={courseModalOpen} onOpenChange={setCourseModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add Course</DialogTitle>
            <DialogDescription>
              Assignments imported from Canvas with a matching course code appear inside this course automatically.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">Code</span>
                <Input
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="CS 301"
                />
              </label>
              <label className="block space-y-1 col-span-2">
                <span className="text-xs font-medium text-[var(--muted)]">Course name</span>
                <Input
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="Algorithms & Complexity"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">Instructor</span>
                <Input
                  value={courseInstructor}
                  onChange={(e) => setCourseInstructor(e.target.value)}
                  placeholder="Prof. Rivera"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[var(--muted)]">Class schedule</span>
                <Input
                  value={courseSchedule}
                  onChange={(e) => setCourseSchedule(e.target.value)}
                  placeholder="MWF 10:00 AM"
                />
              </label>
            </div>
            <div className="space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Color</span>
              <div className="flex gap-2">
                {COURSE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCourseColor(c)}
                    className={cn(
                      'h-7 w-7 rounded-full cursor-pointer border-2 transition-transform',
                      courseColor === c ? 'border-[var(--ink-strong)] scale-110' : 'border-transparent',
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Select color ${c}`}
                  />
                ))}
              </div>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--muted)]">Notes / syllabus link</span>
              <Textarea
                value={courseNotes}
                onChange={(e) => setCourseNotes(e.target.value)}
                placeholder="Office hours, textbook, grading overview..."
                className="min-h-[70px] text-xs"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setCourseModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                disabled={!courseName.trim()}
                onClick={() => void handleCreateCourse()}
              >
                Add course
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
