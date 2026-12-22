import { useEffect } from 'react';
import { format } from 'date-fns';
import { db } from '@/services/database/db';
import { createId, getDeadlineDate, getDeviceTimeZone } from '@/lib/utils';
import type {
  Activity,
  ExternalConnection,
  ScheduledSession,
} from '@/types/domain';
import { fetchIcsConnectionItems } from './icsConnector';
import { fetchCanvasApiItems } from './canvasApiConnector';
import { fetchGmailDeadlineItems, getCachedGmailToken } from './gmailConnector';
import type { DetectedExternalItem } from './types';

export interface SyncResult {
  totalFound: number;
  importedCount: number;
  updatedCount: number;
  queuedCount: number;
  minDate?: string;
  maxDate?: string;
}

export function computeItemsDateSpan(items: DetectedExternalItem[]): {
  minDate?: string;
  maxDate?: string;
} {
  let minMs = Infinity;
  let maxMs = -Infinity;
  for (const item of items) {
    const raw = item.kind === 'deadline' ? item.deadline : item.startTime;
    if (!raw) continue;
    const d = getDeadlineDate(raw, item.kind === 'deadline' ? item.deadlineHasTime : true);
    if (!d) continue;
    const ms = d.getTime();
    if (ms < minMs) minMs = ms;
    if (ms > maxMs) maxMs = ms;
  }
  if (!Number.isFinite(minMs) || !Number.isFinite(maxMs)) return {};
  return {
    minDate: new Date(minMs).toISOString(),
    maxDate: new Date(maxMs).toISOString(),
  };
}

