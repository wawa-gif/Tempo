import { getDeviceTimeZone } from '@/lib/utils';
import type { Category, LifeSpace, UserPreferences } from '@/types/domain';
import { db } from './db';

export function buildDefaultPreferences(): UserPreferences {
  return {
    id: 'default',
    userName: '',
    theme: 'matcha',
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

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = (async () => {
    await db.transaction('rw', db.userPreferences, db.lifeSpaces, db.categories, async () => {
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
    });
  })().finally(() => {
    seedPromise = null;
  });
  return seedPromise;
}
