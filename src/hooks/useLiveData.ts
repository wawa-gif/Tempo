import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/services/database/db';
import { buildDefaultPreferences } from '@/services/database/seedDefaults';
import type {
  AcademicTerm,
  Activity,
  ActivityTemplate,
  Category,
  Course,
  DailyReflection,
  ExternalConnection,
  FocusSessionRecord,
  IncomingDeadlineItem,
  LifeSpace,
  Milestone,
  Project,
  RecurrenceRule,
  ScheduledSession,
  SyncConflictRecord,
  SyncOutboxEntry,
  UserPreferences,
} from '@/types/domain';

const EMPTY_ACTIVITIES: Activity[] = [];
const EMPTY_SESSIONS: ScheduledSession[] = [];
const EMPTY_SPACES: LifeSpace[] = [];
const EMPTY_CATEGORIES: Category[] = [];
const EMPTY_PROJECTS: Project[] = [];
const EMPTY_MILESTONES: Milestone[] = [];
const EMPTY_RULES: RecurrenceRule[] = [];
const EMPTY_REFLECTIONS: DailyReflection[] = [];
const EMPTY_FOCUS: FocusSessionRecord[] = [];
const EMPTY_CONNECTIONS: ExternalConnection[] = [];
const EMPTY_INCOMING: IncomingDeadlineItem[] = [];
const EMPTY_TERMS: AcademicTerm[] = [];
const EMPTY_COURSES: Course[] = [];
const EMPTY_TEMPLATES: ActivityTemplate[] = [];
const EMPTY_OUTBOX: SyncOutboxEntry[] = [];
const EMPTY_CONFLICTS: SyncConflictRecord[] = [];
const FALLBACK_PREFS = buildDefaultPreferences();

export function usePreferences(): UserPreferences {
  const prefs = useLiveQuery(() => db.userPreferences.get('default'), []);
  return prefs ?? FALLBACK_PREFS;
}

export function useActivities(includeArchived = false): Activity[] {
  const rows = useLiveQuery(
    () =>
      includeArchived
        ? db.activities.toArray()
        : db.activities.filter((a) => !a.archivedAt && a.status !== 'archived').toArray(),
    [includeArchived],
  );
  return rows ?? EMPTY_ACTIVITIES;
}

export function useSessions(): ScheduledSession[] {
  const rows = useLiveQuery(() => db.scheduledSessions.toArray(), []);
  return rows ?? EMPTY_SESSIONS;
}

export function useLifeSpaces(includeArchived = false): LifeSpace[] {
  const rows = useLiveQuery(async () => {
    const all = await db.lifeSpaces.orderBy('sortOrder').toArray();
    return includeArchived ? all : all.filter((s) => !s.archivedAt);
  }, [includeArchived]);
  return rows ?? EMPTY_SPACES;
}

export function useCategories(): Category[] {
  const rows = useLiveQuery(() => db.categories.toArray(), []);
  return rows ?? EMPTY_CATEGORIES;
}

export function useProjects(): Project[] {
  const rows = useLiveQuery(() => db.projects.toArray(), []);
  return rows ?? EMPTY_PROJECTS;
}

export function useMilestones(): Milestone[] {
  const rows = useLiveQuery(() => db.milestones.toArray(), []);
  return rows ?? EMPTY_MILESTONES;
}

export function useRecurrenceRules(): RecurrenceRule[] {
  const rows = useLiveQuery(() => db.recurrenceRules.toArray(), []);
  return rows ?? EMPTY_RULES;
}

export function useReflection(dateKey: string): DailyReflection | undefined {
  return useLiveQuery(() => db.dailyReflections.get(dateKey), [dateKey]);
}

export function useReflections(): DailyReflection[] {
  const rows = useLiveQuery(() => db.dailyReflections.toArray(), []);
  return rows ?? EMPTY_REFLECTIONS;
}

export function useFocusSessions(): FocusSessionRecord[] {
  const rows = useLiveQuery(() => db.focusSessions.toArray(), []);
  return rows ?? EMPTY_FOCUS;
}

export function useExternalConnections(): ExternalConnection[] {
  const rows = useLiveQuery(() => db.externalConnections.toArray(), []);
  return rows ?? EMPTY_CONNECTIONS;
}

export function useIncomingDeadlines(): IncomingDeadlineItem[] {
  const rows = useLiveQuery(() => db.incomingDeadlines.toArray(), []);
  return rows ?? EMPTY_INCOMING;
}

export function useAcademicTerms(): AcademicTerm[] {
  const rows = useLiveQuery(() => db.academicTerms.toArray(), []);
  return rows ?? EMPTY_TERMS;
}

export function useCourses(): Course[] {
  const rows = useLiveQuery(() => db.courses.toArray(), []);
  return rows ?? EMPTY_COURSES;
}

export function useActivityTemplates(): ActivityTemplate[] {
  const rows = useLiveQuery(() => db.activityTemplates.toArray(), []);
  return rows ?? EMPTY_TEMPLATES;
}

export function useSyncOutbox(): SyncOutboxEntry[] {
  const rows = useLiveQuery(() => db.syncOutbox.filter((e) => !e.syncedAt).toArray(), []);
  return rows ?? EMPTY_OUTBOX;
}

export function useSyncConflicts(): SyncConflictRecord[] {
  const rows = useLiveQuery(() => db.syncConflicts.toArray(), []);
  return rows ?? EMPTY_CONFLICTS;
}

export function useTempoSnapshot() {
  const preferences = usePreferences();
  const activities = useActivities(false);
  const sessions = useSessions();
  const spaces = useLifeSpaces(false);
  const categories = useCategories();
  const projects = useProjects();
  const milestones = useMilestones();
  const recurrenceRules = useRecurrenceRules();
  const focusSessions = useFocusSessions();

  return {
    preferences,
    activities,
    sessions,
    spaces,
    categories,
    projects,
    milestones,
    recurrenceRules,
    focusSessions,
  };
}
