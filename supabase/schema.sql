-- SIDRA BOLT AI: run in Supabase SQL Editor.
create table if not exists public.saved_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  prompt text not null check (char_length(prompt) between 1 and 4000),
  guide jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists saved_tasks_user_created_idx on public.saved_tasks(user_id, created_at desc);
alter table public.saved_tasks enable row level security;
drop policy if exists "Users can read their own saved tasks" on public.saved_tasks;
create policy "Users can read their own saved tasks" on public.saved_tasks for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can save their own tasks" on public.saved_tasks;
create policy "Users can save their own tasks" on public.saved_tasks for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own tasks" on public.saved_tasks;
create policy "Users can delete their own tasks" on public.saved_tasks for delete to authenticated using ((select auth.uid()) = user_id);
