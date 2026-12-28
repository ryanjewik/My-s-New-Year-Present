import { useSyncExternalStore } from "react";
import { UnreadablePhoto } from "./images";
import { addPhoto } from "./photos";
import { type Upload, overall } from "./uploadProgress";
import { reloadRows } from "./useRows";

/** Photos sent at the same time. More than this just makes each one slower. */
const AT_ONCE = 4;

// Kept outside React, so uploads carry on while you move around the site
let state: { uploads: Upload[]; open: boolean } = { uploads: [], open: false };
const listeners = new Set<() => void>();
let nextKey = 0;
let reload: ReturnType<typeof setTimeout> | undefined;

function set(changes: Partial<typeof state>) {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
}
const change = (key: number, changes: Partial<Upload>) =>
  set({ uploads: state.uploads.map((upload) => (upload.key === key ? { ...upload, ...changes } : upload)) });

export const showUploads = (open: boolean) => set({ open });

export function addUploads(files: File[]) {
  const added = files.map((file): Upload => ({ key: nextKey++, file, preview: null, status: "waiting", progress: 0, note: "Waiting", canRetry: true }));
  set({ uploads: [...state.uploads, ...added] });
  startMore();
}

export function retryUploads() {
  set({ uploads: state.uploads.map((upload) => (upload.status === "failed" && upload.canRetry ? { ...upload, status: "waiting", progress: 0, note: "Waiting" } : upload)) });
  startMore();
}

/** Empties the list, unless something is still on its way. */
export function clearUploads() {
  if (state.uploads.some((upload) => upload.status === "waiting" || upload.status === "adding")) return;
  for (const { preview } of state.uploads) if (preview) URL.revokeObjectURL(preview);
  set({ uploads: [] });
}

function startMore() {
  const going = state.uploads.filter((upload) => upload.status === "adding").length;
  const next = state.uploads.filter((upload) => upload.status === "waiting").slice(0, Math.max(0, AT_ONCE - going));
  for (const upload of next) void send(upload);
}

async function send({ key, file }: Upload) {
  change(key, { status: "adding", note: "Getting ready" });
  try {
    const { takenAt, lat } = await addPhoto(file, {
      onPreview: (thumb) => change(key, { preview: URL.createObjectURL(thumb) }),
      onProgress: (progress) => change(key, { progress, note: progress < 1 ? `${Math.round(progress * 100)}%` : "Finishing" }),
    });
    const date = takenAt && new Date(takenAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    change(key, { status: "added", progress: 1, note: `Added. ${date ?? "No date"}, ${lat === null ? "no location" : "with location"}` });
    // So the photos turn up wherever they're being shown, a few at a time
    clearTimeout(reload);
    reload = setTimeout(reloadRows, 400);
  } catch (error) {
    console.error(error);
    const unreadable = error instanceof UnreadablePhoto;
    change(key, { status: "failed", canRetry: !unreadable, note: unreadable ? "This browser can't open this kind of photo." : "Didn't upload. Try again." });
  }
  startMore();
}

export function useUploads() {
  const { uploads, open } = useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => state);
  return { uploads, open, ...overall(uploads, (i) => uploads[i]!.file.size) };
}
