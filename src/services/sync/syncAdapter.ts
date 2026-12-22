/**
 * Sync adapter interface for future optional cloud sync (e.g., Supabase).
 * Tempo operates 100% locally by default with zero authentication or network dependency.
 */
export interface SyncStatus {
  provider: 'local' | 'supabase';
  connected: boolean;
  lastSyncedAt?: string;
  pendingChanges: number;
}

export interface SyncProvider {
  readonly name: 'local' | 'supabase';
  getStatus(): Promise<SyncStatus>;
  pushChanges(): Promise<void>;
  pullChanges(): Promise<void>;
}

export class LocalOnlySyncProvider implements SyncProvider {
  readonly name = 'local' as const;

  async getStatus(): Promise<SyncStatus> {
    return {
      provider: 'local',
      connected: false,
      pendingChanges: 0,
    };
  }

  async pushChanges(): Promise<void> {
    // No-op in local-first mode
  }

  async pullChanges(): Promise<void> {
    // No-op in local-first mode
  }
}

export const defaultSyncProvider: SyncProvider = new LocalOnlySyncProvider();
export { SupabaseSyncProvider, type SupabaseSyncConfig } from './supabaseSyncProvider';

