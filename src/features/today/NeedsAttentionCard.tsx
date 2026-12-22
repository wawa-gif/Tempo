import {
  AlertCircle,
  CalendarPlus,
  Flag,
  Inbox,
  Sparkles,
} from 'lucide-react';
import type { Activity, Milestone, Project, ScheduledSession } from '@/types/domain';
import { getDeadlineDate } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useUiStore } from '@/stores/uiStore';

interface AttentionItem {
  id: string;
  urgency: number;
  kind: 'conflict' | 'overdue' | 'unprepped_deadline' | 'high_priority' | 'milestone' | 'inbox';
  title: string;
  subtitle: string;
  actionLabel: string;
  onAction: () => void;
}

export function NeedsAttentionCard({
  activities,
  sessions,
  projects,
  milestones,
  now,
}: {
  activities: Activity[];
  sessions: ScheduledSession[];
  projects: Project[];
  milestones: Milestone[];
  now: Date;
}) {
  const openInspector = useUiStore((s) => s.openInspector);
  const openFindTime = useUiStore((s) => s.openFindTime);
  const openAssignmentPrep = useUiStore((s) => s.openAssignmentPrep);
  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const setSelectedProjectId = useUiStore((s) => s.setSelectedProjectId);

  const items: AttentionItem[] = [];
  const sessionActivityIds = new Set(sessions.map((s) => s.activityId));

  // 1. Deadline conflicts on externally updated items (e.g., Canvas moved due date earlier)
  for (const a of activities) {
    if (a.status === 'completed' || a.status === 'archived' || a.archivedAt) continue;
    if (a.externalSource?.hasDeadlineConflict) {
      items.push({
        id: `conflict_${a.id}`,
        urgency: 100,
        kind: 'conflict',
        title: a.title,
        subtitle: 'External deadline moved earlier than a scheduled session.',
        actionLabel: 'Review',
        onAction: () => openInspector({ kind: 'activity', id: a.id }),
      });
    }
    if (a.externalSource?.removedAt) {
      items.push({
        id: `removed_${a.id}`,
        urgency: 85,
        kind: 'conflict',
        title: a.title,
        subtitle: 'Removed from external source — local copy preserved.',
        actionLabel: 'Decide',
        onAction: () => openInspector({ kind: 'activity', id: a.id }),
      });
    }
  }

  // 2. Overdue activities
  for (const a of activities) {
    if (!a.deadline || a.status === 'completed' || a.status === 'archived' || a.archivedAt) continue;
    const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
    if (dl && dl.getTime() < now.getTime()) {
      items.push({
        id: `overdue_${a.id}`,
        urgency: 92,
        kind: 'overdue',
        title: a.title,
        subtitle: 'Past due — finish, reschedule, or archive.',
        actionLabel: 'Open',
        onAction: () => openInspector({ kind: 'activity', id: a.id }),
      });
    }
  }

  // 3. Approaching deadlines (within 7d) with no linked prep session
  for (const a of activities) {
    if (!a.deadline || a.status === 'completed' || a.status === 'archived' || a.archivedAt) continue;
    const dl = getDeadlineDate(a.deadline, a.deadlineHasTime);
    if (!dl) continue;
    const daysAway = (dl.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (daysAway >= 0 && daysAway <= 7 && !sessionActivityIds.has(a.id)) {
      items.push({
        id: `unprepped_${a.id}`,
        urgency: 80 - Math.round(daysAway),
        kind: 'unprepped_deadline',
        title: a.title,
        subtitle: `Due in ${Math.max(1, Math.ceil(daysAway))}d · No prep session scheduled yet`,
        actionLabel: 'Plan prep',
        onAction: () => openAssignmentPrep(a.id),
      });
    }
  }

  // 4. Unscheduled high-priority tasks
  for (const a of activities) {
    if (
      a.priority === 'high' &&
      a.schedulingType === 'unscheduled' &&
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.archivedAt
    ) {
      items.push({
        id: `high_${a.id}`,
        urgency: 65,
        kind: 'high_priority',
        title: a.title,
        subtitle: 'High priority · Still unscheduled',
        actionLabel: 'Find time',
        onAction: () => openFindTime(a.id),
      });
    }
  }

  // 5. Approaching project milestones (within 5d)
  for (const ms of milestones) {
    if (ms.status === 'completed' || !ms.targetDate) continue;
    const proj = projects.find((p) => p.id === ms.projectId && p.status === 'active');
    if (!proj) continue;
    const msDate = getDeadlineDate(ms.targetDate, false);
    if (!msDate) continue;
    const days = (msDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
    if (days >= 0 && days <= 5) {
      items.push({
        id: `ms_${ms.id}`,
        urgency: 58,
        kind: 'milestone',
        title: ms.title,
        subtitle: `Milestone in ${proj.title} · ${Math.max(1, Math.ceil(days))}d away`,
        actionLabel: 'Project',
        onAction: () => {
          setSelectedProjectId(proj.id);
          setActiveNav('projects');
        },
      });
    }
  }

  // 6. Unprocessed Inbox reminder (only if >= 3 items)
  const inboxCount = activities.filter(
    (a) =>
      a.schedulingType === 'unscheduled' &&
      a.status !== 'completed' &&
      a.status !== 'archived' &&
      !a.archivedAt &&
      !a.recurrenceRuleId,
  ).length;
  if (inboxCount >= 3) {
    items.push({
      id: 'inbox_triage',
      urgency: 30,
      kind: 'inbox',
      title: `${inboxCount} unscheduled items in Inbox`,
      subtitle: 'Triage anytime when you want to place them into your week.',
      actionLabel: 'Open Inbox',
      onAction: () => setActiveNav('inbox'),
    });
  }

  const prioritized = items.sort((a, b) => b.urgency - a.urgency).slice(0, 4);
  if (prioritized.length === 0) return null;

  return (
    <section className="tempo-card p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-base font-bold text-[var(--ink-strong)] flex items-center gap-1.5">
          <AlertCircle className="h-4 w-4 text-[var(--warning)]" />
          Needs Your Attention
        </h2>
        <Badge variant="neutral" className="tabular-nums">
          Top {prioritized.length}
        </Badge>
      </div>

      <div className="space-y-2">
        {prioritized.map((item) => (
          <div
            key={item.id}
            className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-subtle)] px-3 py-2"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="mt-0.5 shrink-0">
                {item.kind === 'overdue' || item.kind === 'conflict' ? (
                  <AlertCircle className="h-4 w-4 text-[var(--danger)]" />
                ) : item.kind === 'unprepped_deadline' ? (
                  <Flag className="h-4 w-4 text-[var(--warning)]" />
                ) : item.kind === 'inbox' ? (
                  <Inbox className="h-4 w-4 text-[var(--muted)]" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[var(--accent-strong)]" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--ink-strong)] truncate">
                  {item.title}
                </p>
                <p className="text-[11px] text-[var(--muted)]">{item.subtitle}</p>
              </div>
            </div>
            <Button
              size="sm"
              variant={item.kind === 'unprepped_deadline' ? 'soft' : 'outline'}
              className="h-7 text-xs shrink-0"
              onClick={item.onAction}
            >
              {item.kind === 'unprepped_deadline' && <CalendarPlus className="h-3 w-3" />}
              {item.actionLabel}
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}
