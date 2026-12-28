-- Planned visits. The home screen counts down to the nearest one.
create table public.visits (
  id         uuid primary key default gen_random_uuid(),
  starts_at  timestamptz not null,
  ends_at    timestamptz check (ends_at > starts_at),
  title      text,
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default now()
);

alter table public.visits enable row level security;
grant select, insert, update, delete on public.visits to authenticated;
create policy members on public.visits
  for all to authenticated using (private.is_member()) with check (private.is_member());

-- Carry over the visit that used to live in settings. That column is no longer used.
insert into public.visits (starts_at, created_by)
select next_visit_at, (select id from public.profiles where display_name = 'Ryan')
from public.settings where next_visit_at is not null;
