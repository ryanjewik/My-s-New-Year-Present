-- Shapes on scrapbook pages. Like text and drawings, they have no file.
alter table public.page_items drop constraint page_items_type_check;
alter table public.page_items add constraint page_items_type_check
  check (type in ('photo', 'sticker', 'text', 'drawing', 'shape'));
