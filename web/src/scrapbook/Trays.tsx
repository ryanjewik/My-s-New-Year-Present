import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Media, type PhotoFilter, type TripEvent, byMonth, everyPhoto, findPhotos, monthLabel } from "../lib/media";
import { showUploads } from "../lib/uploads";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import type { useMedia } from "../pages/Timeline";
import { art } from "./art";
import { Chips, Icon } from "./controls";
import { type Point, PAGE } from "./geometry";
import { ShapeArt, shapes } from "./shapes";

/** Where something was dropped. Missing means it was tapped, so it goes in the middle. */
export type Spot = (Point & { pageId: string }) | undefined;

/** The page under a point on the screen, and where on it. */
function spotAt(x: number, y: number): Spot {
  const sheet = document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>(".sheets [data-page]")).find((el) => el);
  if (!sheet) return undefined;
  const edge = sheet.getBoundingClientRect();
  return { pageId: sheet.dataset.page!, x: ((x - edge.left) / edge.width) * PAGE.width, y: ((y - edge.top) / edge.height) * PAGE.height };
}

const HOLD = 260;

/** Drag it onto a page, or just tap it. With `hold`, a finger has to rest on it first, so the list around it can scroll. */
function Draggable({ label, hold = false, onPlace, children }: { label: string; hold?: boolean; onPlace: (spot: Spot) => void; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const from = useRef<Point | null>(null);
  const dragged = useRef(false);
  const [at, setAt] = useState<Point | null>(null);

  // Once something is picked up, moving a finger shouldn't scroll. React can't do this: its touch handlers aren't allowed to.
  useEffect(() => {
    const element = button.current!;
    const stay = (event: TouchEvent) => dragged.current && from.current && event.preventDefault();
    element.addEventListener("touchmove", stay, { passive: false });
    return () => {
      clearTimeout(timer.current);
      element.removeEventListener("touchmove", stay);
    };
  }, []);

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    from.current = { x: event.clientX, y: event.clientY };
    dragged.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (hold && event.pointerType !== "mouse") {
      const { x, y } = from.current;
      timer.current = setTimeout(() => {
        dragged.current = true;
        setAt({ x, y });
      }, HOLD);
    }
  }
  function onPointerMove(event: PointerEvent) {
    if (!from.current) return;
    // On a phone the browser takes over to scroll the tray, and the other direction drags
    if (Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) > 8) {
      dragged.current = true;
      clearTimeout(timer.current);
    }
    if (dragged.current) setAt({ x: event.clientX, y: event.clientY });
  }
  function onPointerUp(event: PointerEvent) {
    clearTimeout(timer.current);
    const spot = dragged.current ? spotAt(event.clientX, event.clientY) : undefined;
    // Held but never moved: that's just a slow tap
    const still = from.current && Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) < 8;
    from.current = null;
    setAt(null);
    if (still) dragged.current = false;
    else if (spot) onPlace(spot);
  }
  function onPointerCancel() {
    clearTimeout(timer.current);
    from.current = null;
    setAt(null);
  }

  return (
    <>
      <button
        ref={button}
        className="tray-item"
        onContextMenu={(event) => event.preventDefault()}
        aria-label={label}
        title={label}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClick={() => {
          if (!dragged.current) onPlace(undefined);
          dragged.current = false;
        }}
      >
        {children}
      </button>
      {at && createPortal(<span className="drag-ghost" style={{ left: at.x, top: at.y }}>{children}</span>, document.body)}
    </>
  );
}

const Hint = ({ children }: { children: ReactNode }) => <small className="tray-hint">{children}</small>;

/** The menu that opens from Draw. */
export function DrawTray({ onPen, onShape }: { onPen: () => void; onShape: (name: string, spot: Spot) => void }) {
  return (
    <div className="tray paper">
      <div className="tray-row">
        <button className="tray-pen" onClick={onPen}><Icon d="M5 27C11 27 9 21 14 19L25 7L28 10L17 21C16 25 11 28 5 27" />Pen</button>
        <span className="tray-line" />
        {Object.entries(shapes).map(([name, { label, size: [width, height], open }]) => (
          <Draggable key={name} label={label} onPlace={(spot) => onShape(name, spot)}>
            <ShapeArt content={{ shape: name, fill: "#f5bcd9", ...(open && { outlineWidth: 24 }) }} width={width} height={height} />
          </Draggable>
        ))}
      </div>
      <Hint>Pick the pen, or drag a shape onto the page</Hint>
    </div>
  );
}

