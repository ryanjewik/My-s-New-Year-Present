import { S3Client } from "@aws-sdk/client-s3";
import { exportJWK, generateKeyPair, SignJWT } from "../../files/node_modules/jose";
import { InferenceSession } from "onnxruntime-node";
import sharp from "sharp";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { edgesOf, removeSpecks } from "./cutout";

const AUTH = "https://ep-test.neonauth.aws.neon.tech";
const DATA = "https://ep-test.apirest.aws.neon.tech/neondb/rest/v1/media";
const PHOTO = "10000000-0000-0000-0000-000000000001";
const SIDE = 1024;

let handler: typeof import("./index").handler;
let token: string;
let existing: object[];
let visible: boolean;
let score: (x: number, y: number) => number;
let saved: Record<string, unknown> | null;
let photo: Buffer;
let member = true;
const files = new Map<string, { Body: Buffer; ContentType: string }>();

beforeAll(async () => {
  Object.assign(process.env, { NEON_URL: "https://ep-test.aws.neon.tech/neondb", BUCKET: "photos", AWS_REGION: "us-east-1", AWS_ACCESS_KEY_ID: "test", AWS_SECRET_ACCESS_KEY: "test" });
  const { privateKey, publicKey } = await generateKeyPair("EdDSA");
  token = await new SignJWT({}).setProtectedHeader({ alg: "EdDSA", kid: "k" }).setSubject("someone").setIssuer(AUTH).setAudience(AUTH).setIssuedAt().setExpirationTime("10m").sign(privateKey);
  const jwk = { ...(await exportJWK(publicKey)), kid: "k", alg: "EdDSA" };
  photo = await sharp({ create: { width: 200, height: 100, channels: 3, background: "#c22f80" } }).jpeg().toBuffer();

  vi.spyOn(S3Client.prototype, "send").mockImplementation((async ({ input }: { input: { Key: string; Body?: Buffer; ContentType: string } }) => {
    if (input.Body) return void files.set(input.Key, { Body: input.Body, ContentType: input.ContentType });
    return { Body: { transformToByteArray: async () => (input.Key.startsWith("models/") ? Buffer.from("model") : photo) } };
  }) as never);
  vi.spyOn(InferenceSession, "create").mockResolvedValue({
    inputNames: ["in"], outputNames: ["out"],
    run: async () => ({ out: { data: Float32Array.from({ length: SIDE * SIDE }, (_, i) => score(i % SIDE, Math.floor(i / SIDE))) } }),
  } as never);
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.endsWith("jwks.json")) return Response.json({ keys: [jwk] });
    if (url.includes("/profiles?")) return Response.json(member ? [{ id: "someone" }] : []);
    if (!url.startsWith(DATA)) throw new Error(`Unexpected request: ${url}`);
    expect(new Headers(init?.headers).get("authorization")).toBe(`Bearer ${token}`);
    if (init?.method === "POST") return Response.json([(saved = JSON.parse(String(init.body)))]);
    if (url.includes("kind=eq.sticker")) return Response.json(existing);
    return Response.json(visible ? [{ id: PHOTO, kind: "photo", original_filename: "Beach day.JPG", taken_at: "2026-10-17T10:38:40" }] : []);
  });
  ({ handler } = await import("./index"));
});

beforeEach(() => {
  files.clear();
  [existing, visible, saved, member] = [[], true, null, true];
  // Something in the middle, half the photo each way
  score = (x, y) => (x >= 256 && x < 768 && y >= 256 && y < 768 ? 1 : 0);
});

async function post(body: unknown, auth: string | undefined = token) {
  const result = await handler({ headers: auth ? { authorization: `Bearer ${auth}` } : {}, body: JSON.stringify(body), requestContext: { http: { method: "POST" } } } as never);
  return { status: result.statusCode, body: JSON.parse(result.body!) };
}

describe("making a sticker", () => {
  it("cuts out the subject, saves three sizes, then records it", async () => {
    const { status, body } = await post({ mediaId: PHOTO });
    expect(status).toBe(200);
    expect(body.sticker).toMatchObject({ kind: "sticker", source_media_id: PHOTO, original_filename: "Beach day sticker.png", taken_at: "2026-10-17T10:38:40" });
    expect([...files].map(([key, { ContentType }]) => [key, ContentType])).toEqual([
      [`media/${body.sticker.id}/original`, "image/png"], [`media/${body.sticker.id}/display`, "image/webp"], [`media/${body.sticker.id}/thumb`, "image/webp"],
    ]);
    const { data, info } = await sharp(files.get(`media/${body.sticker.id}/original`)!.Body).raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ channels: 4, width: saved!.width, height: saved!.height });
    expect(Math.abs(info.width - 100)).toBeLessThan(4);
    expect(Math.abs(info.height - 50)).toBeLessThan(4);
    expect(data[(25 * info.width + 50) * 4 + 3]).toBe(255);
    expect(data[3]).toBeLessThan(80);
  });

  it("hands back the one that's already there", async () => {
    existing = [{ id: "old" }];
    expect((await post({ mediaId: PHOTO })).body).toEqual({ sticker: { id: "old" } });
    expect(files.size).toBe(0);
  });

  it("takes a photo sent along, without keeping the photo", async () => {
    const { status, body } = await post({ image: photo.toString("base64"), name: "IMG_1.HEIC" });
    expect(status).toBe(200);
    expect(body.sticker).toMatchObject({ kind: "sticker", source_media_id: null, original_filename: "IMG_1 sticker.png" });
    expect([...files.keys()].every((key) => key.startsWith(`media/${body.sticker.id}/`))).toBe(true);
  });

  it("refuses files that aren't photos the app would send", async () => {
    const huge = await sharp({ create: { width: 3000, height: 10, channels: 3, background: "red" } }).jpeg().toBuffer();
    for (const bad of [Buffer.from("<svg/>"), huge, await sharp(photo).png().toBuffer()]) expect((await post({ image: bad.toString("base64") })).status).toBe(400);
    expect(files.size).toBe(0);
  });

  it("says so when nothing stands out, and saves nothing", async () => {
    score = () => 0.1;
    expect((await post({ mediaId: PHOTO })).status).toBe(422);
    expect([files.size, saved]).toEqual([0, null]);
  });
});

it("turns away strangers, odd IDs and photos they can't see", async () => {
  expect((await post({ mediaId: PHOTO }, "")).status).toBe(401);
  expect((await post({ mediaId: PHOTO }, "forged")).status).toBe(401);
  expect((await post({ mediaId: "x&id=neq.0" })).status).toBe(400);
  member = false;
  expect((await post({ image: photo.toString("base64") })).status).toBe(403);
  visible = false;
  expect((await post({ mediaId: PHOTO })).status).toBe(404);
  expect(files.size).toBe(0);
});

it("clears specks but keeps real pieces, and finds the edges of what's left", () => {
  const mask = new Uint8Array(100 * 100);
  const fill = (x0: number, y0: number, size: number) => { for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) mask[y * 100 + x] = 255; };
  fill(20, 20, 30);
  fill(60, 60, 10);
  fill(95, 95, 2);
  removeSpecks(mask, 100);
  expect(mask[96 * 100 + 96]).toBe(0);
  expect(edgesOf(mask, 100)).toEqual({ left: 0.19, top: 0.19, right: 0.71, bottom: 0.71 });
  expect(edgesOf(new Uint8Array(100), 10)).toBeNull();
});
