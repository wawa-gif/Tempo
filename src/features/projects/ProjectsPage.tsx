import { useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { AlertTriangle, FolderKanban, Plus } from 'lucide-react';
import { useTempoSnapshot } from '@/hooks/useLiveData';
import { db } from '@/services/database/db';
import { materializeCalendarBlocks } from '@/services/recurrence/recurrenceService';
import { detectProjectDeadlineConflict } from '@/services/scheduling/availabilityService';
import { useUiStore } from '@/stores/uiStore';
import { useUndoStore } from '@/stores/undoStore';
import { createId, fromDateKey, toDateKey } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input, SelectNative, Textarea } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { EmptyState, SpacePill } from '@/components/shared/SharedComponents';
import { ProjectDetailPage } from './ProjectDetailPage';

const COLORS = ['#5B7894', '#5B7C65', '#B57B4A', '#8E6B9E', '#4D8B8B', '#B35C5C'];

export function ProjectsPage() {
  const { projects, activities, sessions, spaces, milestones, recurrenceRules, preferences } =
    useTempoSnapshot();
  const activeSpaceIds = useUiStore((s) => s.activeSpaceIds);
  const selectedProjectId = useUiStore((s) => s.selectedProjectId);
  const setSelectedProjectId = useUiStore((s) => s.setSelectedProjectId);
  const pushToast = useUndoStore((s) => s.pushToast);

  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [spaceId, setSpaceId] = useState('');
  const [targetDate, setTargetDate] = useState(toDateKey(addDays(new Date(), 14)));
  const [color, setColor] = useState(COLORS[0]!);

  const spaceMap = useMemo(() => new Map(spaces.map((s) => [s.id, s])), [spaces]);
  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const visibleProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (activeSpaceIds.length > 0 && (!p.spaceId || !activeSpaceIds.includes(p.spaceId))) {
          return false;
        }
        return p.status !== 'archived';
      }),
    [projects, activeSpaceIds],
  );

  const upcomingBlocks = useMemo(() => {
    const now = new Date();
    return materializeCalendarBlocks({
      activities,
      sessions,
      rules: recurrenceRules,
      spaces,
      rangeStart: now,
      rangeEnd: addDays(now, 30),
    });
  }, [activities, sessions, recurrenceRules, spaces]);

  if (selectedProject) {
    return (
      <ProjectDetailPage
        project={selectedProject}
        onBack={() => setSelectedProjectId(null)}
      />
    );
  }

  const handleCreate = async () => {
    if (!title.trim()) return;
    const now = new Date().toISOString();
    const id = createId('proj');
    await db.projects.put({
      id,
      title: title.trim(),
      description: description.trim() || undefined,
      spaceId: spaceId || undefined,
      startDate: toDateKey(new Date()),
      targetDate: targetDate || undefined,
      status: 'active',
      color,
      icon: 'FolderKanban',
      createdAt: now,
      updatedAt: now,
    });
    setTitle('');
    setDescription('');
    setCreateOpen(false);
    setSelectedProjectId(id);
    pushToast({ message: `Project created`, tone: 'success' });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-[var(--ink-strong)]">
            Projects
          </h1>
          <p className="text-sm text-[var(--muted)] mt-1">
            Connect long-term goals to real tasks, milestones, and scheduled work sessions.
          </p>
        </div>
        <Button variant="primary" onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          New project
        </Button>
      </header>

      {visibleProjects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="Create a project for a course paper, software build, or personal goal—tasks and calendar sessions share the same record."
          action={
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              Create your first project
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleProjects.map((proj) => {
            const pTasks = activities.filter(
              (a) => a.projectId === proj.id && a.status !== 'archived' && !a.archivedAt,
            );
            const done = pTasks.filter((t) => t.status === 'completed').length;
            const pct = pTasks.length > 0 ? Math.round((done / pTasks.length) * 100) : 0;
            const nextMs = milestones
              .filter((m) => m.projectId === proj.id && m.status === 'pending')
              .sort((a, b) => (a.targetDate ?? '').localeCompare(b.targetDate ?? ''))[0];
            const conflict = proj.targetDate
              ? detectProjectDeadlineConflict({
                  targetDate: proj.targetDate,
                  activities: pTasks,
                  blocks: upcomingBlocks,
                  preferences,
                })
              : null;

            return (
              <button
                key={proj.id}
                onClick={() => setSelectedProjectId(proj.id)}
                className="group tempo-card p-5 text-left flex flex-col gap-3 hover:border-[var(--accent)] hover:shadow-[var(--shadow-sm)] transition-all cursor-pointer"
              >
                <div className="flex flex-col gap-2 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <SpacePill space={proj.spaceId ? spaceMap.get(proj.spaceId) : undefined} compact />
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-3 w-3 rounded-full shrink-0"
                      style={{ backgroundColor: proj.color }}
                    />
                    <h2 className="font-display text-base font-bold text-[var(--ink-strong)] leading-snug group-hover:text-[var(--accent-strong)]">
                      {proj.title}
                    </h2>
                  </div>
                </div>

                {proj.description && (
                  <p className="text-xs text-[var(--muted)] line-clamp-2">{proj.description}</p>
                )}

                <div className="space-y-1.5 mt-auto pt-2">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-[var(--muted)]">
                      {done}/{pTasks.length} tasks done
                    </span>
                    <span className="font-bold text-[var(--ink-strong)]">{pct}%</span>
                  </div>
                  <Progress value={pct} color={proj.color} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)] pt-1 border-t border-[var(--border)]">
                  <span>
                    {proj.targetDate
                      ? `Target: ${format(fromDateKey(proj.targetDate), 'MMM d')}`
                      : 'Open-ended'}
                  </span>
                  {conflict?.hasConflict ? (
                    <Badge variant="warning">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      Pacing tight
                    </Badge>
                  ) : nextMs ? (
                    <span className="truncate max-w-[150px]">Next: {nextMs.title}</span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Create Project Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create project</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">Title</span>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Operating Systems Final Project"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--muted)]">Description</span>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What does finished look like?"
                className="min-h-[68px]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Life Space</span>
                <SelectNative value={spaceId} onChange={(e) => setSpaceId(e.target.value)}>
                  <option value="">None</option>
                  {spaces.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      {sp.name}
                    </option>
                  ))}
                </SelectNative>
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-[var(--muted)]">Target date</span>
                <Input
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                  className="tabular-nums"
                />
              </label>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <span className="text-xs font-semibold text-[var(--muted)] mr-1">Accent</span>
              {COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`h-5 w-5 rounded-full cursor-pointer ${
                    color === c ? 'ring-2 ring-offset-2 ring-[var(--ink-strong)]' : ''
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <Button variant="ghost" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleCreate()} disabled={!title.trim()}>
                Create project
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
