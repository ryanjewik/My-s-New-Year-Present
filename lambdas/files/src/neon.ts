import { createRemoteJWKSet, jwtVerify } from "jose";

const base = new URL(process.env.NEON_URL!);
const service = (name: string) => `https://${base.host.replace(".", `.${name}.`)}`;

const authOrigin = service("neonauth");
const dataUrl = `${service("apirest")}${base.pathname}/rest/v1`;
const keys = createRemoteJWKSet(new URL(`${authOrigin}${base.pathname}/auth/.well-known/jwks.json`));

/** Returns the login token if Neon really issued it, otherwise null. */
export async function verifiedToken(header: string | undefined): Promise<string | null> {
  const token = header?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) return null;
  try {
    await jwtVerify(token, keys, { algorithms: ["EdDSA"], issuer: authOrigin, audience: authOrigin });
    return token;
  } catch {
    return null;
  }
}

/** Uses the database as the person who sent the token, so its access rules apply. */
export async function query<Row>(token: string, path: string, init: RequestInit = {}): Promise<Row[]> {
  const response = await fetch(`${dataUrl}/${path}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`Neon answered ${response.status}`);
  return (await response.json()) as Row[];
}

/** Only members can see any profiles. */
export async function isMember(token: string): Promise<boolean> {
  return (await query(token, "profiles?select=id&limit=1")).length > 0;
}

export function visibleMedia(token: string, ids: string[]) {
  return query<{ id: string; original_filename: string }>(
    token,
    `media?select=id,original_filename&id=in.(${ids.join(",")})`,
  );
}
