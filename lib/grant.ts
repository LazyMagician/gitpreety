import { createHmac, timingSafeEqual } from "node:crypto";

// A grant is permission to render one theme for one GitHub user, sealed with LINK_SECRET so a
// link can't be edited to another user or theme. Preview grants carry an expiry (`x`, Unix
// seconds); grants issued with the access key have none.
export type Grant = { t: string; u: string; x?: number };

const secret = () => process.env.LINK_SECRET ?? "";
const seal = (body: string) => createHmac("sha256", secret()).update(body).digest().subarray(0, 16).toString("base64url");

export const canSign = () => secret().length >= 16;

export function signGrant(g: Grant): string {
  if (!canSign()) throw new Error("LINK_SECRET is not set");
  const body = Buffer.from(JSON.stringify(g)).toString("base64url");
  return `${body}.${seal(body)}`;
}

export function readGrant(token: string): Grant | undefined {
  if (!canSign()) return undefined;
  const [body, mac, extra] = token.split(".");
  if (!body || !mac || extra !== undefined) return undefined;
  const want = Buffer.from(seal(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return undefined;
  try {
    const g = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (typeof g?.t !== "string" || typeof g?.u !== "string") return undefined;
    if (g.x !== undefined && (typeof g.x !== "number" || g.x < Date.now() / 1000)) return undefined;
    return { t: g.t, u: g.u, x: g.x };
  } catch {
    return undefined;
  }
}

// Compares the access key without leaking how much of it matched.
export function isAccessKey(key: unknown): boolean {
  const want = process.env.ACCESS_KEY ?? "";
  if (typeof key !== "string" || want.length < 8) return false;
  const a = createHmac("sha256", "k").update(key).digest();
  const b = createHmac("sha256", "k").update(want).digest();
  return timingSafeEqual(a, b);
}
