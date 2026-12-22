-- Tempo 2.0 optional cloud synchronization schema for Supabase (Postgres)
-- Strict Row-Level Security (RLS) isolates every user's records to auth.uid().
-- Never place a service-role key in frontend code.

create table if not exists public.tempo_sync_items (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entity_type text not null check (entity_type in ('activity', 'session', 'project', 'space', 'milestone', 'course', 'term', 'reflection')),
  entity_id text not null,
  version integer not null default 1,
  payload jsonb not null default '{}'::jsonb,
  deleted_at timestamptz null,
  updated_at timestamptz not null default now(),
  primary key (user_id, entity_type, entity_id)
);

create index if not exists idx_tempo_sync_items_updated
  on public.tempo_sync_items (user_id, updated_at desc);

alter table public.tempo_sync_items enable row level security;

create policy "Users can read own Tempo records"
  on public.tempo_sync_items for select
  using (auth.uid() = user_id);

create policy "Users can insert own Tempo records"
  on public.tempo_sync_items for insert
  with check (auth.uid() = user_id);

create policy "Users can update own Tempo records"
  on public.tempo_sync_items for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete own Tempo records"
  on public.tempo_sync_items for delete
  using (auth.uid() = user_id);
