import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const AUTH = "https://ep-test.neonauth.aws.neon.tech";
const DATA = "https://ep-test.apirest.aws.neon.tech/neondb/rest/v1";
const KNOWN = "10000000-0000-0000-0000-000000000001";
const HIDDEN = "10000000-0000-0000-0000-000000000002";

let handler: typeof import("./index").handler;
let sign: (changes?: { issuer?: string; expires?: string }) => Promise<string>;
let forged: string;
let member = true;
const seen: { url: string; auth: string | null }[] = [];

beforeAll(async () => {
  Object.assign(process.env, {
    NEON_URL: "https://ep-test.aws.neon.tech/neondb", BUCKET: "photos", AWS_REGION: "us-east-1",
    AWS_ACCESS_KEY_ID: "test", AWS_SECRET_ACCESS_KEY: "test",
  });
  const real = await generateKeyPair("EdDSA");
  const other = await generateKeyPair("EdDSA");
  const jwk = { ...(await exportJWK(real.publicKey)), kid: "k", alg: "EdDSA" };
  const make = (key: CryptoKey, { issuer = AUTH, expires = "10m" } = {}) =>
    new SignJWT({ role: "authenticated" }).setProtectedHeader({ alg: "EdDSA", kid: "k" })
      .setSubject("someone").setIssuer(issuer).setAudience(AUTH).setIssuedAt().setExpirationTime(expires).sign(key);
  sign = (changes) => make(real.privateKey, changes);
  forged = await make(other.privateKey);

  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === `${AUTH}/neondb/auth/.well-known/jwks.json`) return Response.json({ keys: [jwk] });
    seen.push({ url, auth: new Headers(init?.headers).get("authorization") });
    if (url.startsWith(`${DATA}/profiles`)) return Response.json(member ? [{ id: "someone" }] : []);
    if (url.startsWith(`${DATA}/media`)) return Response.json(member ? [{ id: KNOWN, original_filename: "UT game é.JPG" }] : []);
    throw new Error(`Unexpected request: ${url}`);
  });
  ({ handler } = await import("./index"));
});

beforeEach(() => { member = true; seen.length = 0; });

async function post(path: string, body: unknown, token?: string) {
  const result = await handler({
    rawPath: path, headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body),
    isBase64Encoded: false, requestContext: { http: { method: "POST" } },
  } as never);
  return { status: result.statusCode, body: JSON.parse(result.body!) };
}
const photo = { originalType: "image/jpeg", smallType: "image/jpeg" };

describe("who gets in", () => {
  it.each([
    ["no token", async () => undefined],
    ["a forged token", async () => forged],
    ["an expired token", () => sign({ expires: "-1m" })],
    ["a token from somewhere else", () => sign({ issuer: "https://evil.example" })],
  ])("refuses %s before asking the database", async (_name, token) => {
    expect((await post("/uploads", photo, await token())).status).toBe(401);
    expect(seen).toHaveLength(0);
  });

  it("refuses someone with a login who isn't a member", async () => {
    member = false;
    expect((await post("/uploads", photo, await sign())).status).toBe(403);
    expect((await post("/downloads", { ids: [KNOWN], size: "thumb" }, await sign())).body).toEqual({ urls: {} });
  });
});

it("lets only members onto the live line", async () => {
  const live = await import("./live");
  const ask = async (authorizationToken: string) => (await live.handler({ authorizationToken } as never, {} as never, () => {}) as { isAuthorized: boolean }).isAuthorized;
  expect(await ask(await sign())).toBe(true);
  expect(await ask(forged)).toBe(false);
  expect(await ask(await sign({ expires: "-1m" }))).toBe(false);
  member = false;
  expect(await ask(await sign())).toBe(false);
});

describe("the song", () => {
  it("gives a member one link, to that file only", async () => {
    const { status, body } = await post("/song", {}, await sign());
    expect(status).toBe(200);
    expect(new URL(body.url).pathname).toBe("/music/wrapped.m4a");
    expect(new URL(body.url).searchParams.get("X-Amz-Expires")).toBe("3600");
  });

  it("refuses everyone else", async () => {
    expect((await post("/song", {})).status).toBe(401);
    member = false;
    expect((await post("/song", {}, await sign())).status).toBe(403);
  });
});

describe("uploads", () => {
  it("gives three links under one new ID, tied to the file type", async () => {
    const { status, body } = await post("/uploads", photo, await sign());
    expect(status).toBe(200);
    for (const size of ["original", "display", "thumb"]) {
      const url = new URL(body.urls[size]);
      expect(url.pathname).toBe(`/media/${body.id}/${size}`);
      expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
      expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe("content-type;host");
      expect(url.search).not.toContain("checksum");
    }
  });

  it("refuses files that aren't photos", async () => {
    expect((await post("/uploads", { ...photo, originalType: "text/html" }, await sign())).status).toBe(400);
  });
});

describe("downloads", () => {
  it("asks the database as the signed-in person and leaves out what they can't see", async () => {
    const token = await sign();
    const { body } = await post("/downloads", { ids: [KNOWN, HIDDEN], size: "display" }, token);
    expect(Object.keys(body.urls)).toEqual([KNOWN]);
    expect(new URL(body.urls[KNOWN]).pathname).toBe(`/media/${KNOWN}/display`);
    expect(new URL(body.urls[KNOWN]).searchParams.get("response-cache-control")).toContain("immutable");
    expect(seen[0]!.auth).toBe(`Bearer ${token}`);
  });

  it("saves originals under their own name", async () => {
    const { body } = await post("/downloads", { ids: [KNOWN], size: "original" }, await sign());
    expect(new URL(body.urls[KNOWN]).searchParams.get("response-content-disposition"))
      .toBe("attachment; filename*=UTF-8''UT%20game%20%C3%A9.JPG");
  });

  it.each([[["x),or=(id.gt.0"]], ["nope"], [Array(201).fill(KNOWN)]])("refuses odd IDs", async (ids) => {
    expect((await post("/downloads", { ids, size: "thumb" }, await sign())).status).toBe(400);
    expect(seen).toHaveLength(0);
  });
});
