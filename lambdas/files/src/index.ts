import { randomUUID } from "node:crypto";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { APIGatewayProxyStructuredResultV2, LambdaFunctionURLEvent } from "aws-lambda";
import { isMember, verifiedToken, visibleMedia } from "./neon";

// Without this, links would demand a checksum the browser doesn't send.
const s3 = new S3Client({ requestChecksumCalculation: "WHEN_REQUIRED" });
const Bucket = process.env.BUCKET!;

const UPLOAD_SECONDS = 10 * 60;
const DOWNLOAD_SECONDS = 60 * 60;
/** The song that plays in Wrapped. See the README for how to put it there. */
const SONG = "music/wrapped.m4a";
const MAX_IDS = 200;

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const originalTypes = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const smallTypes = ["image/webp", "image/jpeg", "image/png"];
const sizes = ["original", "display", "thumb"] as const;
type Size = (typeof sizes)[number];

const reply = (statusCode: number, body: unknown): APIGatewayProxyStructuredResultV2 => ({
  statusCode,
  headers: { "content-type": "application/json", "cache-control": "no-store" },
  body: JSON.stringify(body),
});
const refuse = (statusCode: number, message: string) => reply(statusCode, { message });

export async function handler(event: LambdaFunctionURLEvent): Promise<APIGatewayProxyStructuredResultV2> {
  if (event.requestContext.http.method !== "POST") return refuse(405, "Use POST.");

  const token = await verifiedToken(event.headers.authorization);
  if (!token) return refuse(401, "Sign in first.");

  let body: Record<string, unknown>;
  try {
    const text = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString() : event.body;
    body = JSON.parse(text || "{}") ?? {};
  } catch {
    return refuse(400, "That isn't valid JSON.");
  }

  try {
    if (event.rawPath === "/uploads") return await uploads(token, body);
    if (event.rawPath === "/downloads") return await downloads(token, body);
    if (event.rawPath === "/song") return await song(token);
    return refuse(404, "Not found.");
  } catch (error) {
    console.error(error);
    return refuse(502, "Something went wrong. Try again.");
  }
}

/** Makes a new media ID with a link for each version of the photo. */
async function uploads(token: string, { originalType, smallType }: Record<string, unknown>) {
  if (!originalTypes.includes(originalType as string) || !smallTypes.includes(smallType as string)) {
    return refuse(400, "That kind of file isn't supported.");
  }
  if (!(await isMember(token))) return refuse(403, "This is a private site.");

  const id = randomUUID();
  const link = (size: Size, type: unknown) =>
    getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket, Key: `media/${id}/${size}`, ContentType: type as string }),
      { expiresIn: UPLOAD_SECONDS, signableHeaders: new Set(["content-type"]) },
    );

  const [original, display, thumb] = await Promise.all([
    link("original", originalType),
    link("display", smallType),
    link("thumb", smallType),
  ]);
  return reply(200, { id, urls: { original, display, thumb } });
}

/** A link to the song for Wrapped. */
async function song(token: string) {
  if (!(await isMember(token))) return refuse(403, "This is a private site.");
  const command = new GetObjectCommand({ Bucket, Key: SONG, ResponseContentType: "audio/mp4", ResponseCacheControl: "private, max-age=86400" });
  return reply(200, { url: await getSignedUrl(s3, command, { expiresIn: DOWNLOAD_SECONDS }) });
}

/** Links for the photos this person is allowed to see. Unknown IDs are left out. */
async function downloads(token: string, { ids, size }: Record<string, unknown>) {
  if (!Array.isArray(ids) || ids.length > MAX_IDS || !ids.every((id) => typeof id === "string" && uuid.test(id))) {
    return refuse(400, `Send up to ${MAX_IDS} media IDs.`);
  }
  if (!sizes.includes(size as Size)) return refuse(400, "Unknown size.");
  if (ids.length === 0) return reply(200, { urls: {} });

  const media = await visibleMedia(token, ids);
  const links = await Promise.all(
    media.map(async ({ id, original_filename }) => {
      const command = new GetObjectCommand({
        Bucket,
        Key: `media/${id}/${size}`,
        // A photo never changes once it's uploaded, so the browser can keep it
        ResponseCacheControl: "private, max-age=31536000, immutable",
        // Originals are for saving, so the browser downloads them under their own name.
        ...(size === "original" && {
          ResponseContentDisposition: `attachment; filename*=UTF-8''${encodeURIComponent(original_filename)}`,
        }),
      });
      return [id, await getSignedUrl(s3, command, { expiresIn: DOWNLOAD_SECONDS })];
    }),
  );
  return reply(200, { urls: Object.fromEntries(links) });
}
