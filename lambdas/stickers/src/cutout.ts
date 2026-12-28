import type { InferenceSession } from "onnxruntime-node";
import * as ort from "onnxruntime-node";
import sharp from "sharp";

/** The model always looks at a square this size. */
const SIDE = 1024;
const DISPLAY = 1200;
const THUMB = 400;
/** Fainter than this, out of 255, doesn't count when finding the edges */
const FAINT = 25;

/** Thrown when there's nothing in the photo that stands out. */
export class NothingFound extends Error {}

/** Whether this is a photo the way the app sends them: made smaller, as a WebP or JPEG. */
export async function isUsable(data: Buffer): Promise<boolean> {
  try {
    const { format, width, height } = await sharp(data).metadata();
    return (format === "webp" || format === "jpeg") && Math.max(width, height) <= 2048;
  } catch {
    return false;
  }
}

/** How much each spot belongs to the subject, 0 to 255, on a SIDE x SIDE grid. */
async function findSubject(photo: Buffer, model: InferenceSession): Promise<Uint8Array> {
  const pixels = await sharp(photo).removeAlpha().toColourspace("srgb").resize(SIDE, SIDE, { fit: "fill", kernel: "lanczos3" }).raw().toBuffer();
  const brightest = pixels.reduce((most, value) => Math.max(most, value), 1);
  // The model wants all the reds, then the greens, then the blues, each from -0.5 to 0.5
  const input = new Float32Array(3 * SIDE * SIDE);
  for (let i = 0; i < SIDE * SIDE; i++) {
    for (let color = 0; color < 3; color++) input[color * SIDE * SIDE + i] = pixels[i * 3 + color]! / brightest - 0.5;
  }

  const results = await model.run({ [model.inputNames[0]!]: new ort.Tensor("float32", input, [1, 3, SIDE, SIDE]) });
  const scores = results[model.outputNames[0]!]!.data as Float32Array;
  let [low, high] = [Infinity, -Infinity];
  for (let i = 0; i < SIDE * SIDE; i++) {
    low = Math.min(low, scores[i]!);
    high = Math.max(high, scores[i]!);
  }
  if (high < 0.5) throw new NothingFound();
  return Uint8Array.from({ length: SIDE * SIDE }, (_, i) => Math.round(((scores[i]! - low) / (high - low)) * 255));
}

/** Clears stray specks: separate pieces much smaller than the biggest one. Changes `mask`. */
export function removeSpecks(mask: Uint8Array, side: number, smallest = 0.02) {
  const piece = new Int32Array(mask.length);
  const sizes = [0];
  const queue = new Int32Array(mask.length);
  for (let first = 0; first < mask.length; first++) {
    if (piece[first] || mask[first]! <= FAINT) continue;
    const name = sizes.length;
    let [read, write] = [0, 0];
    queue[write++] = first;
    piece[first] = name;
    while (read < write) {
      const at = queue[read++]!;
      const x = at % side;
      for (const next of [x > 0 ? at - 1 : -1, x < side - 1 ? at + 1 : -1, at - side, at + side]) {
        if (next < 0 || next >= mask.length || piece[next] || mask[next]! <= FAINT) continue;
        piece[next] = name;
        queue[write++] = next;
      }
    }
    sizes.push(write);
  }
  const enough = sizes.reduce((most, size) => Math.max(most, size), 0) * smallest;
  for (let i = 0; i < mask.length; i++) {
    // Soft edges belong to no piece, and are only kept beside one that stays
    if (piece[i] && sizes[piece[i]!]! < enough) mask[i] = 0;
  }
}

/** The smallest box around the subject, in fractions of the photo. Null if there's nothing there. */
export function edgesOf(mask: Uint8Array, side: number) {
  let [left, top, right, bottom] = [side, side, -1, -1];
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]! <= FAINT) continue;
    const [x, y] = [i % side, Math.floor(i / side)];
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  const [start, end] = [(n: number) => Math.max(0, n - 1) / side, (n: number) => Math.min(side, n + 2) / side];
  return { left: start(left), top: start(top), right: end(right), bottom: end(bottom) };
}

/** Cuts the subject out of a photo and trims the empty edges. */
export async function cutOut(photo: Buffer, model: InferenceSession) {
  const mask = await findSubject(photo, model);
  removeSpecks(mask, SIDE);
  const edges = edgesOf(mask, SIDE);
  if (!edges) throw new NothingFound();

  const { data, info } = await sharp(photo).removeAlpha().toColourspace("srgb").raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const alpha = await sharp(mask, { raw: { width: SIDE, height: SIDE, channels: 1 } })
    .resize(width, height, { fit: "fill", kernel: "lanczos3" }).toColourspace("b-w").raw().toBuffer();

  const left = Math.floor(edges.left * width);
  const top = Math.floor(edges.top * height);
  const box = { left, top, width: Math.ceil(edges.right * width) - left, height: Math.ceil(edges.bottom * height) - top };
  const cut = Buffer.alloc(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data.copy(cut, i * 4, i * 3, i * 3 + 3);
    cut[i * 4 + 3] = alpha[i]!;
  }
  const sticker = await sharp(cut, { raw: { width, height, channels: 4 } }).extract(box).png().toBuffer();

  const smaller = (limit: number) => sharp(sticker).resize(limit, limit, { fit: "inside", withoutEnlargement: true }).webp({ quality: 86 }).toBuffer();
  return { original: sticker, display: await smaller(DISPLAY), thumb: await smaller(THUMB), width: box.width, height: box.height };
}
