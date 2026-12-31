import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Group, type Media, type TripEvent, dayLabel, takenAt, titleOf } from "../lib/media";
import { photoUrls } from "../lib/photos";
import { usePeople } from "../lib/people";
import { play } from "../lib/sounds";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import type { useRows } from "../lib/useRows";
import { Avatar } from "./Avatar";
import { Spinner } from "./Loading";
import { Modal, RemoveButton } from "./Modal";
import { Photo } from "./Photo";

type Rows<Row extends { id: string }> = ReturnType<typeof useRows<Row>>;
export interface Library {
  media: Rows<Media>;
  events: Rows<TripEvent>;
}

/** Runs a save, and remembers whether it's busy or failed. */
function useAttempt() {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function attempt(action: () => Promise<unknown>) {
    setBusy(true);
    setFailed(false);
    try {
      await action();
    } catch (error) {
      console.error(error);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const trouble = failed && <p className="error" role="alert">Couldn't save that. Try again.</p>;
  return { busy, attempt, trouble };
}

/** One event, or one day that hasn't been named yet. */
export function Album({ group, groups, library, onClose }: {
  group: Group;
  groups: Group[];
  library: Library;
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState<number | null>(null);
  const urls = usePhotoUrls(group.photos.map((photo) => photo.id), "thumb");

  if (viewing !== null && group.photos.length > 0) {
    return (
      <Viewer
        photos={group.photos}
        start={Math.min(viewing, group.photos.length - 1)}
        groups={groups}
        library={library}
        onClose={() => setViewing(null)}
      />
    );
  }

  if (editing) {
    return (
      <Modal title={group.event ? "Change event" : "Name this day"} onClose={onClose}>
        <EventForm group={group} library={library} onDone={() => (group.event ? setEditing(false) : onClose())} onCancel={() => setEditing(false)} />
      </Modal>
    );
  }

  return (
    <Modal title={titleOf(group)} onClose={onClose} wide>
      <p className="album-note">
        {[group.event && dayLabel(group.day, { weekday: "short" }), group.event?.place_name].filter(Boolean).join(" at ")}
        {group.event?.description && <span>{group.event.description}</span>}
      </p>
      {group.photos.length === 0 && <p>No photos here yet. Open any photo and move it to this event.</p>}
      <ul className="album-grid">
        {group.photos.map((photo, i) => (
          <li key={photo.id}>
            <button onClick={() => setViewing(i)} aria-label={photo.caption ?? `Photo ${i + 1}`}>
              {urls[photo.id] ? <Photo src={urls[photo.id]!} alt="" /> : <Spinner />}
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        <button className="button quiet" onClick={() => setEditing(true)}>{group.event ? "Change" : "Name this day"}</button>
        <button className="button" onClick={onClose}>Done</button>
      </div>
    </Modal>
  );
}

function EventForm({ group, library: { media, events }, onDone, onCancel }: {
  group: Group;
  library: Library;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { busy, attempt, trouble } = useAttempt();
  const event = group.event;

  function submit(submitted: FormEvent<HTMLFormElement>) {
    submitted.preventDefault();
    const form = new FormData(submitted.currentTarget);
    const text = (name: string) => String(form.get(name)).trim() || null;
    const values = { title: text("title")!, starts_on: String(form.get("day")), place_name: text("place"), description: text("notes") };
    void attempt(async () => {
      if (event) {
        await events.change(event.id, values);
      } else {
        const made = await events.add(values);
        for (const photo of group.photos) await media.change(photo.id, { event_id: made.id });
      }
      onDone();
    });
  }

  return (
    <form onSubmit={submit}>
      <label>What was it?<input name="title" required pattern=".*\S.*" maxLength={80} defaultValue={event?.title} /></label>
      <label>When?<input name="day" type="date" required defaultValue={group.day} /></label>
      <label>Where? (optional)<input name="place" maxLength={80} defaultValue={event?.place_name ?? ""} /></label>
      <label>Notes (optional)<textarea name="notes" rows={2} defaultValue={event?.description ?? ""} /></label>
      {trouble}
      <div className="row">
        {event && (
          <RemoveButton
            onRemove={() =>
              attempt(async () => {
                // The photos stay, and go back to being grouped by day
                for (const photo of group.photos) await media.change(photo.id, { event_id: null });
                await events.remove(event.id);
              })
            }
          />
        )}
        <button type="button" className="button quiet" onClick={onCancel}>Cancel</button>
        <button className="button" disabled={busy}>Save</button>
      </div>
    </form>
  );
}

/** One photo at a time, full screen. */
export function Viewer({ photos, start, groups, library, onClose }: {
  photos: Media[];
  start: number;
  groups: Group[];
  library: Library;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(start);
  const [editing, setEditing] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const photo = photos[Math.min(index, photos.length - 1)]!;
  const urls = usePhotoUrls(photos.slice(Math.max(0, index - 1), index + 2).map((p) => p.id), "display");
  const person = usePeople().people.get(photo.uploaded_by ?? "");
  const step = (by: number) => setIndex((i) => Math.min(photos.length - 1, Math.max(0, i + by)));

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    play("open");
    return () => {
      element.close();
      play("close");
    };
  }, []);

  const touched = useRef({ x: 0, y: 0 });
  async function saveOriginal() {
    const link = (await photoUrls([photo.id], "original"))[photo.id];
    if (link) location.assign(link);
  }

  return (
    <dialog
      ref={dialog}
      className="viewer"
      aria-label="Photo"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (editing) return;
        if (event.key === "ArrowRight") step(1);
        if (event.key === "ArrowLeft") step(-1);
      }}
      // Only the space around the photo is the dialog itself
      onClick={(event) => event.target === dialog.current && onClose()}
      onTouchStart={(event) => (touched.current = { x: event.changedTouches[0]!.clientX, y: event.changedTouches[0]!.clientY })}
      onTouchEnd={(event) => {
        if (editing) return;
        const across = event.changedTouches[0]!.clientX - touched.current.x;
        const down = event.changedTouches[0]!.clientY - touched.current.y;
        if (down > 80 && down > 1.5 * Math.abs(across)) onClose();
        else if (Math.abs(across) > 50 && Math.abs(across) > Math.abs(down)) step(across < 0 ? 1 : -1);
      }}
    >
      <figure key={photo.id} className="polaroid">
        {urls[photo.id]
          ? <Photo className="photo" src={urls[photo.id]!} alt={photo.caption ?? ""} style={{ aspectRatio: `${photo.width} / ${photo.height}` }} />
          : <div className="photo waiting" style={{ aspectRatio: `${photo.width} / ${photo.height}` }} />}
        <figcaption>{photo.caption ?? takenAt(photo).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}</figcaption>
      </figure>

      {person && <p className="added-by"><Avatar person={person} /> Added by {person.display_name}</p>}

      <div className="viewer-bar">
        <button className="button quiet" onClick={() => step(-1)} disabled={index === 0}>Back</button>
        <button className="button quiet" onClick={() => setEditing(true)}>Change</button>
        <button className="button quiet" onClick={() => void saveOriginal().catch(console.error)}>Save</button>
        <button className="button quiet" onClick={() => step(1)} disabled={index >= photos.length - 1}>Next</button>
      </div>
      <button className="close" onClick={onClose} aria-label="Close">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M9 9L23 23M23 9L9 23" /></svg>
      </button>

      {editing && (
        <Modal title="This photo" onClose={() => setEditing(false)}>
          <PhotoForm photo={photo} groups={groups} library={library} onDone={() => setEditing(false)} />
        </Modal>
      )}
    </dialog>
  );
}

function PhotoForm({ photo, groups, library: { media }, onDone }: {
  photo: Media;
  groups: Group[];
  library: Library;
  onDone: () => void;
}) {
  const { busy, attempt, trouble } = useAttempt();
  const save = (values: Partial<Media>) =>
    attempt(async () => {
      await media.change(photo.id, values);
      onDone();
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void save({ caption: String(form.get("caption")).trim() || null, event_id: String(form.get("event")) || null });
      }}
    >
      <label>Caption<input name="caption" maxLength={120} placeholder="optional" defaultValue={photo.caption ?? ""} /></label>
      <label>
        Event
        <select name="event" defaultValue={photo.event_id ?? ""}>
          <option value="">None, just the day</option>
          {groups.map(({ event }) => event && (
            <option key={event.id} value={event.id}>{event.title} ({dayLabel(event.starts_on)})</option>
          ))}
        </select>
      </label>
      {trouble}
      <div className="row">
        <button type="button" className="link remove" disabled={busy} onClick={() => save({ on_timeline: !photo.on_timeline })}>
          {photo.on_timeline ? "Hide from timeline" : "Show on timeline"}
        </button>
        <button type="button" className="button quiet" onClick={onDone}>Cancel</button>
        <button className="button" disabled={busy}>Save</button>
      </div>
    </form>
  );
}
