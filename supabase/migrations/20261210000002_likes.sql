-- Likes: what the couple likes, one row per sighting. A row with no trip is a
-- like they typed; a learned like has one row per trip it was learned on, so
-- its strength is the number of distinct trips, counted in code. Backfills the
-- typed cuisines/activities from dining_preferences, which are no longer read.
-- RLS via is_workspace_member. Idempotent: safe to paste-and-run again.

create table if not exists public.likes (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category text not null
    check (category in ('food', 'activity', 'accommodation', 'transport')),
  name text not null check (length(trim(name)) > 0),
  trip_id uuid references public.trips(id) on delete cascade,
  place text,
  created_at timestamptz not null default now()
);

create unique index if not exists likes_one_per_trip
  on public.likes (workspace_id, category, lower(name), trip_id) nulls not distinct;

alter table public.likes enable row level security;

do $$
begin
  create policy likes_select on public.likes
    for select to authenticated using (public.is_workspace_member(workspace_id));
  create policy likes_insert on public.likes
    for insert to authenticated with check (public.is_workspace_member(workspace_id));
  create policy likes_delete on public.likes
    for delete to authenticated using (public.is_workspace_member(workspace_id));
exception
  when duplicate_object then null;
end $$;

insert into public.likes (workspace_id, category, name)
select workspace_id, 'food', trim(c)
from public.dining_preferences, unnest(cuisines) as c
where trim(c) <> ''
on conflict (workspace_id, category, lower(name), trip_id) do nothing;

insert into public.likes (workspace_id, category, name)
select workspace_id, 'activity', trim(a)
from public.dining_preferences, unnest(activities) as a
where trim(a) <> ''
on conflict (workspace_id, category, lower(name), trip_id) do nothing;
