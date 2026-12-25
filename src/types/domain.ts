export type ActivityType =
  | 'event'
  | 'task'
  | 'deadline'
  | 'routine'
  | 'reminder'
  | 'personal_plan';

export type ActivityStatus =
  | 'backlog'
  | 'todo'
  | 'in_progress'
  | 'completed'
  | 'on_hold'
  | 'archived';

export type SchedulingType =
  | 'fixed'
  | 'flexible'
  | 'time_window'
  | 'deadline'
  | 'frequency'
  | 'tentative'
  | 'unscheduled';

export type PriorityLevel = 'none' | 'low' | 'medium' | 'high';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived';
export type MilestoneStatus = 'pending' | 'completed';
export type SessionStatus = 'scheduled' | 'in_progress' | 'completed' | 'missed' | 'cancelled';

export type NavSection =
  | 'today'
  | 'plan'
  | 'calendar'
  | 'inbox'
  | 'projects'
  | 'academic'
  | 'routines'
  | 'insights'
  | 'connections'
  | 'settings';

export type ExternalProvider =
  | 'canvas_ics'
  | 'canvas_api'
  | 'gmail'
  | 'google_calendar'
  | 'outlook'
  | 'ics_feed'
  | 'email_paste';

export interface ExternalSourceMeta {
  provider: ExternalProvider;
  connectionId: string;
  externalId: string;
  externalUrl?: string;
  courseName?: string;
  sender?: string;
  lastSyncedAt: string;
  previousDeadline?: string;
  removedAt?: string;
  hasDeadlineConflict?: boolean;
}

export interface ExternalConnectionConfig {
  feedUrl?: string;
  canvasBaseUrl?: string;
  canvasToken?: string;
  gmailClientId?: string;
  gmailQuery?: string;
  gmailAccountEmail?: string;
  customProxyUrl?: string;
}

