import type { WrappedSlide } from "../wrapped/types";
import wrapped from "../wrapped/slides.2026.json";
import type { BucketItem } from "./bucket";
import type { BookPage, PageItem } from "../scrapbook/geometry";
import type { Group } from "../scrapbook/groups";
import type { PageChange } from "../scrapbook/pageLog";
import type { DataSource, Table } from "./data";
import type { Media, TripEvent } from "./media";
import type { UploadEvents } from "./photos";
import type { Visit } from "./visits";

/** A table that lives in memory and forgets everything on refresh. */
function sample<Row extends { id: string }>(empty: Omit<Row, "id">, rows: Partial<Row>[]): Table<Row> {
  let next = 0;
  const make = (values: Partial<Row>) => ({ ...empty, ...values, id: values.id ?? `sample-${next++}` }) as Row;
  let all = rows.map(make);
  return {
    list: async () => all,
    add: async (values) => {
      const row = make(values);
      all = [...all, row];
      return row;
    },
    addMany: async (rows) => {
      // A removed page leaves its items behind here. The real database takes them too.
      all = [...all.filter((old) => !rows.some((row) => row.id === old.id)), ...rows.map(make)];
    },
    change: async (id, values) => {
      const row = { ...all.find((item) => item.id === id)!, ...values };
      all = all.map((item) => (item.id === id ? row : item));
      return row;
    },
    remove: async (id) => {
      all = all.filter((item) => item.id !== id);
    },
    removeMany: async (ids) => {
      all = all.filter((item) => !ids.includes(item.id));
    },
  };
}

const shades = ["#9fd0ee", "#f5bcd9", "#bfe8b9", "#f6f1bd", "#e8c9a0"];

const uploaded = new Map<string, string>();

/** Pretends to upload, slowly enough to watch. A file with "fail" in its name does just that. */
export async function sampleUpload(file: File, { onPreview, onProgress }: UploadEvents) {
  onPreview(file);
  for (let step = 1; step <= 10; step++) {
    await new Promise((resolve) => setTimeout(resolve, 60 + Math.random() * 120));
    if (step === 6 && file.name.includes("fail")) throw new Error("Pretend failure");
    onProgress(step / 10);
  }
  const { id } = await demo.media.add({ original_filename: file.name, created_at: new Date().toISOString() });
  uploaded.set(id, URL.createObjectURL(file));
  return { takenAt: null, lat: null, lng: null };
}

/** Pretends to cut out a photo. The first sample photo has nothing to cut out. */
export async function sampleSticker(source: Media | File): Promise<{ sticker: Media }> {
  const id = source instanceof File ? null : source.id;
  await new Promise((resolve) => setTimeout(resolve, 1200));
  if (id === "sample-0") throw Object.assign(new Error("Pretend failure"), { status: 422 });
  const sticker = await demo.media.add({ kind: "sticker", source_media_id: id, on_timeline: false, width: 200, height: 260, original_filename: "sample sticker.png", created_at: new Date().toISOString() });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 260" width="200" height="260"><circle cx="100" cy="70" r="66" fill="#c98a5b"/><path d="M8 256Q10 130 100 130T192 256Z" fill="${shades[(Number(id?.split("-")[1]) || 0) % 5]}"/></svg>`;
  uploaded.set(sticker.id, `data:image/svg+xml,${encodeURIComponent(svg)}`);
  return { sticker };
}

/** Plain colored pictures standing in for photos. */
export function samplePhotos(ids: string[]): Record<string, string> {
  return Object.fromEntries(
    ids.map((id) => {
      if (uploaded.has(id)) return [id, uploaded.get(id)!];
      const n = Number(id.split("-")[1]) || 0;
      const [w, h] = n % 3 === 1 ? [300, 400] : [400, 300];
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${shades[n % 5]}"/><text x="50%" y="55%" text-anchor="middle" font-size="60" font-family="sans-serif">${n + 1}</text></svg>`;
      return [id, `data:image/svg+xml,${encodeURIComponent(svg)}`];
    }),
  );
}

const day = (on: string, at: string, extra: Partial<Media> = {}): Partial<Media> => ({ taken_at: `${on}T${at}`, ...extra });

