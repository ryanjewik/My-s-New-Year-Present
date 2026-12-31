import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { type Media, type TripEvent, everyPhoto, findPhotos } from "../lib/media";
import { forgetFailure, makeSticker } from "../lib/stickers";
import { usePhotoUrls } from "../lib/usePhotoUrls";
import { Loading } from "../pages/Loading";
import { Modal } from "../pages/Modal";
import type { useMedia } from "../lib/library";
import { Icon } from "./controls";
import { FingerScroll } from "./FingerScroll";
import { Filters, PhotoMonths } from "./PhotoMonths";

type Step =
  | { name: "choose" }
  | { name: "gallery" }
  | { name: "photo"; source: Media | File; error?: string }
  | { name: "cutting"; source: Media | File }
  /** `isNew` is false when that photo had already been made into a sticker */
  | { name: "done"; sticker: Media; isNew: boolean };

/** Pick a photo, remove its background, and it's saved with the other stickers. */
export function AddSticker({ media, events, onPlace, onClose }: {
  media: ReturnType<typeof useMedia>;
  events: TripEvent[];
  onPlace: (sticker: Media) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>({ name: "choose" });
  const [filter, setFilter] = useState(everyPhoto);
  const picker = useRef<HTMLInputElement>(null);
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => void (isOpen.current = false);
  }, []);

  const rows = media.rows ?? [];
  const photos = rows.filter((item) => item.kind === "photo");
  const found = findPhotos(photos, filter, new Set(rows.flatMap((item) => item.source_media_id ?? [])));

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) setStep({ name: "photo", source: file });
  }

  async function removeBackground(source: Media | File) {
    const already = !(source instanceof File) && rows.find((item) => item.kind === "sticker" && item.source_media_id === source.id);
    if (already) return setStep({ name: "done", sticker: already, isNew: false });
    setStep({ name: "cutting", source });
    const result = await makeSticker(source);
    // Closed in the meantime: the list of stickers shows how it went instead
    if (!isOpen.current) return;
    if ("sticker" in result) return setStep({ name: "done", sticker: result.sticker, isNew: true });
    forgetFailure(result.key);
    setStep({ name: "photo", source, error: result.error });
  }

  return (
    <Modal title="Add sticker" wide={step.name === "gallery"} onClose={onClose}>
      <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={choose} />

      {step.name === "choose" && (
        <>
          <p>Pick a photo and we'll cut out whoever, or whatever, is in it. Anything you upload is added to our photos too.</p>
          <div className="choices">
            <button className="blue" onClick={() => picker.current?.click()}><Icon d="M16 21V6M9 13L16 6L23 13M6 20V27H26V20" />Upload a photo</button>
            <button className="pink" onClick={() => setStep({ name: "gallery" })}><Icon d="M5 6H27V26H5ZM5 21L12 14L19 21L22 18L27 23M21 11v.01" />Choose from our photos</button>
          </div>
          <div className="row"><button className="button quiet" onClick={onClose}>Cancel</button></div>
        </>
      )}

      {step.name === "gallery" && (
        <>
          <Filters photos={photos} events={events} filter={filter} onFilter={setFilter} unusedLabel="Not a sticker yet" />
          <FingerScroll className="sticker-photos">
            {media.rows === null ? (media.failed ? <p>Couldn't load your photos. Refresh to try again.</p> : <Loading inline label="Loading photos" />)
              : found.length === 0 ? <p>{photos.length ? "No photos match." : "No photos yet."}</p>
              : (
                <PhotoMonths photos={found}>
                  {(photo, label, picture) => <button key={photo.id} className="tray-item" aria-label={label} onClick={() => setStep({ name: "photo", source: photo })}>{picture}</button>}
                </PhotoMonths>
              )}
          </FingerScroll>
          <div className="row"><button className="button quiet" onClick={() => setStep({ name: "choose" })}>Back</button></div>
        </>
      )}

      {(step.name === "photo" || step.name === "cutting") && (
        <>
          <Preview source={step.source} busy={step.name === "cutting"} />
          {step.name === "cutting" && <p role="status">Warming up the scissors. The first one can take half a minute. You can close this, and it'll turn up in your stickers.</p>}
          {step.name === "photo" && step.error && <p className="error" role="alert">{step.error}</p>}
          <div className="row">
            {step.name === "photo"
              ? <button className="button quiet" onClick={() => setStep(step.source instanceof File ? { name: "choose" } : { name: "gallery" })}>Back</button>
              : <button className="button quiet" onClick={onClose}>Close</button>}
            <button className="button" disabled={step.name === "cutting"} onClick={() => void removeBackground(step.source)}>{step.name === "cutting" ? "Cutting..." : "Remove background"}</button>
          </div>
        </>
      )}

      {step.name === "done" && <Done sticker={step.sticker} isNew={step.isNew} media={media} onPlace={onPlace} onClose={onClose} />}
    </Modal>
  );
}

/** The photo that's about to be cut out. */
function Preview({ source, busy }: { source: Media | File; busy: boolean }) {
  const isFile = source instanceof File;
  const [fileUrl, setFileUrl] = useState<string | null>(null);
  const urls = usePhotoUrls([isFile ? null : source.id], "display");
  useEffect(() => {
    if (!(source instanceof File)) return;
    const url = URL.createObjectURL(source);
    setFileUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);
  const url = isFile ? fileUrl : urls[source.id];
  return <div className={`sticker-preview ${busy ? "cutting" : ""}`}>{url && <img src={url} alt="The photo you picked" />}</div>;
}

function Done({ sticker, isNew, media, onPlace, onClose }: { sticker: Media; isNew: boolean; media: ReturnType<typeof useMedia>; onPlace: (sticker: Media) => void; onClose: () => void }) {
  const urls = usePhotoUrls([sticker.id], "display");
  const [failed, setFailed] = useState(false);
  async function discard() {
    try {
      await media.remove(sticker.id);
      onClose();
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
  }
  return (
    <>
      <div className="sticker-preview done">{urls[sticker.id] && <img src={urls[sticker.id]} alt="Your new sticker" />}</div>
      <p role="status">{isNew ? "Saved to your stickers." : "You've already made this one into a sticker."}</p>
      {failed && <p className="error" role="alert">That didn't work. Try again.</p>}
      <div className="row">
        {isNew && <button className="link remove" onClick={() => void discard()}>Discard</button>}
        <button className="button quiet" onClick={onClose}>Done</button>
        <button className="button" onClick={() => onPlace(sticker)}>Put on page</button>
      </div>
    </>
  );
}
