import Dexie, { type Table } from 'dexie';
import type {
  Activity,
  Category,
  DailyReflection,
  ExternalConnection,
  FocusSessionRecord,
  IncomingDeadlineItem,
  LifeSpace,
  Milestone,
  Project,
  RecurrenceRule,
  ScheduledSession,
  UserPreferences,
} from '@/types/domain';

export class TempoDatabase extends Dexie {
  activities!: Table<Activity, string>;
  scheduledSessions!: Table<ScheduledSession, string>;
  lifeSpaces!: Table<LifeSpace, string>;
  categories!: Table<Category, string>;
  projects!: Table<Project, string>;
  milestones!: Table<Milestone, string>;
  recurrenceRules!: Table<RecurrenceRule, string>;
  userPreferences!: Table<UserPreferences, string>;
  dailyReflections!: Table<DailyReflection, string>;
  focusSessions!: Table<FocusSessionRecord, string>;
  externalConnections!: Table<ExternalConnection, string>;
  incomingDeadlines!: Table<IncomingDeadlineItem, string>;

  constructor(name = 'tempo-db') {
    super(name);

    this.version(1).stores({
      activities:
        'id, type, status, schedulingType, priority, spaceId, categoryId, projectId, milestoneId, deadline, preferredDate, recurrenceRuleId, archivedAt, createdAt',
      scheduledSessions:
        'id, activityId, startTime, endTime, status, recurrenceInstanceDate',
      lifeSpaces: 'id, sortOrder, archivedAt',
      categories: 'id, spaceId, parentCategoryId',
      projects: 'id, spaceId, status, targetDate',
      milestones: 'id, projectId, targetDate, status',
      recurrenceRules: 'id, activityId, kind',
      userPreferences: 'id',
      dailyReflections: 'id, date',
      focusSessions: 'id, activityId, startedAt',
    });

    this.version(2).stores({
      activities:
        'id, type, status, schedulingType, priority, spaceId, categoryId, projectId, milestoneId, deadline, preferredDate, recurrenceRuleId, externalKey, archivedAt, createdAt',
      scheduledSessions:
        'id, activityId, startTime, endTime, status, recurrenceInstanceDate',
      lifeSpaces: 'id, sortOrder, archivedAt',
      categories: 'id, spaceId, parentCategoryId',
      projects: 'id, spaceId, status, targetDate',
      milestones: 'id, projectId, targetDate, status',
      recurrenceRules: 'id, activityId, kind',
      userPreferences: 'id',
      dailyReflections: 'id, date',
      focusSessions: 'id, activityId, startedAt',
      externalConnections: 'id, provider, enabled, lastSyncedAt',
      incomingDeadlines: 'id, connectionId, externalKey, status, detectedAt',
    });
  }
}

export const db = new TempoDatabase();
