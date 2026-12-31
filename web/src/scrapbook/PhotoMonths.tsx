import type { ReactNode } from "react";
import { type Media, type PhotoFilter, type TripEvent, byMonth, everyPhoto, justAdded, monthLabel } from "../lib/media";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import { Photo } from "../pages/Photo";

/** Photos in a grid under their months, with any that were only just added first. `children` draws each one's button around its picture. */
export function PhotoMonths({ photos, children }: { photos: Media[]; children: (photo: Media, label: string, picture: ReactNode) => ReactNode }) {
  const urls = usePhotoUrls(photos.map((photo) => photo.id), "thumb");
  const recent = justAdded(photos, new Date());
  const sections = byMonth(photos.filter((photo) => !recent.includes(photo))).map(({ month, photos }) => ({ title: monthLabel(month), photos }));
  if (recent.length > 0) sections.unshift({ title: "Just added", photos: recent });
  return sections.map(({ title, photos }) => (
    <section key={title}>
      <h3 className="tray-month">{title} <small>{photos.length}</small></h3>
      <div className="tray-grid photos">
        {photos.map((photo) =>
          children(photo, photo.caption ?? photo.original_filename, urls[photo.id] ? <Photo lazy src={urls[photo.id]!} alt="" /> : <span className="waiting" />),
        )}
      </div>
    </section>
  ));
}

/** Narrows photos down by month, event, or whether they've been used yet. */
export function Filters({ photos, events, filter, onFilter, unusedLabel = "Not in the book yet" }: { unusedLabel?: string; photos: Media[]; events: TripEvent[]; filter: PhotoFilter; onFilter: (filter: PhotoFilter) => void }) {
  const months = byMonth(photos);
  const inEvents = events.filter((event) => photos.some((photo) => photo.event_id === event.id));
  return (
    <div className="tray-filters">
      <select aria-label="Month" value={filter.month} onChange={(event) => onFilter({ ...filter, month: event.target.value })}>
        <option value="">Any month</option>
        {months.map(({ month, photos }) => <option key={month} value={month}>{monthLabel(month)} ({photos.length})</option>)}
      </select>
      <select aria-label="Event" value={filter.event} onChange={(event) => onFilter({ ...filter, event: event.target.value })}>
        <option value="">Any event</option>
        {inEvents.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
        <option value="none">No event</option>
      </select>
      <div className="chips">
        <button aria-pressed={filter.unusedOnly} onClick={() => onFilter({ ...filter, unusedOnly: !filter.unusedOnly })}>{unusedLabel}</button>
        {filter !== everyPhoto && <button className="link" onClick={() => onFilter(everyPhoto)}>Clear</button>}
      </div>
    </div>
  );
}
