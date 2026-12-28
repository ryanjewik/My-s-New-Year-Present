import { makeCopies, readDetails } from "./images";
import { neon } from "./neon";

const filesUrl = import.meta.env.VITE_FILES_URL;

/** False until the AWS side is set up. See the README. */
export const canStorePhotos = Boolean(neon && filesUrl);

type Size = "original" | "display" | "thumb";

/** Asks the files Lambda for links, proving who's signed in. */
async function askForLinks<Result>(path: "/uploads" | "/downloads", body: object): Promise<Result> {
  const { data } = await neon!.auth.getSession();
  const response = await fetch(filesUrl + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Files service answered ${response.status}`);
  return response.json() as Promise<Result>;
}

const typesByEnding: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif",
};

async function put(url: string, body: Blob, type: string) {
  const response = await fetch(url, { method: "PUT", headers: { "Content-Type": type }, body });
  if (!response.ok) throw new Error(`Upload answered ${response.status}`);
}

/** Uploads one photo, then records it, so a failed upload never leaves a broken photo behind. */
export async function addPhoto(file: File) {
  const type = file.type || typesByEnding[file.name.split(".").pop()!.toLowerCase()] || "";
  const details = await readDetails(file);
  const copies = await makeCopies(file);
  const { id, urls } = await askForLinks<{ id: string; urls: Record<Size, string> }>("/uploads", {
    originalType: type,
    smallType: "image/jpeg",
  });

  await Promise.all([
    put(urls.original, file, type),
    put(urls.display, copies.display, "image/jpeg"),
    put(urls.thumb, copies.thumb, "image/jpeg"),
  ]);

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
  return details;
}

const cache = new Map<string, { url: string; until: number }>();
const REUSE_FOR = 50 * 60 * 1000; // links last an hour

/** Links for showing photos. IDs that can't be shown are missing from the result. */
export async function photoUrls(ids: string[], size: Size): Promise<Record<string, string>> {
  if (!canStorePhotos) return {};
  const fresh = (id: string) => (cache.get(`${size}/${id}`)?.until ?? 0) > Date.now();
  const missing = [...new Set(ids)].filter((id) => !fresh(id));
  if (missing.length > 0) {
    const { urls } = await askForLinks<{ urls: Record<string, string> }>("/downloads", { ids: missing, size });
    for (const [id, url] of Object.entries(urls)) cache.set(`${size}/${id}`, { url, until: Date.now() + REUSE_FOR });
  }
  return Object.fromEntries(ids.filter(fresh).map((id) => [id, cache.get(`${size}/${id}`)!.url]));
}
