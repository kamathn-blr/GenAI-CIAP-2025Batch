import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "healthmate_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

type SessionPayload = { exp: number; v: 2; uid: string };

function getSecret() {
  const secret = process.env.HEALTHMATE_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("HEALTHMATE_SESSION_SECRET must be set to a random value of at least 32 characters.");
  }
  return secret;
}

function sign(value: string) {
  return createHmac("sha256", getSecret()).update(value).digest("base64url");
}

/** Create a signed session cookie value for a Supabase Auth user id. */
export function createSessionToken(userId: string) {
  const payload: SessionPayload = {
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    v: 2,
    uid: userId,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

/** Returns the user id inside a valid token, or null. */
export function verifySessionToken(token: string | undefined): string | null {
  if (!token) return null;
  const [encoded, suppliedSignature, extra] = token.split(".");
  if (!encoded || !suppliedSignature || extra) return null;

  try {
    const expected = Buffer.from(sign(encoded));
    const supplied = Buffer.from(suppliedSignature);
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;

    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as SessionPayload;
    const valid =
      payload.v === 2 &&
      typeof payload.uid === "string" &&
      payload.uid.length > 0 &&
      Number.isFinite(payload.exp) &&
      payload.exp > Math.floor(Date.now() / 1000);
    return valid ? payload.uid : null;
  } catch {
    return null;
  }
}

export async function getSessionUserId(): Promise<string | null> {
  try {
    const jar = await cookies();
    return verifySessionToken(jar.get(COOKIE_NAME)?.value);
  } catch {
    return null;
  }
}

export async function hasValidSession() {
  return (await getSessionUserId()) !== null;
}

export const sessionCookie = {
  name: COOKIE_NAME,
  maxAge: SESSION_TTL_SECONDS,
};
