-- What was changed on each scrapbook page, so it can be put back to how it was.
-- Entries can be read and added, never edited or removed.
create table public.page_changes (
  id         uuid primary key default gen_random_uuid(),
  page_id    uuid not null,  -- not a reference, so undoing a page's removal brings its changes back too
  summary    text not null,
  ops        jsonb not null, -- see web/src/scrapbook/history.ts
  created_by uuid default auth.uid() references public.profiles (id),
  created_at timestamptz not null default clock_timestamp()
);
create index on public.page_changes (page_id, created_at desc);

alter table public.page_changes enable row level security;
grant select, insert on public.page_changes to authenticated;
create policy members_read on public.page_changes
  for select to authenticated using (private.is_member());
create policy members_add on public.page_changes
  for insert to authenticated with check (private.is_member());
