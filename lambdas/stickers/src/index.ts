import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import type { APIGatewayProxyStructuredResultV2, LambdaFunctionURLEvent } from "aws-lambda";
import { InferenceSession } from "onnxruntime-node";
// The same login checks as the function that hands out file links
import { isMember, query, verifiedToken } from "../../files/src/neon";
import { NothingFound, cutOut, isUsable } from "./cutout";

const s3 = new S3Client();
const Bucket = process.env.BUCKET!;
const MODEL = "models/isnet-general-use.onnx";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

interface Media {
  id: string;
  kind: "photo" | "sticker";
  original_filename: string;
  taken_at: string | null;
}

const reply = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});
const refuse = (statusCode: number, message: string) => reply(statusCode, { message });

async function read(Key: string): Promise<Buffer> {
  const { Body } = await s3.send(new GetObjectCommand({ Bucket, Key }));
  return Buffer.from(await Body!.transformToByteArray());
}

let model: Promise<InferenceSession> | undefined;
/** Loaded once, then reused for as long as AWS keeps this copy running. */
function loadModel() {
  model ??= read(MODEL).then((data) => InferenceSession.create(data));
  // Try again next time instead of remembering the failure
  model.catch(() => (model = undefined));
  return model;
}

/** Cuts out a photo, saves the sticker in three sizes, then records it. */
async function makeSticker(token: string, picture: Promise<Buffer> | Buffer, about: { name: string; taken_at: string | null; source_media_id: string | null }) {
  const [photo, ready] = await Promise.all([picture, loadModel()]);
  const { width, height, ...sizes } = await cutOut(photo, ready);
  const id = randomUUID();
  await Promise.all(
    Object.entries(sizes).map(([size, Body]) =>
      s3.send(new PutObjectCommand({ Bucket, Key: `media/${id}/${size}`, Body, ContentType: size === "original" ? "image/png" : "image/webp" })),
    ),
  );
  // Recorded last, so a sticker never shows up without its files
  const { name, ...rest } = about;
  const [sticker] = await query<Media>(token, "media", {
    method: "POST",
    headers: { "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      ...rest, id, kind: "sticker", on_timeline: false,
      original_filename: `${name.replace(/\.[^.]+$/, "")} sticker.png`, mime_type: "image/png", width, height,
    }),
  });
  return reply(200, { sticker });
}

/**
 * Makes a sticker from a photo we already have, { mediaId }, or from one sent along, { image, name }, as base64.
 * Photos sent along aren't kept. Answers with { sticker }.
 */
export async function handler(event: LambdaFunctionURLEvent): Promise<APIGatewayProxyStructuredResultV2> {
  if (event.requestContext.http.method !== "POST") return refuse(405, "Use POST.");
  const token = await verifiedToken(event.headers.authorization);
  if (!token) return refuse(401, "Sign in first.");

  let body: { mediaId?: unknown; image?: unknown; name?: unknown };
  try {
    const text = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString() : event.body;
    body = JSON.parse(text || "{}") ?? {};
  } catch {
    return refuse(400, "That isn't valid JSON.");
  }
  const { mediaId, image, name } = body;

  try {
    if (typeof image === "string") {
      if (!(await isMember(token))) return refuse(403, "This is a private site.");
      const picture = Buffer.from(image, "base64");
      if (!(await isUsable(picture))) return refuse(400, "That isn't a photo this can use.");
      return await makeSticker(token, picture, { name: typeof name === "string" ? name.slice(0, 200) : "photo", taken_at: null, source_media_id: null });
    }

    if (typeof mediaId !== "string" || !uuid.test(mediaId)) return refuse(400, "Send a photo or its media ID.");
    const [photos, made] = await Promise.all([
      query<Media>(token, `media?select=id,kind,original_filename,taken_at&kind=eq.photo&id=eq.${mediaId}`),
      query<Media>(token, `media?select=*&kind=eq.sticker&source_media_id=eq.${mediaId}&order=created_at&limit=1`),
    ]);
    const photo = photos[0];
    if (!photo) return refuse(404, "Photo not found.");
    // Asked twice, perhaps because the phone lost its connection the first time
    if (made[0]) return reply(200, { sticker: made[0] });

    return await makeSticker(token, read(`media/${mediaId}/display`), { name: photo.original_filename, taken_at: photo.taken_at, source_media_id: mediaId });
  } catch (error) {
    if (error instanceof NothingFound) return refuse(422, "Couldn't find anything to cut out in this photo.");
    console.error(error);
    return refuse(502, "Something went wrong. Try again.");
  }
}
