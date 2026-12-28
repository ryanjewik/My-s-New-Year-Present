// Remakes the smaller copies of photos as WebP, about half the size. Only says what it would do, unless given --write.
// S3 keeps the old versions for 90 days. Usage: npm run shrink -- --write
import { execFileSync } from "node:child_process";
import { GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";

const write = process.argv.includes("--write");
const output = JSON.parse(execFileSync("terraform", ["output", "-json"], { cwd: new URL("../../../infra", import.meta.url), encoding: "utf8" }));
const Bucket = output.photos_bucket.value;
const s3 = new S3Client({ region: process.env.AWS_REGION ?? "us-east-1", profile: process.env.AWS_PROFILE });
const limits = { display: 2048, thumb: 400 };

const { Contents = [], IsTruncated } = await s3.send(new ListObjectsV2Command({ Bucket, Prefix: "media/" }));
if (IsTruncated) throw new Error("More than 1,000 files. Teach this script to read further pages first.");
const ids = [...new Set(Contents.map(({ Key }) => Key.split("/")[1]))];
const read = async (Key) => Buffer.from(await (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body.transformToByteArray());

let [before, after, changed] = [0, 0, 0];
async function shrink(id) {
  const kinds = await Promise.all(Object.keys(limits).map(async (size) => (await s3.send(new HeadObjectCommand({ Bucket, Key: `media/${id}/${size}` }))).ContentType));
  // Stickers and newer photos already are
  if (kinds.every((kind) => kind === "image/webp")) return;
  const original = await read(`media/${id}/original`);
  for (const [size, limit] of Object.entries(limits)) {
    const Key = `media/${id}/${size}`;
    const old = Contents.find((file) => file.Key === Key).Size;
    const Body = await sharp(original).rotate().resize(limit, limit, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
    if (Body.length >= old) continue;
    before += old;
    after += Body.length;
    changed++;
    if (write) await s3.send(new PutObjectCommand({ Bucket, Key, Body, ContentType: "image/webp" }));
  }
}
const waiting = [...ids];
await Promise.all(Array.from({ length: 4 }, async () => { while (waiting.length) await shrink(waiting.pop()); }));
const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
console.log(`${write ? "Remade" : "Would remake"} ${changed} files: ${mb(before)} becomes ${mb(after)}`);
