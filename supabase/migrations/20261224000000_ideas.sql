-- Ideas: quick thoughts to write down and maybe look into later.
create table public.ideas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  body        text not null check (length(trim(body)) > 0),
  -- When it was marked "looked into". Empty while the idea is still open.
  done_at     timestamptz
);

create index ideas_user_idx on public.ideas (user_id, created_at desc);

-- Row Level Security: a user sees and changes only their own ideas.
alter table public.ideas enable row level security;

create policy "ideas_select_own" on public.ideas
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "ideas_insert_own" on public.ideas
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "ideas_update_own" on public.ideas
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "ideas_delete_own" on public.ideas
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Other open devices update by themselves when this table changes.
alter publication supabase_realtime add table public.ideas;
