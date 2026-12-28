import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import type { DataSource } from "../lib/data";
import { type Group, dayLabel, groupPhotos, titleOf } from "../lib/media";
import { showUploads } from "../lib/uploads";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import { useRows } from "../lib/useRows";
import { Album, type Library, Viewer } from "./Album";
import { Loading } from "./Loading";
import { MapView } from "./MapView";
import { Page } from "./Page";
import { Photo } from "./Photo";

const mediaTable = (data: DataSource) => data.media;
const eventsTable = (data: DataSource) => data.events;
export const useMedia = () => useRows(mediaTable);
export const useEvents = () => useRows(eventsTable);

export function Timeline() {
  const library: Library = { media: useMedia(), events: useEvents() };
  const [view, setView] = useState<"branch" | "map">("branch");
  const [openKey, setOpenKey] = useState<string | null>(null);

  const { rows: media } = library.media;
  const { rows: events } = library.events;
  const groups = useMemo(() => (media && events ? groupPhotos(media, events) : null), [media, events]);
  // Found again by key each time, so the open album shows changes as they're made
  const open = groups?.find((group) => group.key === openKey) ?? null;

  return (
    <Page title="Timeline" name="timeline">
      {library.media.failed || library.events.failed ? (
        <p className="empty">Couldn't load your photos. Refresh to try again.</p>
      ) : !groups ? (
        <Loading label="Loading photos" />
      ) : groups.length === 0 ? (
        <p className="empty">Nothing here yet. <button className="link" onClick={() => showUploads(true)}>Add your first photos</button></p>
      ) : view === "branch" ? (
        <BranchView groups={groups} onOpen={setOpenKey} />
      ) : (
        <MapView groups={groups} library={library} onOpen={setOpenKey} />
      )}

      {groups && view === "branch" && <Hidden library={library} groups={groups} />}

      <div className="book-tabs" role="group" aria-label="View">
        <button className="pink" aria-pressed={view === "branch"} onClick={() => setView("branch")}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 20Q14 13 29 15M12 17Q13 10 18 6M20 15Q22 21 27 25" /></svg>
          Branch
        </button>
        <button className="blue" aria-pressed={view === "map"} onClick={() => setView("map")}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 8L12 5L20 8L28 5V24L20 27L12 24L4 27ZM12 5V24M20 8V27" /></svg>
          Map
        </button>
      </div>

      {open && groups && <Album key={open.key} group={open} groups={groups} library={library} onClose={() => setOpenKey(null)} />}
    </Page>
  );
}

/** A way back for photos hidden from the timeline. */
function Hidden({ library, groups }: { library: Library; groups: Group[] }) {
  const [open, setOpen] = useState(false);
  const photos = (library.media.rows ?? []).filter((photo) => photo.kind === "photo" && !photo.on_timeline);
  if (photos.length === 0) return null;
  return (
    <>
      <button className="link hidden-photos" onClick={() => setOpen(true)}>{photos.length} hidden</button>
      {open && <Viewer photos={photos} start={0} groups={groups} library={library} onClose={() => setOpen(false)} />}
    </>
  );
}

function BranchView({ groups, onOpen }: { groups: Group[]; onOpen: (key: string) => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [canScroll, setCanScroll] = useState(false);
  const urls = usePhotoUrls(groups.flatMap((group) => group.photos.slice(0, 3).map((photo) => photo.id)), "thumb");

  const distance = () => scroller.current!.scrollWidth - scroller.current!.clientWidth;

  useEffect(() => {
    const observer = new ResizeObserver(() => setCanScroll(distance() > 1));
    observer.observe(scroller.current!);
    observer.observe(scroller.current!.firstElementChild!);
    return () => observer.disconnect();
  }, []);

  function moveTo(next: number) {
    setProgress(next);
    scroller.current!.scrollLeft = next * distance();
  }

  return (
    <>
      <div
        ref={scroller}
        className="branch-scroll"
        tabIndex={0}
        role="region"
        aria-label="Photos, oldest first"
        onScroll={() => setProgress(scroller.current!.scrollLeft / (distance() || 1))}
      >
        <ol style={{ "--count": groups.length } as CSSProperties}>
          {groups.map((group, i) => (
            <li key={group.key} className={i % 2 ? "below" : "above"}>
              <button className="cluster" onClick={() => onOpen(group.key)}>
                {/* The first photo goes on top, so it's drawn last */}
                <span className="prints">
                  {group.photos.length === 0 && <span className="print-frame empty">no photos yet</span>}
                  {group.photos.slice(0, 3).reverse().map((photo) => (
                    <span key={photo.id} className="print-frame">
                      {urls[photo.id] && <Photo src={urls[photo.id]!} alt="" />}
                    </span>
                  ))}
                </span>
                <strong>{titleOf(group)}</strong>
                <small>
                  {group.event ? dayLabel(group.day) : new Date(`${group.day}T12:00`).toLocaleDateString(undefined, { weekday: "long" })}
                  {group.photos.length > 1 && `, ${group.photos.length} photos`}
                </small>
              </button>
            </li>
          ))}
        </ol>
      </div>
      {/* A blossom that rolls along a twig, in place of the browser's scrollbar */}
      <input
        className="twig-scrollbar"
        type="range"
        min="0"
        max="1"
        step="0.001"
        value={progress}
        hidden={!canScroll}
        aria-label="Move along the branch"
        aria-valuetext={`${Math.round(progress * 100)}%`}
        style={{ "--progress": progress } as CSSProperties}
        onChange={(event) => moveTo(Number(event.target.value))}
      />
    </>
  );
}
