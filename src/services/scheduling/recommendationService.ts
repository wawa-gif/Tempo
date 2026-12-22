import { differenceInMinutes } from 'date-fns';
import { formatDuration, getDeadlineDate } from '@/lib/utils';
import type { Activity, EnergyLevel, Project } from '@/types/domain';

export interface RecommendedAction {
  activity: Activity;
  score: number;
  remainingMinutes: number;
  reasons: string[];
  blockedByTitles: string[];
}

/**
 * Deterministic, explainable "What Can I Do Right Now?" recommendation engine.
 * Considers available time, remaining duration, deadline proximity, priority,
 * energy level, prerequisites (`dependsOnActivityIds`), and active project status.
 * Never assigns work automatically—always lets the user choose.
 */
export function recommendNextActions(params: {
  activities: Activity[];
  projects?: Project[];
  availableMinutes?: number;
  maxDurationMinutes?: number;
  energyFilter?: 'all' | EnergyLevel;
  now?: Date;
  dismissedIds?: string[];
  limit?: number;
}): RecommendedAction[] {
  const {
    activities,
    projects = [],
    availableMinutes,
    maxDurationMinutes,
    energyFilter = 'all',
    now = new Date(),
    dismissedIds = [],
    limit = 6,
  } = params;

  const actMap = new Map(activities.map((a) => [a.id, a]));
  const projectMap = new Map(projects.map((p) => [p.id, p]));
  const dismissedSet = new Set(dismissedIds);
  const effectiveCap =
    maxDurationMinutes !== undefined
      ? maxDurationMinutes
      : availableMinutes !== undefined && availableMinutes > 0
        ? availableMinutes
        : Infinity;

  const candidates: RecommendedAction[] = [];

  for (const act of activities) {
    if (act.status === 'completed' || act.status === 'archived' || act.archivedAt || act.deletedAt) {
      continue;
    }
    if (act.status === 'on_hold' || act.recurrenceRuleId) continue;
    if (dismissedSet.has(act.id)) continue;
    if (act.schedulingType === 'fixed') continue;

    // Check energy filter
    if (energyFilter !== 'all' && act.energyLevel && act.energyLevel !== energyFilter) {
      continue;
    }

    // Check project status
    const project = act.projectId ? projectMap.get(act.projectId) : undefined;
    if (project && (project.status === 'archived' || project.status === 'on_hold')) {
      continue;
    }

    // Remaining effort estimate (default 30m when unspecified so user isn't blinded)
    const est = act.estimatedDuration ?? 30;
    const remainingMinutes = Math.max(5, est - Math.min(est, act.actualDuration ?? 0));

    // Must fit within selected cap if a finite window was requested
    if (Number.isFinite(effectiveCap) && remainingMinutes > effectiveCap) {
      continue;
    }

    // Check prerequisite dependencies
    const blockedByTitles = (act.dependsOnActivityIds ?? [])
      .map((depId) => actMap.get(depId))
      .filter((dep): dep is Activity => Boolean(dep && dep.status !== 'completed'))
      .map((dep) => dep.title);
    if (blockedByTitles.length > 0) continue;

    let score = 0;
    const reasons: string[] = [];

    // 1. Deadline proximity
    const dlDate = getDeadlineDate(act.deadline, act.deadlineHasTime);
    if (dlDate) {
      const hoursLeft = (dlDate.getTime() - now.getTime()) / (1000 * 60 * 60);
      if (hoursLeft < 0) {
        score += 55;
        reasons.push('Past due');
      } else if (hoursLeft <= 24) {
        score += 48;
        reasons.push('Due within 24h');
      } else if (hoursLeft <= 48) {
        score += 36;
        reasons.push('Due tomorrow');
      } else if (hoursLeft <= 24 * 5) {
        score += 22;
        reasons.push(`Due in ${Math.max(2, Math.ceil(hoursLeft / 24))} days`);
      } else {
        score += 10;
      }
    }

    // 2. Priority
    if (act.priority === 'high') {
      score += 28;
      reasons.push('High priority');
    } else if (act.priority === 'medium') {
      score += 14;
      reasons.push('Medium priority');
    } else if (act.priority === 'low') {
      score += 4;
    }

    // 3. Time fit bonus
    if (Number.isFinite(effectiveCap)) {
      if (remainingMinutes <= 30 && effectiveCap <= 45) {
        score += 18;
        reasons.push(`Quick win (${formatDuration(remainingMinutes)})`);
      } else if (remainingMinutes <= effectiveCap) {
        score += 14;
        reasons.push(
          availableMinutes
            ? `Fits in ${formatDuration(availableMinutes)} window`
            : `Takes ~${formatDuration(remainingMinutes)}`,
        );
      }
    }

    // 4. Energy match
    if (energyFilter !== 'all' && act.energyLevel === energyFilter) {
      score += 12;
      reasons.push(`Matches ${energyFilter} energy`);
    }

    // 5. Already started / active project momentum
    if (act.status === 'in_progress') {
      score += 12;
      reasons.push('Already in progress');
    }
    if (project?.status === 'active') {
      score += 6;
    }
    if (act.dependsOnActivityIds?.length) {
      reasons.push('Prerequisites complete');
    }

    // Keep reasons concise and readable (max 3)
    const uniqueReasons = Array.from(new Set(reasons)).slice(0, 3);
    if (uniqueReasons.length === 0) {
      uniqueReasons.push(`Estimated ~${formatDuration(remainingMinutes)}`);
    }

    candidates.push({
      activity: act,
      score,
      remainingMinutes,
      reasons: uniqueReasons,
      blockedByTitles,
    });
  }

  return candidates
    .sort((a, b) => b.score - a.score || a.remainingMinutes - b.remainingMinutes)
    .slice(0, limit);
}

/**
 * Helper to compute remaining minutes until a target timestamp from now.
 */
export function minutesUntil(target: Date, now = new Date()): number {
  return Math.max(0, differenceInMinutes(target, now));
}
