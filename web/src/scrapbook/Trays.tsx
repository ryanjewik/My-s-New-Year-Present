import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Media, type PhotoFilter, type TripEvent, everyPhoto, findPhotos } from "../lib/media";
import { canMakeStickers, forgetFailure, useMaking } from "../lib/stickers";
import { showUploads } from "../lib/uploads";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import type { useMedia } from "../lib/library";
import { Loading } from "../pages/Loading";
import { Photo } from "../pages/Photo";
import { AddSticker } from "./AddSticker";
import { art } from "./art";
import { Icon } from "./controls";
import { FingerScroll } from "./FingerScroll";
import { type PageItem, type Point, PAGE } from "./geometry";
import { byLastUsed } from "./lastUsed";
import { Filters, PhotoMonths } from "./PhotoMonths";
import { ShapeArt, shapes } from "./shapes";
import { useSwipeAway } from "./useSwipeAway";

/** Where something was dropped. Missing means it was tapped, so it goes in the middle. */
export type Spot = (Point & { pageId: string }) | undefined;

/** The page under a point on the screen, and where on it. */
function spotAt(x: number, y: number): Spot {
  const sheet = document.elementsFromPoint(x, y).map((el) => el.closest<HTMLElement>(".sheets [data-page]")).find((el) => el);
  if (!sheet) return undefined;
  const edge = sheet.getBoundingClientRect();
  return { pageId: sheet.dataset.page!, x: ((x - edge.left) / edge.width) * PAGE.width, y: ((y - edge.top) / edge.height) * PAGE.height };
}

/** How long a finger has to rest on something to pick it up */
const HOLD = 350;
/** Moving less than this still counts as resting, or tapping */
const STILL = 8;

/**
 * Drag it onto a page, or just tap it. With `hold`, a finger has to rest on it first, so the list around it can scroll.
 * Without it, a finger can also pull it straight up.
 */