async function createOrUpdateActivityFromItem(
  connection: ExternalConnection,
  item: DetectedExternalItem,
  externalKey: string,
  now: string,
): Promise<{ activityId: string; created: boolean }> {
  const existing = await db.activities.where('externalKey').equals(externalKey).first();

  if (existing) {
    const previousDeadline = existing.deadline;
    const nextDeadline = item.kind === 'deadline' ? item.deadline : existing.deadline;
    const deadlineChanged = Boolean(
      item.kind === 'deadline' && previousDeadline && nextDeadline && previousDeadline !== nextDeadline,
    );

    // Check whether any linked work session now ends after the updated deadline
    let hasDeadlineConflict = existing.externalSource?.hasDeadlineConflict;
    if (deadlineChanged && nextDeadline) {
      const nextDlDate = getDeadlineDate(nextDeadline, item.deadlineHasTime);
      const linkedSessions = await db.scheduledSessions
        .where('activityId')
        .equals(existing.id)
        .toArray();
      hasDeadlineConflict = nextDlDate
        ? linkedSessions.some(
            (s) => s.status !== 'cancelled' && new Date(s.endTime).getTime() > nextDlDate.getTime(),
          )
        : false;
    }

    // Update title/deadline/source in place while preserving user notes, subtasks, priorities, estimated effort & sessions
    await db.activities.update(existing.id, {
      title: item.title,
      deadline: nextDeadline,
      deadlineHasTime:
        item.kind === 'deadline' ? item.deadlineHasTime : existing.deadlineHasTime,
      externalSource: {
        provider: connection.provider,
        connectionId: connection.id,
        externalId: item.externalId,
        externalUrl: item.externalUrl,
        courseName: item.courseName,
        sender: item.sender,
        lastSyncedAt: now,
        previousDeadline: deadlineChanged ? previousDeadline : existing.externalSource?.previousDeadline,
        hasDeadlineConflict,
        removedAt: undefined,
      },
      updatedAt: now,
    });

    if (item.kind === 'event' && item.startTime && item.endTime) {
      const existingSess = await db.scheduledSessions.where('activityId').equals(existing.id).first();
      if (existingSess) {
        await db.scheduledSessions.update(existingSess.id, {
          startTime: item.startTime,
          endTime: item.endTime,
          isAllDay: Boolean(item.isAllDay),
          updatedAt: now,
        });
      }
    }

    return { activityId: existing.id, created: false };
  }

  const actId = createId('act');
  const activity: Activity = {
    id: actId,
    title: item.title,
    description: item.description,
    type: item.kind === 'deadline' ? 'deadline' : 'event',
    status: 'todo',
    schedulingType: item.kind === 'deadline' ? 'deadline' : 'fixed',
    priority: item.kind === 'deadline' ? 'medium' : 'none',
    spaceId: connection.spaceId,
    deadline: item.kind === 'deadline' ? item.deadline : undefined,
    deadlineHasTime: item.kind === 'deadline' ? item.deadlineHasTime : undefined,
    isAllDay: item.isAllDay,
    blocksAvailability: item.kind === 'event',
    subtasks: [],
    actualDuration: 0,
    externalKey,
    externalSource: {
      provider: connection.provider,
      connectionId: connection.id,
      externalId: item.externalId,
      externalUrl: item.externalUrl,
      courseName: item.courseName,
      sender: item.sender,
      lastSyncedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  };

  await db.activities.put(activity);

  if (item.kind === 'event' && item.startTime && item.endTime) {
    const sess: ScheduledSession = {
      id: createId('sess'),
      activityId: actId,
      startTime: item.startTime,
      endTime: item.endTime,
      timeZone: getDeviceTimeZone(),
      status: 'scheduled',
      isFixed: true,
      blocksAvailability: true,
      isAllDay: Boolean(item.isAllDay),
      createdAt: now,
      updatedAt: now,
    };
    await db.scheduledSessions.put(sess);
  }

  return { activityId: actId, created: true };
}

/**
 * Deduplicates and upserts detected items for a given connection.
 * Respects dismissed items, updates existing synced activities without duplicating,
 * and either auto-imports directly into Tempo or queues them in `incomingDeadlines`.
 */
export async function upsertDetectedItems(
  connection: ExternalConnection,
  items: DetectedExternalItem[],
): Promise<SyncResult> {
  const now = new Date().toISOString();
  let importedCount = 0;
  let updatedCount = 0;
  let queuedCount = 0;

  await db.transaction(
    'rw',
    [db.activities, db.scheduledSessions, db.incomingDeadlines],
    async () => {
      for (const item of items) {
        const externalKey = `${connection.id}:${item.externalId}`;
        const existingIncoming = await db.incomingDeadlines
          .where('externalKey')
          .equals(externalKey)
          .first();

        // Never resurrect an item the user explicitly dismissed
        if (existingIncoming?.status === 'dismissed') continue;

        if (connection.autoImportDeadlines || existingIncoming?.status === 'imported') {
          const { activityId, created } = await createOrUpdateActivityFromItem(
            connection,
            item,
            externalKey,
            now,
          );
          if (created) importedCount++;
          else updatedCount++;

          await db.incomingDeadlines.put({
            id: existingIncoming?.id ?? createId('inc'),
            connectionId: connection.id,
            provider: connection.provider,
            externalId: item.externalId,
            externalKey,
            title: item.title,
            description: item.description,
            courseName: item.courseName,
            sender: item.sender,
            externalUrl: item.externalUrl,
            kind: item.kind,
            deadline: item.deadline,
            deadlineHasTime: item.deadlineHasTime,
            startTime: item.startTime,
            endTime: item.endTime,
            isAllDay: item.isAllDay,
            spaceId: connection.spaceId,
            confidence: item.confidence,
            matchedSnippet: item.matchedSnippet,
            status: 'imported',
            linkedActivityId: activityId,
            detectedAt: existingIncoming?.detectedAt ?? now,
            updatedAt: now,
          });
        } else {
          // Queue for user review in Connections -> Pending Deadlines
          await db.incomingDeadlines.put({
            id: existingIncoming?.id ?? createId('inc'),
            connectionId: connection.id,
            provider: connection.provider,
            externalId: item.externalId,
            externalKey,
            title: item.title,
            description: item.description,
            courseName: item.courseName,
            sender: item.sender,
            externalUrl: item.externalUrl,
            kind: item.kind,
            deadline: item.deadline,
            deadlineHasTime: item.deadlineHasTime,
            startTime: item.startTime,
            endTime: item.endTime,
            isAllDay: item.isAllDay,
            spaceId: connection.spaceId,
            confidence: item.confidence,
            matchedSnippet: item.matchedSnippet,
            status: 'pending',
            detectedAt: existingIncoming?.detectedAt ?? now,
            updatedAt: now,
          });
          if (!existingIncoming) queuedCount++;
        }
      }
    },
  );

  const span = computeItemsDateSpan(items);
  return {
    totalFound: items.length,
    importedCount,
    updatedCount,
    queuedCount,
    ...span,
  };
}

export async function markRemovedExternalItems(
  connectionId: string,
  seenExternalKeys: Set<string>,
): Promise<number> {
  const now = new Date().toISOString();
  const linked = await db.activities
    .filter((a) => a.externalSource?.connectionId === connectionId)
    .toArray();
  let removedCount = 0;
  for (const act of linked) {
    if (!act.externalKey) continue;
    if (!seenExternalKeys.has(act.externalKey) && !act.externalSource?.removedAt) {
      await db.activities.update(act.id, {
        externalSource: {
          ...act.externalSource!,
          removedAt: now,
        },
        updatedAt: now,
      });
      removedCount++;
    }
  }
  return removedCount;
}

export async function syncConnection(
  connectionId: string,
  options?: { gmailAccessToken?: string },
): Promise<SyncResult> {
  const connection = await db.externalConnections.get(connectionId);
  if (!connection) throw new Error('Connection not found.');

  const now = new Date().toISOString();
  try {
    let items: DetectedExternalItem[] = [];
    if (
      connection.provider === 'canvas_ics' ||
      connection.provider === 'ics_feed' ||
      connection.provider === 'google_calendar' ||
      connection.provider === 'outlook'
    ) {
      items = await fetchIcsConnectionItems(connection);
    } else if (connection.provider === 'canvas_api') {
      items = await fetchCanvasApiItems(connection);
    } else if (connection.provider === 'gmail') {
      const token = options?.gmailAccessToken ?? getCachedGmailToken();
      if (!token) {
        throw new Error('Gmail requires re-authentication. Click "Sign in & Sync" to scan your inbox.');
      }
      items = await fetchGmailDeadlineItems(connection, token);
    }

    const result = await upsertDetectedItems(connection, items);
    // Mark disappeared external records without deleting local user notes/subtasks/sessions
    if (
      connection.provider === 'canvas_ics' ||
      connection.provider === 'canvas_api' ||
      connection.provider === 'ics_feed'
    ) {
      const seenKeys = new Set(items.map((it) => `${connection.id}:${it.externalId}`));
      await markRemovedExternalItems(connection.id, seenKeys);
    }
    const spanLabel =
      result.minDate && result.maxDate
        ? ` (${format(new Date(result.minDate), 'MMM d, yyyy')} – ${format(new Date(result.maxDate), 'MMM d, yyyy')})`
        : '';
    const parts: string[] = [];
    if (result.importedCount) parts.push(`${result.importedCount} added`);
    if (result.updatedCount) parts.push(`${result.updatedCount} updated`);
    if (result.queuedCount) parts.push(`${result.queuedCount} awaiting review`);
    const countLabel = `${result.totalFound} item${result.totalFound === 1 ? '' : 's'}${spanLabel}`;
    const summary = parts.length > 0 ? `${countLabel} · ${parts.join(' · ')}` : `${countLabel} · Up to date`;

    await db.externalConnections.update(connectionId, {
      lastSyncedAt: now,
      lastSyncSummary: summary,
      lastError: undefined,
      updatedAt: now,
    });
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed';
    await db.externalConnections.update(connectionId, {
      lastError: message,
      updatedAt: now,
    });
    throw err;
  }
}

export async function approveIncomingDeadline(incomingId: string): Promise<string | undefined> {
  const inc = await db.incomingDeadlines.get(incomingId);
  if (!inc) return undefined;
  const conn = await db.externalConnections.get(inc.connectionId);
  const now = new Date().toISOString();

  const pseudoConn: ExternalConnection = conn ?? {
    id: inc.connectionId,
    provider: inc.provider,
    name: 'External source',
    enabled: true,
    spaceId: inc.spaceId,
    autoImportDeadlines: true,
    syncIntervalMinutes: 0,
    config: {},
    createdAt: now,
    updatedAt: now,
  };

  let linkedId: string | undefined;
  await db.transaction('rw', [db.activities, db.scheduledSessions, db.incomingDeadlines], async () => {
    const res = await createOrUpdateActivityFromItem(pseudoConn, inc, inc.externalKey, now);
    linkedId = res.activityId;
    await db.incomingDeadlines.update(inc.id, {
      status: 'imported',
      linkedActivityId: linkedId,
      updatedAt: now,
    });
  });

  return linkedId;
}

export async function approveAllPending(): Promise<number> {
  const pending = await db.incomingDeadlines.where('status').equals('pending').toArray();
  for (const inc of pending) {
    await approveIncomingDeadline(inc.id);
  }
  return pending.length;
}

export async function dismissIncomingDeadline(incomingId: string): Promise<void> {
  await db.incomingDeadlines.update(incomingId, {
    status: 'dismissed',
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteConnection(
  connectionId: string,
  removeSyncedActivities = false,
): Promise<void> {
  await db.transaction(
    'rw',
    [db.externalConnections, db.incomingDeadlines, db.activities, db.scheduledSessions],
    async () => {
      await db.externalConnections.delete(connectionId);
      await db.incomingDeadlines.where('connectionId').equals(connectionId).delete();
      if (removeSyncedActivities) {
        const linked = await db.activities
          .filter((a) => a.externalSource?.connectionId === connectionId)
          .toArray();
        for (const a of linked) {
          await db.scheduledSessions.where('activityId').equals(a.id).delete();
          await db.activities.delete(a.id);
        }
      }
    },
  );
}

/**
 * Ensures a virtual connection record exists for instant pasted email/syllabus/ICS imports.
 */
export async function importDetectedItemsDirectly(
  items: DetectedExternalItem[],
  options: {
    provider?: ExternalConnection['provider'];
    name?: string;
    spaceId?: string;
    autoAdd?: boolean;
  } = {},
): Promise<SyncResult> {
  const now = new Date().toISOString();
  const provider = options.provider ?? 'email_paste';
  const connId = `conn_manual_${provider}`;
  let conn = await db.externalConnections.get(connId);
  if (!conn) {
    conn = {
      id: connId,
      provider,
      name: options.name ?? 'Email & Syllabus Scanner',
      enabled: false,
      spaceId: options.spaceId,
      autoImportDeadlines: options.autoAdd ?? true,
      syncIntervalMinutes: 0,
      config: {},
      createdAt: now,
      updatedAt: now,
    };
    await db.externalConnections.put(conn);
  }
  const effective: ExternalConnection = {
    ...conn,
    spaceId: options.spaceId ?? conn.spaceId,
    autoImportDeadlines: options.autoAdd ?? true,
  };
  const result = await upsertDetectedItems(effective, items);
  await db.externalConnections.update(connId, {
    lastSyncedAt: now,
    lastSyncSummary: `${result.importedCount} added · ${result.updatedCount} updated`,
    updatedAt: now,
  });
  return result;
}

/**
 * Subtle foreground background-sync hook mounted in AppShell.
 * Syncs enabled ICS/Canvas API feeds when online & past their configured interval.
 */
export function useBackgroundAutoSync() {
  useEffect(() => {
    let cancelled = false;
    const checkAndSync = async () => {
      if (cancelled || typeof navigator !== 'undefined' && !navigator.onLine) return;
      const conns = await db.externalConnections.toArray();
      const nowMs = Date.now();
      for (const c of conns) {
        if (!c.enabled || c.syncIntervalMinutes <= 0) continue;
        if (c.provider === 'gmail' && !getCachedGmailToken()) continue;
        if (c.provider === 'email_paste') continue;
        const lastMs = c.lastSyncedAt ? new Date(c.lastSyncedAt).getTime() : 0;
        if (nowMs - lastMs >= c.syncIntervalMinutes * 60_000) {
          try {
            await syncConnection(c.id);
          } catch {
            // Errors are recorded directly on c.lastError for display in Connections
          }
        }
      }
    };

    const initialTimer = window.setTimeout(() => void checkAndSync(), 4000);
    const interval = window.setInterval(() => void checkAndSync(), 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, []);
}
