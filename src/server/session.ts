// Edge-safe session helpers (used by middleware and server code).
import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/lib/entities";

export const SESSION_COOKIE = "tafra_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12h

export type SessionPayload = { uid: number; role: Role; eid: number | null; name: string };

function key() {
  const secret =
    process.env.AUTH_SECRET ??
    (process.env.NODE_ENV === "production" ? "" : "dev-only-secret-change-me-0123456789abcdef");
  if (secret.length < 32) throw new Error("AUTH_SECRET must be set (32+ chars)");
  return new TextEncoder().encode(secret);
}

export async function signSession(p: SessionPayload) {
  return new SignJWT(p)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}
