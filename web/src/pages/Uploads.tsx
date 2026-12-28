import { type CSSProperties, type ChangeEvent, useEffect, useRef } from "react";
import { canStorePhotos } from "../lib/photos";
import { play } from "../lib/sounds";
import { addUploads, clearUploads, retryUploads, showUploads, useUploads } from "../lib/uploads";
import { Modal } from "./Modal";

const photos = (count: number) => `${count} photo${count === 1 ? "" : "s"}`;
const Bar = ({ progress }: { progress: number }) => <span className="bar" aria-hidden="true"><i style={{ "--done": progress } as CSSProperties} /></span>;

/** The dialog for adding photos, opened from anywhere with showUploads. It also runs the strip along the top. */
export function Uploads() {
  const { uploads, open, busy, total, added, failed, progress } = useUploads();
  const showStrip = total > 0;

  // Leaving the site mid-upload would lose photos, so ask first
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const wasBusy = useRef(false);
  useEffect(() => {
    if (wasBusy.current && !busy && added > 0) play("ready");
    wasBusy.current = busy;
  }, [busy, added]);

  // Once everything is in, say so for a moment, then tidy up
  useEffect(() => {
    if (open || busy || failed || !total) return;
    const timer = setTimeout(clearUploads, 4000);
    return () => clearTimeout(timer);
  }, [open, busy, failed, total]);

  // Makes room for the strip. See --screen in app.css.
  useEffect(() => {
    document.documentElement.classList.toggle("uploading", showStrip);
  }, [showStrip]);

  const summary = busy ? `${added} of ${total} uploaded`
    : failed ? `${photos(failed)} didn't upload`
    : `${photos(added)} added`;

  return (
    <>
      {showStrip && (
        <button className="upload-strip" onClick={() => showUploads(true)}>
          <span role="status">{summary}</span>
          <Bar progress={progress} />
          <span>{busy ? `${Math.floor(progress * 100)}%` : "View"}</span>
        </button>
      )}
      {open && <UploadDialog summary={summary} uploads={uploads} busy={busy} failed={failed} progress={progress} />}
    </>
  );
}

function UploadDialog({ uploads, busy, failed, progress, summary }: Pick<ReturnType<typeof useUploads>, "uploads" | "busy" | "failed" | "progress"> & { summary: string }) {
  const picker = useRef<HTMLInputElement>(null);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    if (files.length) addUploads(files);
  }

  return (
    <Modal title="Add photos" onClose={() => showUploads(false)}>
      {uploads.length === 0 ? (
        <div className="stack" aria-hidden="true">
          <div className="polaroid small"><div className="picture" /></div>
          <div className="polaroid small"><div className="picture" /></div>
          <div className="polaroid small"><div className="picture empty">photo</div></div>
        </div>
      ) : (
        <>
          <div className="upload-total">
            <strong>{summary}</strong>
            <Bar progress={progress} />
          </div>
          <ul className="uploads">
            {uploads.map((upload) => (
              <li key={upload.key} className={upload.status}>
                {upload.preview ? <img src={upload.preview} alt="" /> : <span className="waiting" />}
                <span>
                  {upload.file.name}
                  <small>{upload.note}</small>
                  {(upload.status === "adding" || upload.status === "waiting") && <Bar progress={upload.progress} />}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <p>
        {!canStorePhotos ? "Photo storage isn't connected yet."
          : busy ? "You can close this and keep going. Just keep the site open."
          : "Pick the original photos if you can. They keep their date and place."}
      </p>
      <input ref={picker} type="file" multiple hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={choose} />
      <div className="row">
        {failed > 0 && !busy && <button className="link remove" onClick={clearUploads}>Clear list</button>}
        {uploads.some((upload) => upload.status === "failed" && upload.canRetry) && <button className="button quiet" onClick={retryUploads}>Try again</button>}
        <button className="button quiet" onClick={() => showUploads(false)}>Close</button>
        <button className="button" disabled={!canStorePhotos} onClick={() => picker.current?.click()}>{uploads.length ? "Add more" : "Choose photos"}</button>
      </div>
    </Modal>
  );
}
