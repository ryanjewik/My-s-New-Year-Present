// Turns src/wrapped/slides.2026.json into SQL to paste into Neon.
// Usage: npm run wrapped:sql  (writes private/wrapped.sql, which git ignores)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const file = new URL("../src/wrapped/slides.2026.json", import.meta.url);
const { year, author, unlockAt, cover, slides } = JSON.parse(readFileSync(file, "utf8"));

const text = (value) => (value == null ? "null" : `'${String(value).replaceAll("'", "''")}'`);

// Photos are matched by the file name they were uploaded with.
const mediaId = (file) =>
  `(select id from public.media where original_filename = ${text(file)} order by created_at desc limit 1)`;

function data(slide) {
  const json = `${text(JSON.stringify(slide.data ?? {}))}::jsonb`;
  if (!slide.photos) return json;
  const photos = slide.photos.map(({ file, label }) => `jsonb_build_object('label', ${text(label)}, 'media_id', ${mediaId(file)})`);
  return `${json} || jsonb_build_object('photos', jsonb_build_array(${photos.join(", ")}))`;
}

const rows = slides.map((slide, index) =>
  `    (${[
    year,
    index + 1,
    text(slide.layout),
    text(slide.title),
    text(slide.body),
    data(slide),
    slide.photo ? mediaId(slide.photo) : "null::uuid",
    `${text(unlockAt)}::timestamptz`,
    "author_id",
  ].join(", ")})`,
);

const sql = `-- Replaces every ${year} Wrapped slide. Safe to run again after editing the JSON.
do $wrapped$
declare
  author_id uuid;
begin
  select id into strict author_id from public.profiles where display_name = ${text(author)};
  delete from public.wrapped_slides where year = ${year};
  insert into public.wrapped_slides
    (year, position, layout, title, body, data, media_id, unlock_at, created_by)
  values
${rows.join(",\n")};

  -- The photo on the home screen's Wrapped card
  update public.settings set cover_media_id = ${mediaId(cover)};
end $wrapped$;
`;

const folder = new URL("../../private/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL("wrapped.sql", folder), sql);
console.log(`Wrote ${slides.length} slides to private/wrapped.sql`);