/** Photos and stickers, in a panel big enough to look through. */
export function AddTray({ media, events, used, filter, onFilter, onPhoto, onArt }: {
  media: ReturnType<typeof useMedia>;
  events: TripEvent[];
  /** Photos that are already in the book */
  used: Set<string>;
  filter: PhotoFilter;
  onFilter: (filter: PhotoFilter) => void;
  onPhoto: (photo: Media, spot: Spot) => void;
  onArt: (name: string, spot: Spot) => void;
}) {
  const [tab, setTab] = useState<"photos" | "stickers">("photos");
  const [filtering, setFiltering] = useState(false);
  const photos = (media.rows ?? []).filter((item) => item.kind === "photo");
  const found = findPhotos(photos, filter, used);
  const urls = usePhotoUrls(found.map((photo) => photo.id), "thumb");
  const filters = [filter.month, filter.event, filter.unusedOnly].filter(Boolean).length;

  return (
    <div className="tray big paper">
      <div className="tray-bar">
        <Chips options={{ photos: "Photos", stickers: "Stickers" }} value={tab} onChange={setTab} />
        {tab === "photos" && (
          <div className="chips">
            <button aria-expanded={filtering} aria-pressed={filters > 0} onClick={() => setFiltering(!filtering)}>Filters{filters > 0 && ` (${filters})`}</button>
            <button onClick={() => showUploads(true)}>Upload</button>
          </div>
        )}
      </div>

      {tab === "photos" && filtering && <Filters photos={photos} events={events} filter={filter} onFilter={onFilter} />}

      <div key={tab} className="tray-scroll">
        {tab === "stickers" ? (
          <div className="tray-grid">
            {Object.entries(art).map(([name, { label, picture }]) => (
              <Draggable key={name} hold label={label} onPlace={(spot) => onArt(name, spot)}>{picture}</Draggable>
            ))}
          </div>
        ) : media.failed ? (
          <p className="empty">Couldn't load your photos. Refresh to try again.</p>
        ) : media.rows === null ? (
          <p className="empty">Loading photos...</p>
        ) : photos.length === 0 ? (
          <p className="empty">No photos yet. <button className="link" onClick={() => showUploads(true)}>Upload some</button></p>
        ) : found.length === 0 ? (
          <p className="empty">No photos match. <button className="link" onClick={() => onFilter(everyPhoto)}>Clear the filters</button></p>
        ) : (
          byMonth(found).map(({ month, photos }) => (
            <section key={month}>
              <h3 className="tray-month">{monthLabel(month)} <small>{photos.length}</small></h3>
              <div className="tray-grid photos">
                {photos.map((photo) => (
                  <Draggable key={photo.id} hold label={photo.caption ?? photo.original_filename} onPlace={(spot) => onPhoto(photo, spot)}>
                    {urls[photo.id] ? <img src={urls[photo.id]} alt="" loading="lazy" draggable={false} /> : <span className="waiting" />}
                  </Draggable>
                ))}
              </div>
            </section>
          ))
        )}
      </div>
      <Hint>Tap to add, or hold and drag onto the page</Hint>
    </div>
  );
}

function Filters({ photos, events, filter, onFilter }: { photos: Media[]; events: TripEvent[]; filter: PhotoFilter; onFilter: (filter: PhotoFilter) => void }) {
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
        <button aria-pressed={filter.unusedOnly} onClick={() => onFilter({ ...filter, unusedOnly: !filter.unusedOnly })}>Not in the book yet</button>
        {filter !== everyPhoto && <button className="link" onClick={() => onFilter(everyPhoto)}>Clear</button>}
      </div>
    </div>
  );
}
