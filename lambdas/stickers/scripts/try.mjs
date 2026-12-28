// Cuts out a photo from this computer: npm run try -- photo.jpg result-folder
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { build } from "esbuild";
import * as ort from "onnxruntime-node";
import sharp from "sharp";

await build({ entryPoints: ["src/cutout.ts"], outfile: "node_modules/.cache/try.mjs", bundle: true, platform: "node", format: "esm", packages: "external" });
const { cutOut } = await import("../node_modules/.cache/try.mjs");
const [folder, ...photos] = [process.argv.at(-1), ...process.argv.slice(2, -1)];
mkdirSync(folder, { recursive: true });

const started = Date.now();
const model = await ort.InferenceSession.create("model/isnet-general-use.onnx");
console.log(`Model ready in ${Date.now() - started} ms`);
for (const photo of photos) {
  // The same version the app makes when a photo is uploaded
  const display = await sharp(readFileSync(photo)).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const start = Date.now();
  const sticker = await cutOut(display, model);
  const kb = (name) => `${name} ${Math.round(sticker[name].length / 1024)} KB`;
  console.log(`${basename(photo)}: ${Date.now() - start} ms, ${sticker.width}x${sticker.height}, ${kb("original")}, ${kb("display")}, ${kb("thumb")}, memory ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
  writeFileSync(join(folder, `${basename(photo)}.webp`), sticker.display);
}
