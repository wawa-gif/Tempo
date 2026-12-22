import { db } from '@/services/database/db';
import type { SyncProvider, SyncStatus } from './syncAdapter';
import { listPendingOutbox, markOutboxSynced } from './syncOutboxService';
import { detectSyncConflict, recordSyncConflict } from './conflictResolver';

export interface SupabaseSyncConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  accessToken?: string;
}

interface RemoteSyncRow {
  entity_type: 'activity' | 'session' | 'project' | 'lifeSpace' | 'milestone' | 'course' | 'term';
  entity_id: string;
  version: number;
  deleted_at?: string | null;
  payload: Record<string, unknown>;
  updated_at: string;
}

/**
 * Optional Supabase REST sync provider.
 * Uses IndexedDB as the primary database and only talks to Supabase when explicitly configured
 * by the user with their own project URL, anon key, and authenticated session token.
 */
export class SupabaseSyncProvider implements SyncProvider {
  readonly name = 'supabase' as const;
  private config: SupabaseSyncConfig;
  private fetchImpl: typeof fetch;

  constructor(config: SupabaseSyncConfig, fetchImpl: typeof fetch = fetch) {
    this.config = config;
    this.fetchImpl = fetchImpl;
  }

  private get headers(): Record<string, string> {
    const h: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: this.config.supabaseAnonKey,
    };
    if (this.config.accessToken) {
      h.Authorization = `Bearer ${this.config.accessToken}`;
    }
    return h;
  }

  private get isConfigured(): boolean {
    return Boolean(this.config.supabaseUrl && this.config.supabaseAnonKey);
  }

  async getStatus(): Promise<SyncStatus> {
    const pending = await listPendingOutbox();
    const prefs = await db.userPreferences.get('default');
    return {
      provider: 'supabase',
      connected: this.isConfigured && Boolean(this.config.accessToken),
      lastSyncedAt: prefs?.cloudSync?.lastSyncedAt,
      pendingChanges: pending.length,
    };
  }

  async pushChanges(): Promise<void> {
    if (!this.isConfigured) {
      throw new Error('Supabase URL and anon key are required before syncing.');
    }
    const pending = await listPendingOutbox();
    if (pending.length === 0) return;

    const endpoint = `${this.config.supabaseUrl.replace(/\/$/, '')}/rest/v1/tempo_sync_items?on_conflict=entity_type,entity_id`;
    const body = pending.map((e) => ({
      entity_type: e.entityType,
      entity_id: e.entityId,
      version: e.recordVersion,
      deleted_at: e.operation === 'delete' ? e.updatedAt : null,
      payload: JSON.parse(e.payloadJson || '{}') as Record<string, unknown>,
      updated_at: e.updatedAt,
    }));

    const res = await this.fetchImpl(endpoint, {
      method: 'POST',
      headers: { ...this.headers, Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      throw new Error(`Cloud push failed (HTTP ${res.status})`);
    }

    await markOutboxSynced(pending.map((p) => p.id));
    const prefs = await db.userPreferences.get('default');
    await db.userPreferences.update('default', {
      cloudSync: {
        ...prefs?.cloudSync,
        enabled: true,
        lastSyncedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    });
  }

  async pullChanges(): Promise<void> {
    if (!this.isConfigured) {
      throw new Error('Supabase URL and anon key are required before syncing.');
    }
    const prefs = await db.userPreferences.get('default');
    const since = prefs?.cloudSync?.lastSyncedAt;
    const base = `${this.config.supabaseUrl.replace(/\/$/, '')}/rest/v1/tempo_sync_items?select=*`;
    const url = since ? `${base}&updated_at=gt.${encodeURIComponent(since)}` : base;

    const res = await this.fetchImpl(url, { headers: this.headers });
    if (!res.ok) {
      throw new Error(`Cloud pull failed (HTTP ${res.status})`);
    }

    const rows = (await res.json()) as RemoteSyncRow[];
    for (const row of rows) {
      if (row.entity_type === 'activity') {
        const local = await db.activities.get(row.entity_id);
        const check = detectSyncConflict(
          local,
          {
            id: row.entity_id,
            version: row.version,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at ?? undefined,
          },
          since,
        );
        if (check.hasConflict && local) {
          await recordSyncConflict({
            entityType: 'activity',
            entityId: row.entity_id,
            localSnapshot: local as unknown as Record<string, unknown>,
            remoteSnapshot: row.payload,
            reason: check.reason ?? 'Concurrent edit detected.',
          });
          continue;
        }
        if (row.deleted_at) {
          await db.activities.delete(row.entity_id);
        } else {
          await db.activities.put(row.payload as never);
        }
      }
    }

    await db.userPreferences.update('default', {
      cloudSync: {
        ...prefs?.cloudSync,
        enabled: true,
        lastSyncedAt: new Date().toISOString(),
      },
      updatedAt: new Date().toISOString(),
    });
  }
}
