-- Named groups in the scrapbook. With a page_id it holds layers on that page;
-- without one it holds pages. Locking a group locks everything in it.
create table public.scrapbook_groups (
  id         uuid primary key default gen_random_uuid(),
  page_id    uuid references public.scrapbook_pages (id) on delete cascade,
  name       text not null,
  is_locked  boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.scrapbook_groups (page_id);

alter table public.scrapbook_groups enable row level security;
grant select, insert, update, delete on public.scrapbook_groups to authenticated;
create policy members on public.scrapbook_groups
  for all to authenticated using (private.is_member()) with check (private.is_member());

-- Pages already have a title. Layers get a name, and pages get a lock like layers have.
alter table public.scrapbook_pages
  add column is_locked boolean not null default false,
  add column group_id  uuid references public.scrapbook_groups (id) on delete set null;
alter table public.page_items
  add column name     text,
  add column group_id uuid references public.scrapbook_groups (id) on delete set null;
create index on public.scrapbook_pages (group_id);
create index on public.page_items (group_id);
