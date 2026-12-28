-- Lets a photo stay in storage and in Wrapped without showing on the timeline.
alter table public.media add column on_timeline boolean not null default true;

-- Stickers can be cut-outs from photos (media_id) or drawn ones that come with
-- the app (content.art). Photos always need a file; text and drawings never do.
alter table public.page_items drop constraint page_items_check;
alter table public.page_items add constraint page_items_check check (
  case type
    when 'photo' then media_id is not null
    when 'sticker' then (media_id is not null) <> (content ? 'art')
    else media_id is null
  end
);

alter table public.scrapbook_pages drop constraint scrapbook_pages_background_style_check;
alter table public.scrapbook_pages add constraint scrapbook_pages_background_style_check
  check (background_style in ('plain', 'lined', 'grid'));
