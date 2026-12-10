import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, schema } from "./db";
import { SESSION_COOKIE, verifySession, type SessionPayload } from "./session";
import type { Role } from "@/lib/entities";

export type CurrentUser = { id: number; name: string; email: string; role: Role; employeeId: number | null };

export const hashPassword = (p: string) => bcrypt.hash(p, 12);
export const checkPassword = (p: string, h: string) => bcrypt.compare(p, h);

/** Verifies the cookie AND re-checks the user in the DB (role changes / deactivation apply immediately). */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const jar = await cookies();
  const s: SessionPayload | null = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const [u] = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      email: schema.users.email,
      role: schema.users.role,
      employeeId: schema.users.employeeId,
      active: schema.users.active,
    })
    .from(schema.users)
    .where(eq(schema.users.id, s.uid))
    .limit(1);
  if (!u || !u.active) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role as Role, employeeId: u.employeeId };
}

/** Simple in-memory rate limiter (per instance). Swap for Redis/Upstash when scaling horizontally. */
const buckets = new Map<string, { n: number; reset: number }>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.reset < now) {
    buckets.set(key, { n: 1, reset: now + windowMs });
    return true;
  }
  b.n += 1;
  return b.n <= limit;
}
