-- Books, piano pieces and recipes: one table, with three lists in each.
create table public.collection_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  collection  text not null check (collection in ('books', 'piano', 'recipes')),
  list        text not null default 'later' check (list in ('now', 'later', 'done')),
  title       text not null check (length(trim(title)) > 0),
  note        text
);

create index collection_items_user_collection_idx on public.collection_items (user_id, collection);

-- Row Level Security: a user sees and changes only their own rows.
alter table public.collection_items enable row level security;

create policy "collection_items_select_own" on public.collection_items
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "collection_items_insert_own" on public.collection_items
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "collection_items_update_own" on public.collection_items
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "collection_items_delete_own" on public.collection_items
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Other open devices update by themselves when this table changes.
alter publication supabase_realtime add table public.collection_items;
