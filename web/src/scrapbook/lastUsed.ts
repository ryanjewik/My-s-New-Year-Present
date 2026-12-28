import type { Media } from "../lib/media";
import type { PageItem } from "./geometry";

/** A sticker cut from a photo, or a drawn one that comes with the app. */
export type Sticker = { key: string; media: Media; art?: undefined } | { key: string; art: string; media?: undefined };

/** Every sticker, the last one used first. Making one counts as using it. Drawn ones never used go last, in their usual order. */
export function byLastUsed(cutOuts: Media[], drawn: string[], items: PageItem[]): Sticker[] {
  const used = new Map<string, number>();
  for (const { type, media_id, content, created_at } of items) {
    const key = media_id ?? content.art;
    if (type !== "sticker" || !key) continue;
    used.set(key, Math.max(used.get(key) ?? 0, Date.parse(created_at)));
  }
  const all: [number, Sticker][] = [
    ...cutOuts.map((media): [number, Sticker] => [Math.max(Date.parse(media.created_at), used.get(media.id) ?? 0), { key: media.id, media }]),
    ...drawn.map((art): [number, Sticker] => [used.get(art) ?? 0, { key: art, art }]),
  ];
  return all.sort(([a], [b]) => b - a).map(([, sticker]) => sticker);
}
