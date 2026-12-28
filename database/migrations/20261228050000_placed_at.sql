-- When something was put on a page, so stickers can be listed by when they were last used.
alter table public.page_items add column created_at timestamptz not null default now();
