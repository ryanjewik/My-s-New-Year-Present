import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { UnreadablePhoto } from "../lib/images";
import { addPhoto, canStorePhotos } from "../lib/photos";
import { Page } from "./Page";

interface Item {
  key: number;
  file: File;
  preview: string;
  status: "waiting" | "adding" | "added" | "failed";
  note: string;
}

let nextKey = 0;

export function AddPhotos() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const previews = useRef<string[]>([]);

  useEffect(() => () => previews.current.forEach((url) => URL.revokeObjectURL(url)), []);

  // Losing the page mid-upload would leave photos behind, so ask first.
  useEffect(() => {
    if (!busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy]);

  const change = (key: number, changes: Partial<Item>) =>
    setItems((all) => all.map((item) => (item.key === key ? { ...item, ...changes } : item)));

  /** One at a time: full-size photos use a lot of memory on a phone. */
  async function upload(queue: Item[]) {
    setBusy(true);
    for (const { key, file } of queue) {
      change(key, { status: "adding", note: "Adding..." });
      try {
        const { takenAt, lat } = await addPhoto(file);
        const date = takenAt && new Date(takenAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
        change(key, { status: "added", note: `Added. ${date ?? "No date"}, ${lat === null ? "no location" : "with location"}` });
      } catch (error) {
        console.error(error);
        change(key, {
          status: "failed",
          note: error instanceof UnreadablePhoto ? "This browser can't open this kind of photo." : "Didn't upload. Try again.",
        });
      }
    }
    setBusy(false);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const added = [...(event.target.files ?? [])].map((file): Item => {
      const preview = URL.createObjectURL(file);
      previews.current.push(preview);
      return { key: nextKey++, file, preview, status: "waiting", note: "Waiting" };
    });
    event.target.value = "";
    setItems((all) => [...all, ...added]);
    void upload(added);
  }

  const failed = items.filter((item) => item.status === "failed");

  return (
    <Page title="Add photos" name="add">
      <div className="drop paper">
        {items.length === 0 ? (
          <div className="stack" aria-hidden="true">
            <div className="polaroid small"><div className="picture" /></div>
            <div className="polaroid small"><div className="picture" /></div>
            <div className="polaroid small"><div className="picture empty">photo</div></div>
          </div>
        ) : (
          <ul className="uploads" aria-live="polite">
            {items.map((item) => (
              <li key={item.key} className={item.status}>
                <img src={item.preview} alt="" />
                <span>{item.file.name}<small>{item.note}</small></span>
              </li>
            ))}
          </ul>
        )}

        <p>
          {canStorePhotos
            ? "Pick the original photos if you can. They keep their date and place."
            : "Photo storage isn't connected yet."}
        </p>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          onChange={choose}
        />
        <div className="row">
          {failed.length > 0 && (
            <button className="button quiet" disabled={busy} onClick={() => upload(failed)}>Try again</button>
          )}
          <button className="button" disabled={busy || !canStorePhotos} onClick={() => picker.current?.click()}>
            {busy ? "Adding..." : items.length ? "Add more" : "Choose photos"}
          </button>
        </div>
      </div>
    </Page>
  );
}
