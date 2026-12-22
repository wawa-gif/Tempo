import { db } from '@/services/database/db';
import { createId } from '@/lib/utils';
import type { SyncConflictRecord, SyncEntityType } from '@/types/domain';

export interface VersionedRecord {
  id: string;
  version?: number;
  updatedAt?: string;
  deletedAt?: string;
}

export interface ConflictCheckResult {
  hasConflict: boolean;
  reason?: string;
}

/**
 * Explicit version + timestamp conflict detector.
 * Never silently overwrites concurrent edits across devices or delete-vs-edit collisions.
 */
export function detectSyncConflict(
  local: VersionedRecord | null | undefined,
  remote: VersionedRecord | null | undefined,
  lastSyncedAt?: string,
): ConflictCheckResult {
  if (!local || !remote) return { hasConflict: false };

  const localVer = local.version ?? 1;
  const remoteVer = remote.version ?? 1;
  const syncMs = lastSyncedAt ? new Date(lastSyncedAt).getTime() : 0;
  const localMs = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
  const remoteMs = remote.updatedAt ? new Date(remote.updatedAt).getTime() : 0;

  if (Boolean(local.deletedAt) !== Boolean(remote.deletedAt)) {
    if (localMs > syncMs && remoteMs > syncMs) {
      return {
        hasConflict: true,
        reason: local.deletedAt
          ? 'Deleted on this device while edited on another.'
          : 'Edited on this device while deleted on another.',
      };
    }
  }

  const bothModifiedAfterSync = syncMs > 0 && localMs > syncMs && remoteMs > syncMs;
  if (bothModifiedAfterSync && (localVer !== remoteVer || localMs !== remoteMs)) {
    return {
      hasConflict: true,
      reason: `Modified on both devices (local v${localVer}, remote v${remoteVer}).`,
    };
  }

  return { hasConflict: false };
}

export async function recordSyncConflict(params: {
  entityType: SyncEntityType;
  entityId: string;
  localSnapshot: Record<string, unknown>;
  remoteSnapshot: Record<string, unknown>;
  reason: string;
}): Promise<SyncConflictRecord> {
  const existing = await db.syncConflicts
    .where('entityId')
    .equals(params.entityId)
    .filter((c) => c.entityType === params.entityType && c.status === 'open')
    .first();

  const now = new Date().toISOString();
  const titleBase =
    (params.localSnapshot.title as string | undefined) ??
    (params.remoteSnapshot.title as string | undefined) ??
    params.entityId;

  const record: SyncConflictRecord = {
    id: existing?.id ?? createId('conf'),
    entityType: params.entityType,
    entityId: params.entityId,
    title: `${titleBase} — ${params.reason}`,
    localJson: JSON.stringify(params.localSnapshot),
    remoteJson: JSON.stringify(params.remoteSnapshot),
    localUpdatedAt: (params.localSnapshot.updatedAt as string | undefined) ?? now,
    remoteUpdatedAt: (params.remoteSnapshot.updatedAt as string | undefined) ?? now,
    detectedAt: now,
    status: 'open',
  };
  await db.syncConflicts.put(record);
  return record;
}

export async function resolveSyncConflict(
  conflictId: string,
  choice: 'local' | 'remote',
): Promise<void> {
  const conflict = await db.syncConflicts.get(conflictId);
  if (!conflict || conflict.status !== 'open') return;
  const winner = JSON.parse(
    choice === 'local' ? conflict.localJson : conflict.remoteJson,
  ) as Record<string, unknown>;
  const now = new Date().toISOString();

  await db.transaction(
    'rw',
    [db.activities, db.scheduledSessions, db.projects, db.lifeSpaces, db.syncConflicts],
    async () => {
      const nextPayload = {
        ...winner,
        version: ((winner.version as number | undefined) ?? 1) + 1,
        updatedAt: now,
      };
      if (conflict.entityType === 'activity') {
        await db.activities.put(nextPayload as never);
      } else if (conflict.entityType === 'session') {
        await db.scheduledSessions.put(nextPayload as never);
      } else if (conflict.entityType === 'project') {
        await db.projects.put(nextPayload as never);
      } else if (conflict.entityType === 'lifeSpace') {
        await db.lifeSpaces.put(nextPayload as never);
      }
      await db.syncConflicts.update(conflictId, {
        status: choice === 'local' ? 'resolved_local' : 'resolved_remote',
        resolvedAt: now,
      });
    },
  );
}
