import { useMemo, useState } from 'react';
import { addDays, differenceInMinutes, format, parseISO } from 'date-fns';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  GripVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import {
  createActivity,
  toggleActivityComplete,
  updateActivity,
} from '@/services/activities/activityService';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { detectProjectDeadlineConflict } from '@/services/scheduling/availabilityService';
import { db } from '@/services/database/db';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { cn, createId, formatClockTime, formatDuration, fromDateKey, toDateKey } from '@/lib/utils';
import type { Activity, ActivityStatus, Project, ProjectStatus } from '@/types/domain';
import { Button } from '@/components/ui/button';
import { Input, SelectNative, Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SpacePill } from '@/components/shared/SharedComponents';

const KANBAN_COLUMNS: { id: ActivityStatus; label: string }[] = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'To do' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'on_hold', label: 'On hold' },
  { id: 'completed', label: 'Completed' },
];

function KanbanCard({ activity, onOpen }: { activity: Activity; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: activity.id,
    data: { activity },
  });

  return (
    <div
      ref={setNodeRef}
      style={
        transform
          ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
          : undefined
      }
      className={cn(
        'rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-[var(--shadow-xs)] space-y-1.5',
        isDragging && 'opacity-50 z-50',
      )}
    >
      <div className="flex items-start gap-1.5">
        <button
          {...attributes}
          {...listeners}
          aria-label="Drag task"
          className="mt-0.5 text-[var(--muted)] cursor-grab active:cursor-grabbing shrink-0"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={onOpen}
          className={cn(
            'text-left text-xs font-semibold text-[var(--ink-strong)] leading-snug hover:text-[var(--accent-strong)] cursor-pointer',
            activity.status === 'completed' && 'line-through opacity-65',
          )}
        >
          {activity.title}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 pl-5 text-[10.5px] text-[var(--muted)] tabular-nums">
        {activity.estimatedDuration && (
          <span className="flex items-center gap-0.5">
            <Clock className="h-2.5 w-2.5" />
            {formatDuration(activity.estimatedDuration)}
          </span>
        )}
        {activity.priority === 'high' && <Badge variant="danger">High</Badge>}
      </div>
    </div>
  );
}

function KanbanColumn({
  id,
  label,
  tasks,
  onOpenTask,
}: {
  id: ActivityStatus;
  label: string;
  tasks: Activity[];
  onOpenTask: (id: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex flex-col rounded-[var(--radius-md)] border bg-[var(--surface-subtle)] p-2.5 min-h-[260px] transition-colors',
        isOver ? 'border-[var(--accent)] bg-[var(--accent-soft)]' : 'border-[var(--border)]',
      )}
    >
      <div className="flex items-center justify-between px-1 pb-2.5">
        <span className="text-xs font-bold text-[var(--ink-strong)]">{label}</span>
        <span className="rounded-full bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--muted)] tabular-nums">
          {tasks.length}
        </span>
      </div>
      <div className="flex flex-col gap-2 flex-1">
        {tasks.map((t) => (
          <KanbanCard key={t.id} activity={t} onOpen={() => onOpenTask(t.id)} />
        ))}
      </div>
    </div>
  );
}

