-- The change log can also be about the whole book: pages added, removed, moved or grouped.
alter table public.page_changes alter column page_id drop not null; -- empty for the whole book
create index on public.page_changes (created_at desc) where page_id is null;
