import { addDays, setHours, setMinutes, startOfDay, startOfWeek } from 'date-fns';
import { getDeviceTimeZone, toDateKey } from '@/lib/utils';
import type {
  Activity,
  DailyReflection,
  Milestone,
  Project,
  RecurrenceRule,
  ScheduledSession,
} from '@/types/domain';
import { db } from './db';
import { ensureSeeded } from './seedDefaults';

function atTime(base: Date, dayOffset: number, hour: number, minute = 0): string {
  const d = addDays(startOfDay(base), dayOffset);
  return setMinutes(setHours(d, hour), minute).toISOString();
}

/**
 * Loads an optional, clearly marked (`isSample: true`) university student week
 * without overwriting or deleting any user-created data.
 */
export async function loadSampleStudentData(anchorDate = new Date()): Promise<void> {
  await ensureSeeded();

  const existingSample = await db.activities.filter((a) => a.isSample === true).count();
  if (existingSample > 0) return;

  const now = new Date().toISOString();
  const tz = getDeviceTimeZone();
  const weekStart = startOfWeek(anchorDate, { weekStartsOn: 1 });
  const today = startOfDay(anchorDate);
  const todayKey = toDateKey(today);

  const projects: Project[] = [
    {
      id: 'sample_proj_portfolio',
      spaceId: 'space_projects',
      title: 'Portfolio Website Refresh',
      description: 'Redesign case studies, interactive typography, and deploy v2.',
      notes: 'Keep animations subtle and fast. Focus on 3 strong engineering case studies.',
      startDate: toDateKey(addDays(today, -10)),
      targetDate: toDateKey(addDays(today, 9)),
      status: 'active',
      color: '#5B7894',
      icon: 'LayoutGrid',
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_proj_paper',
      spaceId: 'space_academic',
      title: 'HCI Research Paper',
      description: 'Literature review and prototype evaluation on calm time interfaces.',
      notes: 'Advisor feedback: tighten section 3 methodology and cite Weiser (1995).',
      startDate: toDateKey(addDays(today, -14)),
      targetDate: toDateKey(addDays(today, 5)),
      status: 'active',
      color: '#5B7C65',
      icon: 'BookOpen',
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const milestones: Milestone[] = [
    {
      id: 'sample_ms_wireframes',
      projectId: 'sample_proj_portfolio',
      title: 'Case study drafts ready',
      targetDate: toDateKey(addDays(today, 2)),
      status: 'completed',
      sortOrder: 0,
      isSample: true,
    },
    {
      id: 'sample_ms_deploy',
      projectId: 'sample_proj_portfolio',
      title: 'Responsive polish & launch',
      targetDate: toDateKey(addDays(today, 9)),
      status: 'pending',
      sortOrder: 1,
      isSample: true,
    },
    {
      id: 'sample_ms_outline',
      projectId: 'sample_proj_paper',
      title: 'Peer review draft',
      targetDate: toDateKey(addDays(today, 2)),
      status: 'pending',
      sortOrder: 0,
      isSample: true,
    },
    {
      id: 'sample_ms_submit',
      projectId: 'sample_proj_paper',
      title: 'Final PDF submission',
      targetDate: toDateKey(addDays(today, 5)),
      status: 'pending',
      sortOrder: 1,
      isSample: true,
    },
  ];

  const activities: Activity[] = [
    {
      id: 'sample_act_algo_class',
      title: 'CS 301 · Algorithms Lecture',
      description: 'Dynamic programming & graph flow review.',
      location: 'Engineering Hall 204',
      type: 'routine',
      status: 'todo',
      schedulingType: 'fixed',
      priority: 'medium',
      spaceId: 'space_academic',
      categoryId: 'cat_classes',
      estimatedDuration: 90,
      actualDuration: 0,
      energyLevel: 'medium',
      recurrenceRuleId: 'sample_rule_algo',
      subtasks: [],
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_portfolio_build',
      title: 'Finish portfolio website',
      description: 'Build responsive project gallery and deploy final build.',
      type: 'task',
      status: 'in_progress',
      schedulingType: 'flexible',
      priority: 'high',
      spaceId: 'space_projects',
      categoryId: 'cat_portfolio',
      projectId: 'sample_proj_portfolio',
      milestoneId: 'sample_ms_deploy',
      estimatedDuration: 360,
      actualDuration: 90,
      energyLevel: 'high',
      subtasks: [
        { id: 'st_1', title: 'Audit mobile breakpoints', completed: true },
        { id: 'st_2', title: 'Polish case study hero visuals', completed: false },
        { id: 'st_3', title: 'Run Lighthouse & deploy', completed: false },
      ],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_study_algo',
      title: 'Study algorithms problem set',
      description: 'Focus on shortest paths and greedy proofs.',
      location: 'Quiet Library Floor 3',
      type: 'task',
      status: 'todo',
      schedulingType: 'flexible',
      priority: 'high',
      spaceId: 'space_academic',
      categoryId: 'cat_assignments',
      estimatedDuration: 120,
      actualDuration: 0,
      energyLevel: 'high',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_paper_deadline',
      title: 'Submit HCI research paper',
      description: 'Upload PDF + appendix to course portal before midnight.',
      type: 'deadline',
      status: 'todo',
      schedulingType: 'deadline',
      priority: 'high',
      spaceId: 'space_academic',
      categoryId: 'cat_assignments',
      projectId: 'sample_proj_paper',
      milestoneId: 'sample_ms_submit',
      deadline: atTime(today, 5, 23, 59),
      deadlineHasTime: true,
      estimatedDuration: 15,
      actualDuration: 0,
      energyLevel: 'low',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_paper_draft',
      title: 'Draft methodology & evaluation section',
      description: 'Write up the 6 participant interviews and synthesis table.',
      type: 'task',
      status: 'in_progress',
      schedulingType: 'flexible',
      priority: 'high',
      spaceId: 'space_academic',
      categoryId: 'cat_assignments',
      projectId: 'sample_proj_paper',
      milestoneId: 'sample_ms_outline',
      estimatedDuration: 240,
      actualDuration: 60,
      deadline: toDateKey(addDays(today, 2)),
      deadlineHasTime: false,
      energyLevel: 'high',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_gym',
      title: 'Gym / strength training',
      description: 'Keep movement consistent without chasing streaks.',
      location: 'Campus Rec Center',
      type: 'routine',
      status: 'todo',
      schedulingType: 'frequency',
      priority: 'medium',
      spaceId: 'space_personal',
      categoryId: 'cat_health',
      estimatedDuration: 60,
      actualDuration: 0,
      energyLevel: 'medium',
      recurrenceRuleId: 'sample_rule_gym',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_coffee',
      title: 'Coffee with Maya & Sam',
      description: 'Catch up after midterms.',
      location: 'Cedar Roasters',
      type: 'personal_plan',
      status: 'todo',
      schedulingType: 'tentative',
      priority: 'low',
      spaceId: 'space_social',
      categoryId: 'cat_friends',
      estimatedDuration: 90,
      actualDuration: 0,
      energyLevel: 'low',
      blocksAvailability: false,
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_overlap_seminar',
      title: 'Optional design systems talk',
      description: 'Streaming live from the design dept.',
      location: 'Online',
      type: 'event',
      status: 'todo',
      schedulingType: 'tentative',
      priority: 'none',
      spaceId: 'space_projects',
      categoryId: 'cat_learning',
      estimatedDuration: 60,
      actualDuration: 0,
      energyLevel: 'low',
      blocksAvailability: true,
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_review_notes',
      title: 'Evening notes review',
      description: '15 minutes to tidy thoughts and close the day calmly.',
      type: 'routine',
      status: 'todo',
      schedulingType: 'fixed',
      priority: 'low',
      spaceId: 'space_academic',
      categoryId: 'cat_classes',
      estimatedDuration: 20,
      actualDuration: 0,
      energyLevel: 'low',
      recurrenceRuleId: 'sample_rule_review',
      subtasks: [],
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_inbox_kotlin',
      title: 'Learn Kotlin basics',
      description: 'Explore coroutines and Android Compose later this semester.',
      type: 'task',
      status: 'backlog',
      schedulingType: 'unscheduled',
      priority: 'low',
      spaceId: 'space_projects',
      categoryId: 'cat_learning',
      estimatedDuration: 180,
      actualDuration: 0,
      energyLevel: 'medium',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_groceries',
      title: 'Buy groceries for the week',
      description: 'Matcha powder, oats, greens, tofu, berries.',
      type: 'task',
      status: 'todo',
      schedulingType: 'unscheduled',
      priority: 'medium',
      spaceId: 'space_personal',
      categoryId: 'cat_errands',
      estimatedDuration: 45,
      actualDuration: 0,
      energyLevel: 'low',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_act_reading',
      title: 'Read chapter on calm technology',
      description: 'Unscheduled cozy reading.',
      type: 'personal_plan',
      status: 'todo',
      schedulingType: 'unscheduled',
      priority: 'none',
      spaceId: 'space_personal',
      categoryId: 'cat_hobbies',
      estimatedDuration: 40,
      actualDuration: 0,
      energyLevel: 'low',
      subtasks: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const recurrenceRules: RecurrenceRule[] = [
    {
      id: 'sample_rule_algo',
      activityId: 'sample_act_algo_class',
      kind: 'calendar',
      frequency: 'weekly',
      interval: 1,
      selectedDays: [1, 3], // Mon & Wed
      startDate: toDateKey(addDays(weekStart, -7)),
      startTime: '09:30',
      durationMinutes: 90,
      exceptions: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_rule_gym',
      activityId: 'sample_act_gym',
      kind: 'frequency',
      frequency: 'weekly',
      interval: 1,
      selectedDays: [],
      timesPerPeriod: 3,
      startDate: toDateKey(weekStart),
      durationMinutes: 60,
      exceptions: [],
      completedDates: [toDateKey(addDays(weekStart, 0))],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_rule_review',
      activityId: 'sample_act_review_notes',
      kind: 'calendar',
      frequency: 'daily',
      interval: 1,
      selectedDays: [0, 1, 2, 3, 4, 5, 6],
      startDate: toDateKey(addDays(today, -3)),
      startTime: '20:00',
      durationMinutes: 20,
      exceptions: [],
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const scheduledSessions: ScheduledSession[] = [
    {
      id: 'sample_sess_portfolio_1',
      activityId: 'sample_act_portfolio_build',
      startTime: atTime(today, 0, 14, 0),
      endTime: atTime(today, 0, 16, 0),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sess_portfolio_2',
      activityId: 'sample_act_portfolio_build',
      startTime: atTime(today, 2, 13, 0),
      endTime: atTime(today, 2, 15, 0),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sess_portfolio_3',
      activityId: 'sample_act_portfolio_build',
      startTime: atTime(today, 4, 15, 0),
      endTime: atTime(today, 4, 17, 0),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sess_study_algo',
      activityId: 'sample_act_study_algo',
      startTime: atTime(today, 1, 14, 0),
      endTime: atTime(today, 1, 16, 0),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sess_paper_draft',
      activityId: 'sample_act_paper_draft',
      startTime: atTime(today, 0, 11, 0),
      endTime: atTime(today, 0, 12, 30),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sess_overlap',
      activityId: 'sample_act_overlap_seminar',
      startTime: atTime(today, 0, 11, 30),
      endTime: atTime(today, 0, 12, 30),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: true,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'sample_sess_coffee',
      activityId: 'sample_act_coffee',
      startTime: atTime(today, 3, 16, 30),
      endTime: atTime(today, 3, 18, 0),
      timeZone: tz,
      status: 'scheduled',
      isFixed: false,
      blocksAvailability: false,
      isSample: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const reflection: DailyReflection = {
    id: todayKey,
    date: todayKey,
    notes: '',
    priorityActivityIds: [
      'sample_act_paper_draft',
      'sample_act_portfolio_build',
      'sample_act_study_algo',
    ],
    tomorrowPriorityIds: [],
    createdAt: now,
    updatedAt: now,
  };

  await db.transaction(
    'rw',
    [
      db.projects,
      db.milestones,
      db.activities,
      db.recurrenceRules,
      db.scheduledSessions,
      db.dailyReflections,
    ],
    async () => {
      await db.projects.bulkPut(projects);
      await db.milestones.bulkPut(milestones);
      await db.activities.bulkPut(activities);
      await db.recurrenceRules.bulkPut(recurrenceRules);
      await db.scheduledSessions.bulkPut(scheduledSessions);
      const existingRef = await db.dailyReflections.get(todayKey);
      if (!existingRef) {
        await db.dailyReflections.put(reflection);
      }
    },
  );
}

export async function removeSampleData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.projects,
      db.milestones,
      db.activities,
      db.recurrenceRules,
      db.scheduledSessions,
      db.dailyReflections,
    ],
    async () => {
      const sampleActIds = (await db.activities.filter((a) => a.isSample === true).toArray()).map(
        (a) => a.id,
      );
      await db.activities.where('id').anyOf(sampleActIds).delete();
      await db.scheduledSessions.filter((s) => s.isSample === true).delete();
      await db.recurrenceRules.filter((r) => r.isSample === true).delete();
      await db.milestones.filter((m) => m.isSample === true).delete();
      await db.projects.filter((p) => p.isSample === true).delete();

      const reflections = await db.dailyReflections.toArray();
      for (const ref of reflections) {
        const cleaned = ref.priorityActivityIds.filter((id) => !sampleActIds.includes(id));
        const cleanedTom = ref.tomorrowPriorityIds.filter((id) => !sampleActIds.includes(id));
        if (
          cleaned.length !== ref.priorityActivityIds.length ||
          cleanedTom.length !== ref.tomorrowPriorityIds.length
        ) {
          await db.dailyReflections.update(ref.id, {
            priorityActivityIds: cleaned,
            tomorrowPriorityIds: cleanedTom,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    },
  );
}