function Draggable({ label, hold = false, onPlace, children }: { label: string; hold?: boolean; onPlace: (spot: Spot) => void; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const from = useRef<Point | null>(null);
  const dragged = useRef(false);
  /** The finger was scrolling, so letting go isn't a tap */
  const scrolled = useRef(false);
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
    dragged.current = scrolled.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    if (event.pointerType !== "mouse") {
      const { x, y } = from.current;
      timer.current = setTimeout(() => {
        dragged.current = true;
        navigator.vibrate?.(12);
        setAt({ x, y });
      }, HOLD);
    }
  }
  function onPointerMove(event: PointerEvent) {
    if (!from.current) return;
    const [across, down] = [event.clientX - from.current.x, event.clientY - from.current.y];
    if (!dragged.current && Math.hypot(across, down) > STILL) {
      clearTimeout(timer.current);
      if (event.pointerType === "mouse" || (!hold && -down > Math.abs(across))) {
        dragged.current = true;
      } else {
        // Moving before it's picked up means scrolling
        scrolled.current = true;
        from.current = null;
        return;
      }
    }
    if (dragged.current) setAt({ x: event.clientX, y: event.clientY });
  }
  function onPointerUp(event: PointerEvent) {
    clearTimeout(timer.current);
    const spot = dragged.current ? spotAt(event.clientX, event.clientY) : undefined;
    // Held but never moved: that's just a slow tap
    const still = from.current && Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) < STILL;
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
          if (!dragged.current && !scrolled.current) onPlace(undefined);
          dragged.current = scrolled.current = false;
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
export function DrawTray({ onPen, onShape, onClose }: { onClose: () => void; onPen: () => void; onShape: (name: string, spot: Spot) => void }) {
  const swipe = useSwipeAway("down", onClose);
  return (
    <div className="tray paper" {...swipe}>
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

/** Our photos, in a panel big enough to look through. */
export function ImagesTray({ media, events, used, filter, onFilter, onPhoto, onClose }: {
  onClose: () => void;
  media: ReturnType<typeof useMedia>;
  events: TripEvent[];
  /** Photos that are already in the book */
  used: Set<string>;
  filter: PhotoFilter;
  onFilter: (filter: PhotoFilter) => void;
  onPhoto: (photo: Media, spot: Spot) => void;
}) {
  const [filtering, setFiltering] = useState(false);
  const photos = (media.rows ?? []).filter((item) => item.kind === "photo");
  const found = findPhotos(photos, filter, used);
  const filters = [filter.month, filter.event, filter.unusedOnly].filter(Boolean).length;
  const swipe = useSwipeAway("down", onClose);
  return (
    <div className="tray big paper" {...swipe}>
      <div className="tray-bar">
        <h3>Images</h3>
        <div className="chips">
          <button aria-expanded={filtering} aria-pressed={filters > 0} onClick={() => setFiltering(!filtering)}>Filters{filters > 0 && ` (${filters})`}</button>
          {/* A filter could hide what's about to be added */}
          <button onClick={() => { onFilter(everyPhoto); showUploads(true); }}>Upload</button>
        </div>
      </div>
      {filtering && <Filters photos={photos} events={events} filter={filter} onFilter={onFilter} />}
      <FingerScroll className="tray-scroll">
        {media.failed ? (
          <p className="empty">Couldn't load your photos. Refresh to try again.</p>
        ) : media.rows === null ? (
          <Loading inline label="Loading photos" />
        ) : photos.length === 0 ? (
          <p className="empty">No photos yet. <button className="link" onClick={() => showUploads(true)}>Upload some</button></p>
        ) : found.length === 0 ? (
          <p className="empty">No photos match. <button className="link" onClick={() => onFilter(everyPhoto)}>Clear the filters</button></p>
        ) : (
          <PhotoMonths photos={found}>
            {(photo, label, picture) => <Draggable key={photo.id} hold label={label} onPlace={(spot) => onPhoto(photo, spot)}>{picture}</Draggable>}
          </PhotoMonths>
        )}
      </FingerScroll>
      <Hint>Tap to add, or hold and drag onto the page</Hint>
    </div>
  );
}

/** Every sticker, the last one used first, with any still being cut out before them. */
export function StickersTray({ media, events, items, onPlace, onArt, onClose }: {
  onClose: () => void;
  media: ReturnType<typeof useMedia>;
  events: TripEvent[];
  /** Everything in the book, to tell which stickers were used last */
  items: PageItem[];
  onPlace: (sticker: Media, spot: Spot) => void;
  onArt: (name: string, spot: Spot) => void;
}) {
  const [adding, setAdding] = useState(false);
  const making = useMaking();
  const stickers = byLastUsed((media.rows ?? []).filter((item) => item.kind === "sticker"), Object.keys(art), items);
  const urls = usePhotoUrls(stickers.map((sticker) => sticker.media?.id ?? null), "thumb");
  const swipe = useSwipeAway("down", onClose);
  return (
    <div className="tray big paper" {...swipe}>
      <div className="tray-bar"><h3>Stickers</h3></div>
      <FingerScroll className="tray-scroll">
        {making.map(({ key, error }) => error && (
          <p key={key} className="error" role="alert">{error} <button className="link" onClick={() => forgetFailure(key)}>OK</button></p>
        ))}
        <div className="tray-grid">
          {canMakeStickers && <button className="tray-item make" onClick={() => setAdding(true)}><Icon d="M16 7V25M7 16H25" />Add sticker</button>}
          {making.map(({ key, preview, error }) => !error && <span key={key} className="tray-item cutting" role="status" aria-label="Making a sticker">{preview && <img src={preview} alt="" />}</span>)}
          {stickers.map(({ key, art: name, media }) =>
            media ? (
              <Draggable key={key} hold label={media.original_filename.replace(/\.png$/, "")} onPlace={(spot) => onPlace(media, spot)}>
                {urls[media.id] ? <Photo src={urls[media.id]!} alt="" /> : <span className="waiting" />}
              </Draggable>
            ) : (
              <Draggable key={key} hold label={art[name]!.label} onPlace={(spot) => onArt(name, spot)}>{art[name]!.picture}</Draggable>
            ),
          )}
        </div>
      </FingerScroll>
      <Hint>Tap to add, or hold and drag onto the page</Hint>
      {adding && <AddSticker media={media} events={events} onPlace={(sticker) => onPlace(sticker, undefined)} onClose={() => setAdding(false)} />}
    </div>
  );
}
