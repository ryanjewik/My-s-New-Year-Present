import { makeCopies, readDetails } from "./images";
import { LINKS, getSession, isDemo, neon } from "./neon";
import { patientFetch } from "./patient";

const filesUrl = import.meta.env.VITE_FILES_URL;

/** False until the AWS side is set up. See the README. */
export const canStorePhotos = Boolean(neon && filesUrl) || isDemo;

type Size = "original" | "display" | "thumb";

/** Asks one of our Lambdas for something, proving who's signed in. `send` can be patient if asking twice does no harm. */
export async function askLambda<Result>(url: string, body: object, send = fetch): Promise<Result> {
  const session = await getSession();
  const response = await send(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Object.assign(new Error(`${new URL(url).pathname} answered ${response.status}`), { status: response.status });
  return response.json() as Promise<Result>;
}
const askForLinks = <Result>(path: "/uploads" | "/downloads" | "/song", body: object) => askLambda<Result>(filesUrl + path, body, patientFetch);

const typesByEnding: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
};

/** An old-style request, because fetch can't say how much has been sent. */
function put(url: string, body: Blob, type: string, onSent: (bytes: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", type);
    request.upload.onprogress = (event) => onSent(event.loaded);
    request.onload = () => (request.status < 300 ? resolve() : reject(new Error(`Upload answered ${request.status}`)));
    request.onerror = () => reject(new Error("Upload lost its connection"));
    request.send(body);
  });
}

/** A link to the song for Wrapped, or null if there isn't one. */
export async function songUrl(): Promise<string | null> {
  if (isDemo) return import.meta.env.VITE_SAMPLE_SONG ?? null;
  return canStorePhotos ? (await askForLinks<{ url: string }>("/song", {})).url : null;
}

let lastCopy: Promise<unknown> = Promise.resolve();
/** Resizes one photo at a time, even when several are uploading: full-size photos use a lot of memory on a phone. */
function copiesInTurn(file: File) {
  const copies = lastCopy.then(() => makeCopies(file));
  lastCopy = copies.catch(() => {});
  return copies;
}

export interface UploadEvents {
  onPreview: (thumb: Blob) => void;
  /** 0 to 1 */
  onProgress: (done: number) => void;
}

/** Uploads one photo, then records it, so a failed upload never leaves a broken photo behind. */
export async function addPhoto(file: File, { onPreview, onProgress }: UploadEvents) {
  if (import.meta.env.DEV && isDemo) return (await import("./demo")).sampleUpload(file, { onPreview, onProgress });
  const type = file.type || typesByEnding[file.name.split(".").pop()!.toLowerCase()] || "";
  const details = await readDetails(file);
  const copies = await copiesInTurn(file);
  onPreview(copies.thumb);
  const { id, urls } = await askForLinks<{ id: string; urls: Record<Size, string> }>("/uploads", {
    originalType: type,
    smallType: copies.display.type,
  });

  const total = file.size + copies.display.size + copies.thumb.size;
  const sent: Record<Size, number> = { original: 0, display: 0, thumb: 0 };
  const send = (size: Size, body: Blob, bodyType: string) =>
    put(urls[size], body, bodyType, (bytes) => {
      sent[size] = bytes;
      onProgress(Math.min(1, (sent.original + sent.display + sent.thumb) / total));
    });
  await Promise.all([send("original", file, type), send("display", copies.display, copies.display.type), send("thumb", copies.thumb, copies.display.type)]);

  const { error } = await neon!.from("media").insert({
    id,
    kind: "photo",
    original_filename: file.name,
    mime_type: type,
    width: copies.width,
    height: copies.height,
    taken_at: details.takenAt,
    lat: details.lat,
    lng: details.lng,
  });
  if (error) throw error;
  return { id, ...details };
}

/**
 * Links already handed out. They're kept for this tab, because a new link makes the browser
 * download the same photo again.
 */
const cache = new Map<string, { url: string; until: number }>(JSON.parse(sessionStorage.getItem(LINKS) ?? "[]"));
const REUSE_FOR = 50 * 60 * 1000; // links last an hour
const MOST_AT_ONCE = 200; // the most the Lambda accepts

/** Links for showing photos. IDs that can't be shown are missing from the result. */
export async function photoUrls(ids: string[], size: Size): Promise<Record<string, string>> {
  if (import.meta.env.DEV && isDemo) return (await import("./demo")).samplePhotos(ids);
  if (!canStorePhotos) return {};
  const fresh = (id: string) => (cache.get(`${size}/${id}`)?.until ?? 0) > Date.now();
  const missing = [...new Set(ids)].filter((id) => !fresh(id));
  for (let i = 0; i < missing.length; i += MOST_AT_ONCE) {
    const batch = missing.slice(i, i + MOST_AT_ONCE);
    const { urls } = await askForLinks<{ urls: Record<string, string> }>("/downloads", { ids: batch, size });
    for (const [id, url] of Object.entries(urls)) cache.set(`${size}/${id}`, { url, until: Date.now() + REUSE_FOR });
  }
  if (missing.length > 0) sessionStorage.setItem(LINKS, JSON.stringify([...cache].filter(([, { until }]) => until > Date.now())));
  return Object.fromEntries(ids.filter(fresh).map((id) => [id, cache.get(`${size}/${id}`)!.url]));
}
