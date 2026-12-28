import { describe, expect, it } from "vitest";
import { type Media, type TripEvent, dayOf, groupPhotos, byMonth, everyPhoto, findPhotos, justAdded } from "./media";

const photo = (id: string, taken_at: string | null, extra: Partial<Media> = {}): Media => ({
  id, kind: "photo", uploaded_by: null, source_media_id: null, event_id: null, original_filename: `${id}.jpg`, width: 4, height: 3, taken_at,
  lat: null, lng: null, caption: null, on_timeline: true, created_at: "2026-12-28T12:00:00", ...extra,
});
const event = (id: string, starts_on: string, extra: Partial<TripEvent> = {}): TripEvent => ({
  id, title: id, description: null, starts_on, place_name: null, lat: null, lng: null, ...extra,
});
const summary = (media: Media[], events: TripEvent[] = []) =>
  groupPhotos(media, events).map((g) => `${g.key}: ${g.photos.map((p) => p.id).join(",")}`);

describe("days", () => {
  it("counts the small hours as the night before", () => {
    expect(dayOf(photo("a", "2026-10-16T01:03:15"))).toBe("2026-10-15");
    expect(dayOf(photo("a", "2026-10-16T04:00:00"))).toBe("2026-10-16");
    expect(dayOf(photo("a", "2026-11-01T00:30:00"))).toBe("2026-10-31");
  });

  it("uses the day a photo was added when the camera didn't say", () => {
    expect(dayOf(photo("a", null))).toBe("2026-12-28");
  });
});

describe("groups", () => {
  it("puts events and loose days in order, with photos in order inside them", () => {
    expect(summary(
      [photo("late", "2026-10-17T20:00:00", { event_id: "concert" }), photo("b", "2026-10-17T12:00:00"), photo("a", "2026-10-17T09:00:00"),
        photo("game", "2026-10-17T10:00:00", { event_id: "game" }), photo("first", "2026-09-06T19:00:00")],
      [event("concert", "2026-10-17"), event("game", "2026-10-17")],
    )).toEqual(["2026-09-06: first", "2026-10-17: a,b", "game: game", "concert: late"]);
  });

  it("keeps events that have no photos yet, and leaves out hidden photos and stickers", () => {
    expect(summary(
      [photo("hidden", "2026-10-17T09:00:00", { on_timeline: false }), photo("cutout", "2026-10-17T09:00:00", { kind: "sticker" })],
      [event("planned", "2027-01-03")],
    )).toEqual(["planned: "]);
  });
});

it("places a group where its photos were, unless someone moved it", () => {
  const photos = [photo("a", "2026-10-17T09:00:00", { event_id: "e", lat: 30, lng: -98 }), photo("b", "2026-10-17T09:05:00", { event_id: "e", lat: 32, lng: -96 }), photo("c", "2026-10-17T09:06:00", { event_id: "e" })];
  expect(groupPhotos(photos, [event("e", "2026-10-17")])[0]).toMatchObject({ lat: 31, lng: -97 });
  expect(groupPhotos(photos, [event("e", "2026-10-17", { lat: 1, lng: 2 })])[0]).toMatchObject({ lat: 1, lng: 2 });
});

describe("finding photos", () => {
  const make = (id: string, taken_at: string | null, event_id: string | null = null) => ({ id, taken_at, event_id, created_at: "2026-12-28T00:00:00Z" }) as Media;
  const photos = [make("a", "2026-09-06T10:00:00"), make("b", "2026-10-31T23:30:00", "e"), make("c", null), make("d", "2026-10-02T09:00:00")];
  it("puts photos from the last hour first, the latest at the top", () => {
    const added = ["10:00", "11:30", "11:50"].map((time) => ({ id: time, created_at: `2026-12-28T${time}:00Z` }) as Media);
    expect(justAdded(added, new Date("2026-12-28T12:00:00Z")).map((photo) => photo.id)).toEqual(["11:50", "11:30"]);
  });

  const find = (filter: object, used: string[] = []) => findPhotos(photos, { ...everyPhoto, ...filter }, new Set(used)).map((photo) => photo.id).join("");

  it("sorts them into months, newest first and undated last", () => {
    expect(byMonth(photos).map(({ month, photos }) => [month, photos.map((photo) => photo.id).join("")])).toEqual([["2026-10", "bd"], ["2026-09", "a"], ["none", "c"]]);
  });

  it("filters by month, event and whether they're in the book", () => {
    expect(find({})).toBe("abcd");
    expect(find({ month: "2026-10" })).toBe("bd");
    expect(find({ month: "none" })).toBe("c");
    expect(find({ event: "none", month: "2026-10" })).toBe("d");
    expect(find({ event: "e" })).toBe("b");
    expect(find({ unusedOnly: true }, ["a", "b"])).toBe("cd");
  });
});
