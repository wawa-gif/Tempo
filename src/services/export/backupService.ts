import { db } from '@/services/database/db';
import type { TempoBackupPayload } from '@/types/domain';

export async function exportTempoBackup(): Promise<TempoBackupPayload> {
  const [
    activities,
    scheduledSessions,
    lifeSpaces,
    categories,
    projects,
    milestones,
    recurrenceRules,
    userPreferences,
    dailyReflections,
    focusSessions,
    externalConnections,
    incomingDeadlines,
    academicTerms,
    courses,
    activityTemplates,
  ] = await Promise.all([
    db.activities.toArray(),
    db.scheduledSessions.toArray(),
    db.lifeSpaces.toArray(),
    db.categories.toArray(),
    db.projects.toArray(),
    db.milestones.toArray(),
    db.recurrenceRules.toArray(),
    db.userPreferences.toArray(),
    db.dailyReflections.toArray(),
    db.focusSessions.toArray(),
    db.externalConnections.toArray(),
    db.incomingDeadlines.toArray(),
    db.academicTerms.toArray(),
    db.courses.toArray(),
    db.activityTemplates.toArray(),
  ]);

  // Never export plaintext API tokens or Supabase keys into backup JSON files
  const sanitizedConnections = externalConnections.map((conn) => ({
    ...conn,
    config: {
      ...conn.config,
      canvasToken: undefined,
    },
  }));
  const sanitizedPrefs = userPreferences.map((p) => ({
    ...p,
    cloudSync: p.cloudSync ? { ...p.cloudSync, supabaseAnonKey: undefined } : undefined,
  }));

  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'Tempo',
    data: {
      activities,
      scheduledSessions,
      lifeSpaces,
      categories,
      projects,
      milestones,
      recurrenceRules,
      userPreferences: sanitizedPrefs,
      dailyReflections,
      focusSessions,
      externalConnections: sanitizedConnections,
      incomingDeadlines,
      academicTerms,
      courses,
      activityTemplates,
    },
  };
}

export function validateTempoBackup(raw: unknown): TempoBackupPayload {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Backup file is not a valid JSON object.');
  }
  const candidate = raw as Partial<TempoBackupPayload>;
  if (candidate.app !== 'Tempo' || candidate.schemaVersion !== 1 || !candidate.data) {
    throw new Error('Unsupported or invalid Tempo backup format.');
  }
  const requiredArrays: (keyof TempoBackupPayload['data'])[] = [
    'activities',
    'scheduledSessions',
    'lifeSpaces',
    'categories',
    'projects',
    'milestones',
    'recurrenceRules',
    'userPreferences',
    'dailyReflections',
    'focusSessions',
  ];
  for (const key of requiredArrays) {
    if (!Array.isArray(candidate.data[key])) {
      throw new Error(`Backup missing valid "${key}" collection.`);
    }
  }
  return candidate as TempoBackupPayload;
}

export async function restoreTempoBackup(
  payload: TempoBackupPayload,
  mode: 'replace' | 'merge' = 'replace',
): Promise<{ activities: number; sessions: number; projects: number }> {
  const validated = validateTempoBackup(payload);
  const { data } = validated;

  await db.transaction(
    'rw',
    [
      db.activities,
      db.scheduledSessions,
      db.lifeSpaces,
      db.categories,
      db.projects,
      db.milestones,
      db.recurrenceRules,
      db.userPreferences,
      db.dailyReflections,
      db.focusSessions,
      db.externalConnections,
      db.incomingDeadlines,
      db.academicTerms,
      db.courses,
      db.activityTemplates,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.activities.clear(),
          db.scheduledSessions.clear(),
          db.lifeSpaces.clear(),
          db.categories.clear(),
          db.projects.clear(),
          db.milestones.clear(),
          db.recurrenceRules.clear(),
          db.userPreferences.clear(),
          db.dailyReflections.clear(),
          db.focusSessions.clear(),
          db.externalConnections.clear(),
          db.incomingDeadlines.clear(),
          db.academicTerms.clear(),
          db.courses.clear(),
          db.activityTemplates.clear(),
        ]);
      }

      if (data.activities.length) await db.activities.bulkPut(data.activities);
      if (data.scheduledSessions.length) await db.scheduledSessions.bulkPut(data.scheduledSessions);
      if (data.lifeSpaces.length) await db.lifeSpaces.bulkPut(data.lifeSpaces);
      if (data.categories.length) await db.categories.bulkPut(data.categories);
      if (data.projects.length) await db.projects.bulkPut(data.projects);
      if (data.milestones.length) await db.milestones.bulkPut(data.milestones);
      if (data.recurrenceRules.length) await db.recurrenceRules.bulkPut(data.recurrenceRules);
      if (data.userPreferences.length) await db.userPreferences.bulkPut(data.userPreferences);
      if (data.dailyReflections.length) await db.dailyReflections.bulkPut(data.dailyReflections);
      if (data.focusSessions.length) await db.focusSessions.bulkPut(data.focusSessions);
      if (data.externalConnections?.length) {
        await db.externalConnections.bulkPut(data.externalConnections);
      }
      if (data.incomingDeadlines?.length) {
        await db.incomingDeadlines.bulkPut(data.incomingDeadlines);
      }
      if (data.academicTerms?.length) {
        await db.academicTerms.bulkPut(data.academicTerms);
      }
      if (data.courses?.length) {
        await db.courses.bulkPut(data.courses);
      }
      if (data.activityTemplates?.length) {
        await db.activityTemplates.bulkPut(data.activityTemplates);
      }
    },
  );

  return {
    activities: data.activities.length,
    sessions: data.scheduledSessions.length,
    projects: data.projects.length,
  };
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