export interface ExternalConnection {
  id: string;
  provider: ExternalProvider;
  name: string;
  enabled: boolean;
  spaceId?: string;
  autoImportDeadlines: boolean;
  syncIntervalMinutes: number;
  config: ExternalConnectionConfig;
  lastSyncedAt?: string;
  lastSyncSummary?: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IncomingDeadlineItem {
  id: string;
  connectionId: string;
  provider: ExternalProvider;
  externalId: string;
  externalKey: string;
  title: string;
  description?: string;
  courseName?: string;
  sender?: string;
  externalUrl?: string;
  kind: 'deadline' | 'event';
  deadline?: string;
  deadlineHasTime?: boolean;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  spaceId?: string;
  confidence: 'high' | 'medium' | 'low';
  matchedSnippet?: string;
  status: 'pending' | 'imported' | 'dismissed';
  linkedActivityId?: string;
  detectedAt: string;
  updatedAt: string;
}

export type CalendarViewMode =
  | 'day'
  | 'week'
  | 'timeline'
  | 'month'
  | 'year'
  | 'agenda'
  | 'availability'
  | 'workload';

export type DashboardSectionId =
  | 'now_next'
  | 'daily_actions'
  | 'needs_attention'
  | 'daily_board'
  | 'timeline'
  | 'priorities'
  | 'deadlines'
  | 'projects';

export interface DashboardSectionPref {
  id: DashboardSectionId;
  visible: boolean;
}

export interface ReminderPreferences {
  enabled: boolean;
  browserNotifications: boolean;
  eventLeadMinutes: number;
  deadlineLeadHours: number;
  dailyPlanTime?: string; // HH:mm
  weeklyPlanDay?: number; // 0..6
  quietHours: HoursRange;
}

export interface CloudSyncPreferences {
  enabled: boolean;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  userEmail?: string;
  lastSyncedAt?: string;
}

export interface AcademicTerm {
  id: string;
  name: string;
  academicYear: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  isActive: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CourseLink {
  label: string;
  url: string;
}

export interface Course {
  id: string;
  termId?: string;
  spaceId: string;
  categoryId?: string;
  code: string;
  name: string;
  instructor?: string;
  color: string;
  scheduleSummary?: string;
  links: CourseLink[];
  notes?: string;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityTemplateStep {
  title: string;
  durationMinutes: number;
}

export interface ActivityTemplate {
  id: string;
  kind: 'quick_capture' | 'assignment_prep';
  name: string;
  defaultTitle?: string;
  type: ActivityType;
  schedulingType: SchedulingType;
  estimatedDuration?: number;
  spaceId?: string;
  energyLevel?: EnergyLevel;
  steps?: ActivityTemplateStep[];
  createdAt: string;
}

export type SyncEntityType =
  | 'activity'
  | 'session'
  | 'project'
  | 'milestone'
  | 'lifeSpace'
  | 'course'
  | 'term';

export interface SyncOutboxEntry {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: 'upsert' | 'delete';
  payloadJson: string;
  recordVersion: number;
  updatedAt: string;
  syncedAt?: string;
}

export interface SyncConflictRecord {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  title: string;
  localJson: string;
  remoteJson: string;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
  status: 'open' | 'resolved_local' | 'resolved_remote' | 'merged';
  detectedAt: string;
  resolvedAt?: string;
}

export interface DeliveredReminder {
  id: string;
  targetKey: string;
  kind: 'event' | 'deadline' | 'daily_plan' | 'weekly_plan' | 'conflict';
  deliveredAt: string;
}

export type ThemeId =
  | 'matcha'
  | 'midnight'
  | 'paper'
  | 'ocean'
  | 'lavender'
  | 'sakura'
  | 'terracotta'
  | 'forest'
  | 'espresso'
  | 'velvet'
  | 'custom';

export interface CustomThemePalette {
  bg: string;
  sidebar: string;
  surface: string;
  ink: string;
  accent: string;
  danger?: string;
  warning?: string;
}

export interface CustomTheme {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  palette: CustomThemePalette;
  createdAt: string;
  updatedAt: string;
}
export type DensityMode = 'comfortable' | 'compact';
export type FontScaleMode = 'small' | 'default' | 'large';
export type TimeFormatMode = '12h' | '24h';
export type RecurrenceFrequency = 'daily' | 'weekly' | 'monthly';
export type RecurrenceKind = 'calendar' | 'frequency';
export type RecurrenceEditScope = 'single' | 'future' | 'all';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Activity {
  id: string;
  title: string;
  description?: string;
  location?: string;
  type: ActivityType;
  status: ActivityStatus;
  schedulingType: SchedulingType;
  priority: PriorityLevel;
  spaceId?: string;
  categoryId?: string;
  projectId?: string;
  milestoneId?: string;
  courseId?: string;
  termId?: string;
  /** Optional prerequisite activity IDs that should be finished first */
  dependsOnActivityIds?: string[];
  /** Optional per-activity reminder override in minutes */
  reminderMinutesBefore?: number;
  /** Monotonic version counter used for cross-device conflict detection */
  version?: number;
  deletedAt?: string;
  /** Estimated total duration in minutes */
  estimatedDuration?: number;
  /** Actual recorded duration in minutes (accumulated from sessions + focus timer) */
  actualDuration: number;
  /** ISO timestamp (if deadlineHasTime) or YYYY-MM-DD (if date-only) */
  deadline?: string;
  deadlineHasTime?: boolean;
  /** Optional local date YYYY-MM-DD for flexible / un-timed day placement */
  preferredDate?: string;
  /** Earliest start HH:mm for time_window scheduling */
  earliestStart?: string;
  /** Latest end HH:mm for time_window scheduling */
  latestEnd?: string;
  isAllDay?: boolean;
  energyLevel?: EnergyLevel;
  recurrenceRuleId?: string;
  subtasks: Subtask[];
  blocksAvailability?: boolean;
  /** Unique key `${connectionId}:${externalId}` for idempotent external sync */
  externalKey?: string;
  externalSource?: ExternalSourceMeta;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
  archivedAt?: string;
}

export interface ScheduledSession {
  id: string;
  /** Single source of truth reference to Activity */
  activityId: string;
  /** ISO-8601 timestamp */
  startTime: string;
  /** ISO-8601 timestamp */
  endTime: string;
  timeZone: string;
  actualDuration?: number;
  status: SessionStatus;
  isFixed: boolean;
  blocksAvailability: boolean;
  isAllDay?: boolean;
  /** YYYY-MM-DD if materialized from a recurrence rule exception */
  recurrenceInstanceDate?: string;
  notes?: string;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LifeSpace {
  id: string;
  name: string;
  description?: string;
  color: string;
  icon: string;
  weeklyBudgetMinutes?: number;
  sortOrder: number;
  isSample?: boolean;
  archivedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  spaceId: string;
  parentCategoryId?: string;
  name: string;
  color?: string;
  icon?: string;
  sortOrder: number;
  isSample?: boolean;
}

export interface Project {
  id: string;
  spaceId?: string;
  title: string;
  description?: string;
  notes?: string;
  startDate?: string; // YYYY-MM-DD
  targetDate?: string; // YYYY-MM-DD
  status: ProjectStatus;
  color: string;
  icon: string;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  targetDate?: string; // YYYY-MM-DD
  status: MilestoneStatus;
  sortOrder: number;
  isSample?: boolean;
}

export interface RecurrenceException {
  /** YYYY-MM-DD local date of the original instance */
  date: string;
  action: 'skip' | 'modify' | 'complete';
  overrideStartTime?: string; // ISO
  overrideEndTime?: string; // ISO
  overrideTitle?: string;
  overrideLocation?: string;
  overrideDescription?: string;
  completedAt?: string;
  actualDuration?: number;
}

export interface RecurrenceRule {
  id: string;
  activityId: string;
  kind: RecurrenceKind;
  frequency: RecurrenceFrequency;
  interval: number;
  /** 0 = Sunday ... 6 = Saturday */
  selectedDays: number[];
  /** For frequency-based routines (e.g., 3 times per week) */
  timesPerPeriod?: number;
  /** Start date YYYY-MM-DD */
  startDate: string;
  /** Local clock start time HH:mm (for calendar recurrences) */
  startTime?: string;
  durationMinutes: number;
  /** Optional inclusive end date YYYY-MM-DD */
  endDate?: string;
  occurrenceLimit?: number;
  exceptions: RecurrenceException[];
  /** Logged completion dates YYYY-MM-DD for frequency routines */
  completedDates?: string[];
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProtectedTimeBlock {
  id: string;
  label: string;
  /** 0 = Sunday ... 6 = Saturday */
  days: number[];
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  enabled: boolean;
}

export interface HoursRange {
  start: string; // HH:mm
  end: string; // HH:mm
}

export interface UserPreferences {
  id: 'default';
  userName: string;
  theme: ThemeId;
  accentColor?: string;
  customThemes?: CustomTheme[];
  activeCustomThemeId?: string;
  timeZone: string;
  /** 0 = Sunday, 1 = Monday */
  weekStart: 0 | 1;
  timeFormat: TimeFormatMode;
  defaultCalendarView: CalendarViewMode;
  visibleHours: HoursRange;
  collapseSleepingHours: boolean;
  planningHours: HoursRange;
  protectedTime: ProtectedTimeBlock[];
  travelBufferMinutes: number;
  informationDensity: DensityMode;
  sidebarCollapsed: boolean;
  reducedMotion: boolean;
  fontScale: FontScaleMode;
  sampleDataDismissed?: boolean;
  tutorialCompleted?: boolean;
  dashboardSections?: DashboardSectionPref[];
  recentSpaceIds?: string[];
  recentProjectIds?: string[];
  recentDurations?: number[];
  reminders?: ReminderPreferences;
  cloudSync?: CloudSyncPreferences;
  updatedAt: string;
}

export interface DailyReflection {
  id: string; // YYYY-MM-DD
  date: string; // YYYY-MM-DD
  notes: string;
  /** Max 3 Activity IDs */
  priorityActivityIds: string[];
  tomorrowPriorityIds: string[];
  mood?: 'calm' | 'focused' | 'energized' | 'tired' | 'scattered';
  createdAt: string;
  updatedAt: string;
}

export interface FocusSessionRecord {
  id: string;
  activityId: string;
  sessionId?: string;
  startedAt: string;
  endedAt: string;
  durationMinutes: number;
  completed: boolean;
}

/** Materialized calendar display item joining Activity + Session or Recurrence occurrence */
export interface CalendarBlockItem {
  key: string;
  kind: 'session' | 'recurrence';
  activityId: string;
  activity: Activity;
  sessionId?: string;
  session?: ScheduledSession;
  recurrenceRuleId?: string;
  recurrenceInstanceDate?: string;
  start: Date;
  end: Date;
  isAllDay: boolean;
  isFixed: boolean;
  blocksAvailability: boolean;
  status: SessionStatus;
  title: string;
  location?: string;
  description?: string;
  spaceColor: string;
  schedulingType: SchedulingType;
}

export interface TimeInterval {
  start: Date;
  end: Date;
}

export interface AvailableSlot {
  start: Date;
  end: Date;
  durationMinutes: number;
  dateKey: string;
  score?: number;
  reason?: string;
}

export interface ParsedQuickCapture {
  raw: string;
  title: string;
  type: ActivityType;
  schedulingType: SchedulingType;
  date?: Date;
  startTime?: Date;
  endTime?: Date;
  estimatedDuration?: number;
  deadline?: string;
  deadlineHasTime?: boolean;
  isAllDay?: boolean;
  recurrence?: {
    kind: RecurrenceKind;
    frequency: RecurrenceFrequency;
    interval: number;
    selectedDays: number[];
    timesPerPeriod?: number;
  };
  confidenceNotes: string[];
  uncertain?: boolean;
  uncertaintyReason?: string;
  earliestStart?: string;
  latestEnd?: string;
}

export interface TempoBackupPayload {
  schemaVersion: 1;
  exportedAt: string;
  app: 'Tempo';
  data: {
    activities: Activity[];
    scheduledSessions: ScheduledSession[];
    lifeSpaces: LifeSpace[];
    categories: Category[];
    projects: Project[];
    milestones: Milestone[];
    recurrenceRules: RecurrenceRule[];
    userPreferences: UserPreferences[];
    dailyReflections: DailyReflection[];
    focusSessions: FocusSessionRecord[];
    externalConnections?: ExternalConnection[];
    incomingDeadlines?: IncomingDeadlineItem[];
    academicTerms?: AcademicTerm[];
    courses?: Course[];
    activityTemplates?: ActivityTemplate[];
  };
}