export function ProjectDetailPage({
  project,
  onBack,
}: {
  project: Project;
  onBack: () => void;
}) {
  const { activities, sessions, spaces, milestones, recurrenceRules, preferences } =
    useTempoSnapshot();
  const openInspector = useUiStore((s) => s.openInspector);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskEst, setNewTaskEst] = useState('60');
  const [newMsTitle, setNewMsTitle] = useState('');
  const [newMsDate, setNewMsDate] = useState(project.targetDate ?? toDateKey(addDays(new Date(), 7)));
  const [notesDraft, setNotesDraft] = useState(project.notes ?? '');

  const space = spaces.find((s) => s.id === project.spaceId);
  const projectTasks = useMemo(
    () =>
      activities.filter(
        (a) => a.projectId === project.id && a.status !== 'archived' && !a.archivedAt,
      ),
    [activities, project.id],
  );
  const projectMilestones = useMemo(
    () =>
      milestones
        .filter((m) => m.projectId === project.id)
        .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? '')),
    [milestones, project.id],
  );

  const linkedSessions = useMemo(() => {
    const ids = new Set(projectTasks.map((t) => t.id));
    return sessions
      .filter((s) => ids.has(s.activityId))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [sessions, projectTasks]);

  const doneCount = projectTasks.filter((t) => t.status === 'completed').length;
  const pct = projectTasks.length > 0 ? Math.round((doneCount / projectTasks.length) * 100) : 0;
  const totalEstimated = projectTasks.reduce((s, t) => s + (t.estimatedDuration ?? 0), 0);
  const totalActual = projectTasks.reduce((s, t) => s + (t.actualDuration ?? 0), 0);
  const remainingWork = projectTasks
    .filter((t) => t.status !== 'completed')
    .reduce((s, t) => s + Math.max(0, (t.estimatedDuration ?? 0) - (t.actualDuration ?? 0)), 0);
  const nextTask = projectTasks.find((t) => t.status !== 'completed');

  const conflictReport = useMemo(() => {
    if (!project.targetDate) return null;
    const now = new Date();
    const target = fromDateKey(project.targetDate);
    const blocks = materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: now,
      rangeEnd: addDays(target, 1),
    });
    return detectProjectDeadlineConflict({
      targetDate: project.targetDate,
      activities: projectTasks,
      blocks,
      preferences,
      now,
    });
  }, [project.targetDate, projectTasks, activities, sessions, recurrenceRules, spaces, preferences]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) return;
    await createActivity({
      title: newTaskTitle.trim(),
      type: 'task',
      schedulingType: 'unscheduled',
      status: 'todo',
      projectId: project.id,
      spaceId: project.spaceId,
      estimatedDuration: parseInt(newTaskEst || '60', 10) || 60,
    });
    setNewTaskTitle('');
    pushToast({ message: 'Task added to project', tone: 'success' });
  };

  const handleAddMilestone = async () => {
    if (!newMsTitle.trim()) return;
    await db.milestones.put({
      id: createId('ms'),
      projectId: project.id,
      title: newMsTitle.trim(),
      targetDate: newMsDate || undefined,
      status: 'pending',
      sortOrder: projectMilestones.length,
    });
    setNewMsTitle('');
    pushToast({ message: 'Milestone added', tone: 'success' });
  };

  const handleKanbanDrop = async (event: DragEndEvent) => {
    const taskId = String(event.active.id);
    const nextStatus = event.over?.id as ActivityStatus | undefined;
    if (!nextStatus) return;
    await updateActivity(taskId, { status: nextStatus });
  };

  const handleDeleteProject = async () => {
    await db.transaction('rw', db.projects, db.milestones, db.activities, async () => {
      await db.projects.delete(project.id);
      await db.milestones.where('projectId').equals(project.id).delete();
      const linked = await db.activities.where('projectId').equals(project.id).toArray();
      for (const a of linked) {
        await db.activities.update(a.id, { projectId: undefined });
      }
    });
    pushToast({ message: `Deleted project "${project.title}" (tasks kept)` });
    onBack();
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 space-y-5">
      {/* Header */}
      <div className="space-y-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)] hover:text-[var(--ink-strong)] cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All projects
        </button>

        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--border)]">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="h-3 w-3 rounded-full shrink-0"
                style={{ backgroundColor: project.color }}
              />
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
                {project.title}
              </h1>
              <SpacePill space={space} compact />
            </div>
            {project.description && (
              <p className="text-sm text-[var(--muted)] max-w-2xl">{project.description}</p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <SelectNative
              value={project.status}
              onChange={(e) =>
                void db.projects.update(project.id, {
                  status: e.target.value as ProjectStatus,
                  updatedAt: new Date().toISOString(),
                })
              }
              className="h-8 w-32 text-xs"
            >
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
            </SelectNative>
            <Button variant="danger" size="sm" onClick={() => void handleDeleteProject()}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Deadline Conflict Detection Banner */}
      {conflictReport?.hasConflict && (
        <div className="flex items-start gap-3 rounded-[var(--radius-md)] border border-[color-mix(in_srgb,var(--warning)_40%,transparent)] bg-[var(--warning-soft)] px-4 py-3 text-xs">
          <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[var(--ink-strong)]">
              Possible pacing tension before {format(fromDateKey(project.targetDate!), 'MMM d')}
            </p>
            <p className="text-[var(--ink)] mt-0.5 tabular-nums">
              Estimated remaining workload: <strong>{formatDuration(conflictReport.remainingWorkMinutes)}</strong> ·
              Available planning time before target: <strong>{formatDuration(conflictReport.availableMinutesBeforeTarget)}</strong>.
              These are estimates—consider scoping down, splitting tasks, or shifting the target date.
            </p>
          </div>
        </div>
      )}

      {/* 5 Project Views */}
      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="tasks">Tasks ({projectTasks.length})</TabsTrigger>
          <TabsTrigger value="kanban">Kanban</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
          <TabsTrigger value="milestones">Milestones ({projectMilestones.length})</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="tempo-card p-4 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Progress
              </p>
              <p className="font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
                {pct}%
              </p>
              <Progress value={pct} color={project.color} />
            </div>
            <div className="tempo-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Remaining tasks
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
                {projectTasks.length - doneCount}
              </p>
            </div>
            <div className="tempo-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Remaining workload
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[var(--ink-strong)] tabular-nums">
                {formatDuration(remainingWork)}
              </p>
              <p className="text-[11px] text-[var(--muted)] tabular-nums">
                of {formatDuration(totalEstimated)} est.
              </p>
            </div>
            <div className="tempo-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                Time invested
              </p>
              <p className="mt-1 font-display text-2xl font-extrabold text-[var(--accent-strong)] tabular-nums">
                {formatDuration(totalActual)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="tempo-card p-4 space-y-3">
              <h3 className="font-display text-sm font-bold text-[var(--ink-strong)]">
                Next actionable task
              </h3>
              {nextTask ? (
                <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                  <button
                    onClick={() => openInspector({ kind: 'activity', id: nextTask.id })}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[var(--ink-strong)] truncate">
                      {nextTask.title}
                    </p>
                    {nextTask.estimatedDuration && (
                      <p className="text-xs text-[var(--muted)] tabular-nums">
                        {formatDuration(nextTask.estimatedDuration)} estimated
                      </p>
                    )}
                  </button>
                  <Button
                    size="sm"
                    variant="soft"
                    onClick={() => openFindTime(nextTask.id)}
                  >
                    <CalendarPlus className="h-3.5 w-3.5" />
                    Schedule
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-[var(--muted)]">All tasks complete!</p>
              )}

              <h3 className="font-display text-sm font-bold text-[var(--ink-strong)] pt-2">
                Upcoming linked sessions ({linkedSessions.length})
              </h3>
              {linkedSessions.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  No work sessions scheduled yet. Pick a task to reserve calm focus time.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {linkedSessions.slice(0, 5).map((s) => {
                    const task = projectTasks.find((t) => t.id === s.activityId);
                    const start = parseISO(s.startTime);
                    const end = parseISO(s.endTime);
                    return (
                      <button
                        key={s.id}
                        onClick={() =>
                          openInspector({
                            kind: 'activity',
                            id: s.activityId,
                            sessionId: s.id,
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-xs)] border border-[var(--border)] px-3 py-2 text-xs text-left hover:border-[var(--accent)] cursor-pointer"
                      >
                        <span className="font-medium text-[var(--ink-strong)] truncate">
                          {task?.title ?? 'Session'}
                        </span>
                        <span className="text-[var(--muted)] tabular-nums shrink-0">
                          {format(start, 'EEE, MMM d')} ·{' '}
                          {formatClockTime(start, preferences.timeFormat)} (
                          {formatDuration(differenceInMinutes(end, start))})
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="tempo-card p-4 space-y-2.5">
              <h3 className="font-display text-sm font-bold text-[var(--ink-strong)]">
                Project notes
              </h3>
              <Textarea
                value={notesDraft}
                onChange={(e) => setNotesDraft(e.target.value)}
                onBlur={() =>
                  void db.projects.update(project.id, {
                    notes: notesDraft,
                    updatedAt: new Date().toISOString(),
                  })
                }
                placeholder="Keep links, advisor notes, ideas, and scope decisions here..."
                className="min-h-[180px]"
              />
              <p className="text-[11px] text-[var(--muted)]">Saves automatically on blur.</p>
            </div>
          </div>
        </TabsContent>

        {/* Task List */}
        <TabsContent value="tasks" className="space-y-4">
          <div className="flex flex-wrap gap-2 tempo-card p-2">
            <Input
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void handleAddTask()}
              placeholder="Add project task..."
              className="flex-1 min-w-[200px] border-transparent bg-transparent focus-visible:ring-0"
            />
            <Input
              type="number"
              min={15}
              step={15}
              value={newTaskEst}
              onChange={(e) => setNewTaskEst(e.target.value)}
              className="w-24 tabular-nums text-xs"
              aria-label="Estimated minutes"
            />
            <Button variant="primary" onClick={() => void handleAddTask()}>
              <Plus className="h-4 w-4" />
              Add task
            </Button>
          </div>

          <div className="space-y-2">
            {projectTasks.map((t) => {
              const done = t.status === 'completed';
              const sessCount = sessions.filter((s) => s.activityId === t.id).length;
              return (
                <div
                  key={t.id}
                  className={cn(
                    'flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5',
                    done && 'opacity-60',
                  )}
                >
                  <button
                    onClick={() => void toggleActivityComplete(t.id)}
                    className="text-[var(--accent-strong)] cursor-pointer shrink-0"
                  >
                    {done ? (
                      <CheckCircle2 className="h-4.5 w-4.5" />
                    ) : (
                      <Circle className="h-4.5 w-4.5 text-[var(--muted)]" />
                    )}
                  </button>
                  <button
                    onClick={() => openInspector({ kind: 'activity', id: t.id })}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <p
                      className={cn(
                        'text-sm font-semibold text-[var(--ink-strong)] truncate',
                        done && 'line-through',
                      )}
                    >
                      {t.title}
                    </p>
                    <p className="text-[11px] text-[var(--muted)] tabular-nums">
                      {t.actualDuration ? `${formatDuration(t.actualDuration)} actual / ` : ''}
                      {t.estimatedDuration ? `${formatDuration(t.estimatedDuration)} est.` : 'No estimate'}
                      {sessCount > 0 ? ` · ${sessCount} linked session${sessCount === 1 ? '' : 's'}` : ''}
                    </p>
                  </button>
                  <Badge variant="neutral" className="capitalize">
                    {t.status.replace('_', ' ')}
                  </Badge>
                  {!done && (
                    <Button
                      size="sm"
                      variant="soft"
                      className="h-7 text-xs"
                      onClick={() => openFindTime(t.id)}
                    >
                      <CalendarPlus className="h-3 w-3" />
                      Schedule
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </TabsContent>

        {/* Kanban Board */}
        <TabsContent value="kanban">
          <DndContext sensors={sensors} onDragEnd={(e) => void handleKanbanDrop(e)}>
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3">
              {KANBAN_COLUMNS.map((col) => (
                <KanbanColumn
                  key={col.id}
                  id={col.id}
                  label={col.label}
                  tasks={projectTasks.filter((t) => t.status === col.id)}
                  onOpenTask={(id) => openInspector({ kind: 'activity', id })}
                />
              ))}
            </div>
          </DndContext>
        </TabsContent>

        {/* Timeline */}
        <TabsContent value="timeline" className="tempo-card p-5 space-y-4">
          <div className="flex items-center justify-between text-xs text-[var(--muted)]">
            <span>Start: {project.startDate ?? 'Unset'}</span>
            <span>Target: {project.targetDate ?? 'Unset'}</span>
          </div>
          <div className="relative pl-5 border-l-2 border-[var(--border-strong)] space-y-4">
            {projectMilestones.map((ms) => (
              <div key={ms.id} className="relative">
                <span
                  className={cn(
                    'absolute -left-[27px] top-1 h-3 w-3 rounded-full border-2 border-[var(--surface)]',
                    ms.status === 'completed' ? 'bg-[var(--success)]' : 'bg-[var(--accent)]',
                  )}
                />
                <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[var(--ink-strong)]">{ms.title}</p>
                    {ms.targetDate && (
                      <span className="text-xs text-[var(--muted)] tabular-nums">
                        {format(fromDateKey(ms.targetDate), 'MMM d, yyyy')}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {linkedSessions.map((s) => {
              const t = projectTasks.find((tk) => tk.id === s.activityId);
              return (
                <div key={s.id} className="relative">
                  <span className="absolute -left-[25px] top-2 h-2 w-2 rounded-full bg-[var(--muted)]" />
                  <div className="flex items-center justify-between gap-2 rounded-[var(--radius-xs)] border border-dashed border-[var(--border-strong)] px-3 py-2 text-xs">
                    <span className="font-medium text-[var(--ink)] truncate">
                      Session: {t?.title}
                    </span>
                    <span className="text-[var(--muted)] tabular-nums shrink-0">
                      {format(parseISO(s.startTime), 'MMM d · h:mm a')}
                    </span>
                  </div>
                </div>
              );
            })}
            {projectMilestones.length === 0 && linkedSessions.length === 0 && (
              <p className="text-xs text-[var(--muted)]">
                Add milestones or schedule sessions to populate your project timeline.
              </p>
            )}
          </div>
        </TabsContent>

        {/* Milestones */}
        <TabsContent value="milestones" className="space-y-4">
          <div className="flex flex-wrap gap-2 tempo-card p-2">
            <Input
              value={newMsTitle}
              onChange={(e) => setNewMsTitle(e.target.value)}
              placeholder="New milestone title..."
              className="flex-1 min-w-[200px] border-transparent bg-transparent focus-visible:ring-0"
            />
            <Input
              type="date"
              value={newMsDate}
              onChange={(e) => setNewMsDate(e.target.value)}
              className="w-40 text-xs tabular-nums"
            />
            <Button variant="primary" onClick={() => void handleAddMilestone()}>
              <Plus className="h-4 w-4" />
              Add milestone
            </Button>
          </div>
          <div className="space-y-2">
            {projectMilestones.map((ms) => (
              <div
                key={ms.id}
                className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
              >
                <button
                  onClick={() =>
                    void db.milestones.update(ms.id, {
                      status: ms.status === 'completed' ? 'pending' : 'completed',
                    })
                  }
                  className="text-[var(--accent-strong)] cursor-pointer"
                >
                  {ms.status === 'completed' ? (
                    <CheckCircle2 className="h-4.5 w-4.5" />
                  ) : (
                    <Circle className="h-4.5 w-4.5 text-[var(--muted)]" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <p
                    className={cn(
                      'text-sm font-semibold text-[var(--ink-strong)]',
                      ms.status === 'completed' && 'line-through opacity-60',
                    )}
                  >
                    {ms.title}
                  </p>
                </div>
                {ms.targetDate && (
                  <span className="flex items-center gap-1 text-xs text-[var(--muted)] tabular-nums">
                    <Flag className="h-3 w-3" />
                    {format(fromDateKey(ms.targetDate), 'MMM d, yyyy')}
                  </span>
                )}
                <button
                  onClick={() => void db.milestones.delete(ms.id)}
                  className="text-[var(--muted)] hover:text-[var(--danger)] p-1 cursor-pointer"
                  aria-label="Delete milestone"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
