export interface Media {
  id: string;
  kind: "photo" | "sticker";
  /** Who added it */
  uploaded_by: string | null;
  /** The photo a sticker was cut from */
  source_media_id: string | null;
  event_id: string | null;
  original_filename: string;
  width: number;
  height: number;
  /** The camera's clock with no time zone, like 2026-10-17T10:38:40 */
  taken_at: string | null;
  lat: number | null;
  lng: number | null;
  caption: string | null;
  on_timeline: boolean;
  created_at: string;
}

export interface TripEvent {
  id: string;
  title: string;
  description: string | null;
  starts_on: string;
  place_name: string | null;
  lat: number | null;
  lng: number | null;
}

/** An event with its photos, or the photos from one day that has no event yet. */
export interface Group {
  key: string;
  event: TripEvent | null;
  day: string;
  photos: Media[];
  lat: number | null;
  lng: number | null;
}

/** Anything before this hour belongs to the night before. */
const DAY_STARTS_AT = 4;

const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** When a photo was taken, falling back to when it was added. */
export const takenAt = (photo: Media) => new Date(photo.taken_at ?? photo.created_at);

export function dayOf(photo: Media): string {
  const date = takenAt(photo);
  date.setHours(date.getHours() - DAY_STARTS_AT);
  return toDay(date);
}

const average = (numbers: number[]) => (numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : null);

/** Everything on the timeline, oldest first. */
export function groupPhotos(media: Media[], events: TripEvent[]): Group[] {
  const photos = media
    .filter((item) => item.kind === "photo" && item.on_timeline)
    .sort((a, b) => takenAt(a).getTime() - takenAt(b).getTime());

  const groups = new Map<string, Group>();
  for (const event of events) {
    groups.set(event.id, { key: event.id, event, day: event.starts_on, photos: [], lat: null, lng: null });
  }
  for (const photo of photos) {
    const key = photo.event_id && groups.has(photo.event_id) ? photo.event_id : dayOf(photo);
    if (!groups.has(key)) groups.set(key, { key, event: null, day: key, photos: [], lat: null, lng: null });
    groups.get(key)!.photos.push(photo);
  }

  for (const group of groups.values()) {
    // A place set by hand wins over what the photos say
    const placed = group.photos.filter((photo) => photo.lat !== null && photo.lng !== null);
    group.lat = group.event?.lat ?? average(placed.map((photo) => photo.lat!));
    group.lng = group.event?.lng ?? average(placed.map((photo) => photo.lng!));
  }

  const firstPhoto = (group: Group) => (group.photos[0] ? takenAt(group.photos[0]).getTime() : 0);
  return [...groups.values()].sort((a, b) => a.day.localeCompare(b.day) || firstPhoto(a) - firstPhoto(b));
}

export interface PhotoFilter {
  /** Like 2026-10, "none" for photos with no date, or empty for any */
  month: string;
  /** An event's ID, "none" for photos without one, or empty for any */
  event: string;
  unusedOnly: boolean;
}

export const everyPhoto: PhotoFilter = { month: "", event: "", unusedOnly: false };

/** When it was taken, like 2026-10, or "none". When it was added would be misleading here. */
export const monthOf = (photo: Media) => photo.taken_at?.slice(0, 7) ?? "none";
export const monthLabel = (month: string) =>
  month === "none" ? "No date" : new Date(`${month}-15T12:00`).toLocaleDateString(undefined, { month: "long", year: "numeric" });

export function findPhotos(photos: Media[], { month, event, unusedOnly }: PhotoFilter, used: Set<string>): Media[] {
  return photos.filter((photo) =>
    (!month || monthOf(photo) === month) &&
    (!event || (photo.event_id ?? "none") === event) &&
    (!unusedOnly || !used.has(photo.id)),
  );
}

const AN_HOUR = 60 * 60 * 1000;
/** Photos added in the last hour, the latest first. Otherwise an old photo would be hard to find right after uploading it. */
export const justAdded = (photos: Media[], now: Date) =>
  photos.filter((photo) => now.getTime() - Date.parse(photo.created_at) < AN_HOUR).sort((a, b) => b.created_at.localeCompare(a.created_at));

/** Photos by month, newest first, with undated ones at the end. */
export function byMonth(photos: Media[]): { month: string; photos: Media[] }[] {
  const months = new Map<string, Media[]>();
  for (const photo of [...photos].sort((a, b) => takenAt(b).getTime() - takenAt(a).getTime())) {
    const month = monthOf(photo);
    months.set(month, [...(months.get(month) ?? []), photo]);
  }
  const dated = [...months].map(([month, all]) => ({ month, photos: all }));
  return dated.sort((a, b) => (a.month === "none" ? 1 : b.month === "none" ? -1 : b.month.localeCompare(a.month)));
}

/** "Oct 17", with the year when it isn't this one. */
export function dayLabel(day: string, options: Intl.DateTimeFormatOptions = {}): string {
  const date = new Date(`${day}T12:00`);
  const thisYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: thisYear ? undefined : "numeric", ...options });
}

export const titleOf = (group: Group) => group.event?.title ?? dayLabel(group.day);
