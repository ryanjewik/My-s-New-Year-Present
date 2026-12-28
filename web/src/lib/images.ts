import exifr from "exifr";

const DISPLAY = 2048;
const THUMB = 400;

export interface PhotoDetails {
  /** Camera's local time with no time zone, like 2026-10-17T10:38:40 */
  takenAt: string | null;
  lat: number | null;
  lng: number | null;
}

/** "2026:10:17 10:38:40" -> "2026-10-17T10:38:40". Cameras with no clock set write zeros. */
export function cameraTime(value: unknown): string | null {
  const match = String(value ?? "").match(/^(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d)/);
  if (!match || match[1] === "0000") return null;
  return `${match[1]}-${match[2]}-${match[3]}T${match[4]}`;
}

/** Read this from the original file: resized copies lose it. */
export async function readDetails(file: File): Promise<PhotoDetails> {
  const [tags, gps] = await Promise.all([
    exifr.parse(file, { pick: ["DateTimeOriginal", "CreateDate"], reviveValues: false }).catch(() => null),
    exifr.gps(file).catch(() => null),
  ]);
  const found = Number.isFinite(gps?.latitude) && Number.isFinite(gps?.longitude);
  return {
    takenAt: cameraTime(tags?.DateTimeOriginal ?? tags?.CreateDate),
    lat: found ? gps!.latitude : null,
    lng: found ? gps!.longitude : null,
  };
}

/** Shrinks a size to fit within `limit`, never enlarging it. */
export function fit(width: number, height: number, limit: number) {
  const scale = Math.min(1, limit / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function draw(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

const encode = (canvas: HTMLCanvasElement, type: string, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't resize"))), type, quality),
  );

/** WebP is about half the size of JPEG. Safari can show it but not make it, and hands back a PNG instead. */
async function compress(canvas: HTMLCanvasElement) {
  const webp = await encode(canvas, "image/webp", 0.8);
  return webp.type === "image/webp" ? webp : encode(canvas, "image/jpeg", 0.85);
}

export class UnreadablePhoto extends Error {}

/** Makes the smaller copies. The browser turns the photo the right way up as it draws. */
export async function makeCopies(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new UnreadablePhoto();
    });
    const { naturalWidth: width, naturalHeight: height } = image;
    const large = fit(width, height, DISPLAY);
    const small = fit(width, height, THUMB);
    const display = draw(image, large.width, large.height);
    const thumb = draw(display, small.width, small.height);
    return { width, height, display: await compress(display), thumb: await compress(thumb) };
  } finally {
    URL.revokeObjectURL(url);
  }
}
