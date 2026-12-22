import { db } from '@/services/database/db';
import { createId } from '@/lib/utils';
import type { SyncEntityType, SyncOutboxEntry } from '@/types/domain';

export async function enqueueSyncChange(params: {
  entityType: SyncEntityType;
  entityId: string;
  operation: 'upsert' | 'delete';
  version: number;
  payload?: Record<string, unknown>;
}): Promise<SyncOutboxEntry> {
  const now = new Date().toISOString();
  const existing = await db.syncOutbox
    .where('entityId')
    .equals(params.entityId)
    .filter((e) => e.entityType === params.entityType && !e.syncedAt)
    .first();

  if (existing) {
    const updated: SyncOutboxEntry = {
      ...existing,
      operation: params.operation,
      recordVersion: Math.max(existing.recordVersion, params.version),
      payloadJson: JSON.stringify(params.payload ?? {}),
      updatedAt: now,
    };
    await db.syncOutbox.put(updated);
    return updated;
  }

  const entry: SyncOutboxEntry = {
    id: createId('out'),
    entityType: params.entityType,
    entityId: params.entityId,
    operation: params.operation,
    recordVersion: params.version,
    payloadJson: JSON.stringify(params.payload ?? {}),
    updatedAt: now,
  };
  await db.syncOutbox.put(entry);
  return entry;
}

export async function listPendingOutbox(): Promise<SyncOutboxEntry[]> {
  return db.syncOutbox.filter((e) => !e.syncedAt).toArray();
}

export async function markOutboxSynced(ids: string[]): Promise<void> {
  const now = new Date().toISOString();
  for (const id of ids) {
    await db.syncOutbox.update(id, { syncedAt: now });
  }
}

export async function clearSyncedOutbox(): Promise<void> {
  const synced = await db.syncOutbox.filter((e) => Boolean(e.syncedAt)).primaryKeys();
  await db.syncOutbox.bulkDelete(synced);
}
