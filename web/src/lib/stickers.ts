import { useSyncExternalStore } from "react";
import { UnreadablePhoto, makeCopies } from "./images";
import type { Media } from "./media";
import { isDemo, neon } from "./neon";
import { askLambda, photoUrls } from "./photos";
import { reloadRows } from "./useRows";

const stickersUrl = import.meta.env.VITE_STICKERS_URL;

/** False until the AWS side is set up. See the README. */
export const canMakeStickers = Boolean(neon && stickersUrl) || isDemo;

/** A photo being cut out, or one that didn't work. */
export interface Making {
  key: string;
  preview: string | null;
  error: string | null;
}

// Kept outside React, so cutting carries on after the dialog is closed
let making: Making[] = [];
const listeners = new Set<() => void>();
let nextKey = 0;

function set(next: Making[]) {
  making = next;
  listeners.forEach((listener) => listener());
}
export const forgetFailure = (key: string) => set(making.filter((one) => one.key !== key));

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]!);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

async function cut(source: Media | File): Promise<Media> {
  if (import.meta.env.DEV && isDemo) return (await (await import("./demo")).sampleSticker(source)).sticker;
  const body = source instanceof File ? { image: await toBase64((await makeCopies(source)).display), name: source.name } : { mediaId: source.id };
  return (await askLambda<{ sticker: Media }>(stickersUrl, body)).sticker;
}

function reasonFor(error: unknown): string {
  if (error instanceof UnreadablePhoto) return "This browser can't open this kind of photo.";
  if ((error as { status?: number }).status === 422) return "Couldn't find anything to cut out in that photo.";
  return "That didn't work. Try again.";
}

/**
 * Removes the background from one of our photos, or from a file, and saves the result as a sticker.
 * A file is only used for this. It isn't added to our photos.
 */
export async function makeSticker(source: Media | File): Promise<{ sticker: Media } | { error: string; key: string }> {
  const key = `making-${nextKey++}`;
  const preview = source instanceof File ? URL.createObjectURL(source) : ((await photoUrls([source.id], "thumb").catch(() => ({}) as Record<string, string>))[source.id] ?? null);
  set([{ key, preview, error: null }, ...making]);
  try {
    const sticker = await cut(source);
    forgetFailure(key);
    reloadRows();
    return { sticker };
  } catch (failure) {
    console.error(failure);
    const error = reasonFor(failure);
    set(making.map((one) => (one.key === key ? { ...one, error } : one)));
    return { error, key };
  } finally {
    if (source instanceof File && preview) URL.revokeObjectURL(preview);
  }
}

export const useMaking = () =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, () => making);