/** Add ?as=my to the address to be the other person. Two tabs can then see each other in the scrapbook. */
const me = new URLSearchParams(location.search).get("as") === "my" ? "my" : "ryan";
let changes: PageChange[] = [];

export const demo: DataSource = {
  getProfiles: async () => [{ id: "ryan", display_name: "Ryan", color: "#64b5e7" }, { id: "my", display_name: "My", color: "#e764ae" }],
  getMe: async () => me,
  getPageChanges: async (pageId, count, before) => changes.filter((change) => change.page_id === pageId && (!before || change.created_at < before)).slice(0, count),
  addPageChanges: async (added) => {
    // Never two at the same time, like the real database
    const time = Math.max(Date.now(), changes[0] ? Date.parse(changes[0].created_at) + 1 : 0);
    changes = [...added.map((change) => ({ ...structuredClone(change), id: crypto.randomUUID(), created_by: me, created_at: new Date(time).toISOString() })), ...changes];
  },
  media: sample<Media>(
    {
      kind: "photo", uploaded_by: "ryan", source_media_id: null, event_id: null, original_filename: "sample.jpg", width: 400, height: 300, taken_at: null,
      lat: null, lng: null, caption: null, on_timeline: true, created_at: "2026-12-28T00:00:00Z",
    },
    [
      day("2026-09-06", "19:42:00"),
      day("2026-10-02", "14:56:00", { width: 300, height: 400, lat: 30.3, lng: -97.7 }),
      day("2026-10-02", "18:00:00"),
      day("2026-10-02", "18:10:00"),
      day("2026-10-02", "18:20:00"),
      day("2026-10-16", "01:03:00", { event_id: "sample-0", lat: 30.4, lng: -97.7 }),
      day("2026-10-17", "10:38:00", { event_id: "sample-1" }),
      day("2026-10-17", "11:00:00", { event_id: "sample-1", caption: "Front row" }),
      day("2026-11-07", "13:47:00", { lat: 30.28, lng: -97.74 }),
      day("2026-11-20", "13:47:00", { on_timeline: false }),
    ],
  ),
  events: sample<TripEvent>(
    { title: "", description: null, starts_on: "", place_name: null, lat: null, lng: null },
    [
      { title: "Line dancing", starts_on: "2026-10-15" },
      { title: "The big game", starts_on: "2026-10-17", place_name: "the stadium" },
    ],
  ),
  pages: sample<BookPage>({ position: 0, title: null, background_color: "#fffdf8", background_style: "plain", is_locked: false, group_id: null }, []),
  pageItems: sample<PageItem>(
    { page_id: "", type: "text", media_id: null, x: 0, y: 0, width: 1, height: 1, rotation: 0, z_index: 0, is_locked: false, content: {}, name: null, group_id: null, created_at: "2026-12-28T00:00:00Z" },
    [],
  ),
  groups: sample<Group>({ page_id: null, name: "", is_locked: false }, []),
  visits: sample<Visit>({ starts_at: "", ends_at: null, title: null }, [
    { starts_at: "2027-01-03T14:00:00-06:00", title: "New year, first visit" },
    { starts_at: "2027-02-13T10:00:00-06:00", ends_at: "2027-02-15T18:00:00-06:00", title: "Valentine's weekend" },
  ]),
  bucketList: sample<BucketItem>(
    { title: "", created_by: "ryan", notes: null, importance: 2, target_date: null, done_at: null, created_at: "2026-12-28T00:00:00Z" },
    [
      { title: "A little trip", importance: 3, target_date: "2027-01-03" },
      { title: "A new restaurant", importance: 2, target_date: "2027-01-20" },
      { title: "Something we've never tried", importance: 3 },
      { title: "Bake together", importance: 1, created_by: "my" },
    ],
  ),
  getCoverPhotoId: async () => null,
  getWrappedSlides: async () =>
    (wrapped.slides as (Partial<WrappedSlide> & { photos?: { label?: string }[] })[]).map((slide, index) => ({
      position: index + 1,
      layout: slide.layout!,
      title: slide.title ?? null,
      body: slide.body ?? null,
      data: { ...slide.data, photos: slide.photos?.map(({ label }) => ({ label: label ?? null, media_id: null })) },
      media_id: null,
      unlock_at: wrapped.unlockAt,
    })),
};
