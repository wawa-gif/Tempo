# Optional Cloud Synchronization Setup (Supabase)

Tempo is **local-first by default**. IndexedDB (via Dexie.js) always remains your primary database, and no account or cloud connection is required to use Tempo.

If you want optional cross-device sync across your laptop and phone, you can connect your own **Supabase** project.

## Status Note

- The client-side sync architecture (`syncOutboxService`, `conflictResolver`, `SupabaseSyncProvider`, conflict review UI in Settings, and Postgres RLS schema) is implemented and unit-tested locally with mocked responses.
- Live cross-device sync has **not** been tested against a live Supabase project because no Supabase project credentials are bundled with this repository.

## 1. Create a Supabase Project

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run the contents of [`supabase/schema.sql`](supabase/schema.sql).
   - Creates `public.tempo_sync_items` keyed by `(user_id, entity_type, entity_id)`.
   - Enables strict **Row-Level Security (RLS)** so each authenticated user can only read/write rows where `auth.uid() = user_id`.

## 2. Configure Tempo

1. Back up your local data first: **Settings → Export JSON Backup**.
2. Open **Settings → Optional Cloud Sync (Supabase)**.
3. Enter:
   - **Supabase Project URL**: `https://<your-project-ref>.supabase.co`
   - **Anon / Publishable Key**: Your project's public anon key.
   - **Never** paste a `service_role` key into frontend code or Settings.
4. Click **Save config**.

> Keys entered in Settings are stored only in your browser's local IndexedDB and are automatically **stripped** from exported JSON backups.

## 3. Conflict Resolution Strategy

Tempo uses explicit version + timestamp conflict detection (`src/services/sync/conflictResolver.ts`):

- **Concurrent edit**: When both local and remote records changed after `lastSyncedAt` with differing versions or timestamps, Tempo refuses to overwrite either copy silently. It records an entry in `syncConflicts`.
- **Delete vs. edit collision**: When one device deletes a record while another edits it after `lastSyncedAt`, Tempo flags a conflict for user review.
- **Manual resolution**: Open **Settings → Optional Cloud Sync** and choose **Keep local** or **Use remote**. The winning record increments its version and writes cleanly back to IndexedDB.

## 4. Disconnecting & Returning to Local-Only

Click **Disconnect (stay local)** in Settings at any time. Your local IndexedDB data remains completely intact on your device; remote rows remain in your Supabase project until you delete them there.
