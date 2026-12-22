-- Records when a project last changed status, and when a book, piece or recipe
-- last changed list, so Nova can show "Active for 3 weeks" or "Finished Dec 22".

-- Projects -------------------------------------------------------------------
alter table public.projects add column status_changed_at timestamptz;

-- Existing projects count from the day they were created. The "last touched"
-- trigger is paused for this one update, so it doesn't count as touching them all.
alter table public.projects disable trigger projects_touch;
update public.projects set status_changed_at = created_at;
alter table public.projects enable trigger projects_touch;

alter table public.projects
  alter column status_changed_at set default now(),
  alter column status_changed_at set not null;

create function public.stamp_status_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger projects_status_stamp
  before update of status on public.projects
  for each row execute function public.stamp_status_change();

-- Books, piano and recipes ---------------------------------------------------
alter table public.collection_items add column list_changed_at timestamptz;
update public.collection_items set list_changed_at = created_at;
alter table public.collection_items
  alter column list_changed_at set default now(),
  alter column list_changed_at set not null;

create function public.stamp_list_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.list is distinct from old.list then
    new.list_changed_at := now();
  end if;
  return new;
end;
$$;

create trigger collection_items_list_stamp
  before update of list on public.collection_items
  for each row execute function public.stamp_list_change();
