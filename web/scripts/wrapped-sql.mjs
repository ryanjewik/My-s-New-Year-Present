// Turns src/wrapped/slides.2026.json into SQL to paste into Supabase.
// Usage: npm run wrapped:sql  (writes private/wrapped.sql, which git ignores)
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const file = new URL("../src/wrapped/slides.2026.json", import.meta.url);
const { year, author, unlockAt, slides } = JSON.parse(readFileSync(file, "utf8"));

const text = (value) => (value == null ? "null" : `'${String(value).replaceAll("'", "''")}'`);

const rows = slides.map((slide, index) =>
  `    (${[
    year,
    index + 1,
    text(slide.layout),
    text(slide.title),
    text(slide.body),
    `${text(JSON.stringify(slide.data ?? {}))}::jsonb`,
    slide.media_id ? `${text(slide.media_id)}::uuid` : "null::uuid",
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
end $wrapped$;
`;

const folder = new URL("../../private/", import.meta.url);
mkdirSync(folder, { recursive: true });
writeFileSync(new URL("wrapped.sql", folder), sql);
console.log(`Wrote ${slides.length} slides to private/wrapped.sql`);
