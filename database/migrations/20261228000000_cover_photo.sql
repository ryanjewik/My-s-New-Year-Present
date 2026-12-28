-- The photo on the home screen's Wrapped card
alter table public.settings
  add column cover_media_id uuid references public.media (id) on delete set null;
