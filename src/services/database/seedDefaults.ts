import { getDeviceTimeZone } from '@/lib/utils';
import type {
  ActivityTemplate,
  Category,
  DashboardSectionPref,
  LifeSpace,
  UserPreferences,
} from '@/types/domain';
import { db } from './db';

export const DEFAULT_DASHBOARD_SECTIONS: DashboardSectionPref[] = [
  { id: 'now_next', visible: true },
  { id: 'daily_actions', visible: true },
  { id: 'needs_attention', visible: true },
  { id: 'daily_board', visible: true },
  { id: 'timeline', visible: true },
  { id: 'priorities', visible: true },
  { id: 'deadlines', visible: true },
  { id: 'projects', visible: true },
];

export function buildDefaultPreferences(): UserPreferences {
  return {
    id: 'default',
    userName: '',
    theme: 'matcha',
    customThemes: [],
    timeZone: getDeviceTimeZone(),
    weekStart: 1,
    timeFormat: '12h',
    defaultCalendarView: 'week',
    visibleHours: { start: '06:00', end: '23:00' },
    collapseSleepingHours: true,
    planningHours: { start: '08:00', end: '21:00' },
    protectedTime: [
      {
        id: 'prot_sleep_winddown',
        label: 'Rest & wind-down',
        days: [0, 1, 2, 3, 4, 5, 6],
        startTime: '21:00',
        endTime: '23:59',
        enabled: true,
      },
      {
        id: 'prot_morning_routine',
        label: 'Slow morning',
        days: [0, 6],
        startTime: '08:00',
        endTime: '10:00',
        enabled: true,
      },
    ],
    travelBufferMinutes: 10,
    informationDensity: 'comfortable',
    sidebarCollapsed: false,
    reducedMotion: false,
    fontScale: 'default',
    sampleDataDismissed: false,
    tutorialCompleted: false,
    dashboardSections: DEFAULT_DASHBOARD_SECTIONS,
    recentSpaceIds: [],
    recentProjectIds: [],
    recentDurations: [30, 45, 60, 90, 120],
    reminders: {
      enabled: true,
      browserNotifications: false,
      eventLeadMinutes: 15,
      deadlineLeadHours: 24,
      dailyPlanTime: '08:30',
      weeklyPlanDay: 0,
      quietHours: { start: '22:00', end: '07:00' },
    },
    cloudSync: {
      enabled: false,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function buildStarterLifeSpaces(): { spaces: LifeSpace[]; categories: Category[] } {
  const now = new Date().toISOString();
  const spaces: LifeSpace[] = [
    {
      id: 'space_academic',
      name: 'Academic',
      description: 'Classes, coursework, exams, and research',
      color: '#5B7C65',
      icon: 'GraduationCap',
      weeklyBudgetMinutes: 20 * 60,
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'space_projects',
      name: 'Personal Projects',
      description: 'Software builds, portfolio, learning, and creative work',
      color: '#5B7894',
      icon: 'Code2',
      weeklyBudgetMinutes: 12 * 60,
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'space_personal',
      name: 'Personal Life',
      description: 'Health, fitness, errands, rest, and everyday life',
      color: '#B57B4A',
      icon: 'Leaf',
      weeklyBudgetMinutes: 10 * 60,
      sortOrder: 2,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'space_social',
      name: 'Social',
      description: 'Friends, family, gatherings, and birthdays',
      color: '#8E6B9E',
      icon: 'Users',
      weeklyBudgetMinutes: 6 * 60,
      sortOrder: 3,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const categories: Category[] = [
    { id: 'cat_classes', spaceId: 'space_academic', name: 'Classes', sortOrder: 0 },
    { id: 'cat_assignments', spaceId: 'space_academic', name: 'Assignments', sortOrder: 1 },
    { id: 'cat_exams', spaceId: 'space_academic', name: 'Examinations', sortOrder: 2 },
    { id: 'cat_dev', spaceId: 'space_projects', name: 'Software Dev', sortOrder: 0 },
    { id: 'cat_portfolio', spaceId: 'space_projects', name: 'Portfolio', sortOrder: 1 },
    { id: 'cat_learning', spaceId: 'space_projects', name: 'Learning', sortOrder: 2 },
    { id: 'cat_health', spaceId: 'space_personal', name: 'Health & Fitness', sortOrder: 0 },
    { id: 'cat_errands', spaceId: 'space_personal', name: 'Errands', sortOrder: 1 },
    { id: 'cat_hobbies', spaceId: 'space_personal', name: 'Hobbies', sortOrder: 2 },
    { id: 'cat_friends', spaceId: 'space_social', name: 'Friends', sortOrder: 0 },
    { id: 'cat_family', spaceId: 'space_social', name: 'Family', sortOrder: 1 },
  ];

  return { spaces, categories };
}

export function buildStarterTemplates(): ActivityTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl_prep_programming',
      kind: 'assignment_prep',
      name: 'Programming Assignment',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 240,
      spaceId: 'space_academic',
      energyLevel: 'high',
      steps: [
        { title: 'Read spec & design approach', durationMinutes: 30 },
        { title: 'Implement core solution', durationMinutes: 120 },
        { title: 'Test edge cases & debug', durationMinutes: 60 },
        { title: 'Clean up & submit', durationMinutes: 30 },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_prep_lab',
      kind: 'assignment_prep',
      name: 'Laboratory Report',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 180,
      spaceId: 'space_academic',
      energyLevel: 'medium',
      steps: [
        { title: 'Organize measurements & data tables', durationMinutes: 45 },
        { title: 'Draft analysis & figures', durationMinutes: 75 },
        { title: 'Write conclusion & proofread', durationMinutes: 60 },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_prep_paper',
      kind: 'assignment_prep',
      name: 'Research Paper',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 360,
      spaceId: 'space_academic',
      energyLevel: 'high',
      steps: [
        { title: 'Gather sources & outline thesis', durationMinutes: 90 },
        { title: 'Write first full draft', durationMinutes: 150 },
        { title: 'Revise arguments & citations', durationMinutes: 90 },
        { title: 'Final proofread & export', durationMinutes: 30 },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_prep_exam',
      kind: 'assignment_prep',
      name: 'Examination Prep',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 300,
      spaceId: 'space_academic',
      energyLevel: 'high',
      steps: [
        { title: 'Review syllabus & key concepts', durationMinutes: 60 },
        { title: 'Summarize notes & formulas', durationMinutes: 90 },
        { title: 'Practice problems / mock test', durationMinutes: 120 },
        { title: 'Quick weak-spot recap', durationMinutes: 30 },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_prep_presentation',
      kind: 'assignment_prep',
      name: 'Presentation',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 180,
      spaceId: 'space_academic',
      energyLevel: 'medium',
      steps: [
        { title: 'Outline narrative & slide flow', durationMinutes: 45 },
        { title: 'Design slides & visuals', durationMinutes: 90 },
        { title: 'Rehearse timing & Q&A', durationMinutes: 45 },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_prep_group',
      kind: 'assignment_prep',
      name: 'Group Project',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 240,
      spaceId: 'space_academic',
      energyLevel: 'medium',
      steps: [
        { title: 'Align scope & divide tasks', durationMinutes: 30 },
        { title: 'Complete individual deliverable', durationMinutes: 120 },
        { title: 'Integrate & review team work', durationMinutes: 60 },
        { title: 'Final polish & submission', durationMinutes: 30 },
      ],
      createdAt: now,
    },
    {
      id: 'tpl_qc_study',
      kind: 'quick_capture',
      name: 'Focused Study Block',
      defaultTitle: 'Study session',
      type: 'task',
      schedulingType: 'flexible',
      estimatedDuration: 90,
      spaceId: 'space_academic',
      energyLevel: 'high',
      createdAt: now,
    },
    {
      id: 'tpl_qc_walk',
      kind: 'quick_capture',
      name: 'Rest / Walk Break',
      defaultTitle: 'Step outside for a walk',
      type: 'personal_plan',
      schedulingType: 'flexible',
      estimatedDuration: 30,
      spaceId: 'space_personal',
      energyLevel: 'low',
      createdAt: now,
    },
  ];
}

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    await db.transaction(
      'rw',
      [db.userPreferences, db.lifeSpaces, db.categories, db.activityTemplates],
      async () => {
        const existingPrefs = await db.userPreferences.get('default');
        if (!existingPrefs) {
          await db.userPreferences.put(buildDefaultPreferences());
        }
        const spaceCount = await db.lifeSpaces.count();
        if (spaceCount === 0) {
          const { spaces, categories } = buildStarterLifeSpaces();
          await db.lifeSpaces.bulkPut(spaces);
          await db.categories.bulkPut(categories);
        }
        const tplCount = await db.activityTemplates.count();
        if (tplCount === 0) {
          await db.activityTemplates.bulkPut(buildStarterTemplates());
        }
      },
    );
  })().finally(() => {
    seedPromise = null;
  });
  return seedPromise;
}
