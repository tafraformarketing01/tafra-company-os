import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, schema } from "@/server/db";
import { checkPassword, rateLimit } from "@/server/auth";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/server/session";
import { errorResponse, HttpError } from "@/server/http";
import type { Role } from "@/lib/entities";

const Body = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });
// constant-time-ish dummy hash so unknown emails take the same time as wrong passwords
const DUMMY = "$2b$12$4GVxwEqFqRC8lzUfoR/4o.5KVGM0VnQmPivMg9WfGEhpEIkZELJu6";

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (!rateLimit(`login:${ip}`, 10, 15 * 60_000)) {
      throw new HttpError(429, "rate_limited", "محاولات كثيرة، حاول بعد 15 دقيقة");
    }
    const parsed = Body.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) throw new HttpError(400, "bad_request", "أدخل البريد وكلمة المرور");
    const { email, password } = parsed.data;
    const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
    const ok = await checkPassword(password, u?.passwordHash ?? DUMMY);
    if (!u || !ok || !u.active) throw new HttpError(401, "invalid_credentials", "البريد أو كلمة المرور غير صحيحة");

    const token = await signSession({ uid: u.id, role: u.role as Role, eid: u.employeeId, name: u.name });
    const res = NextResponse.json({ user: { id: u.id, name: u.name, role: u.role } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_TTL_SECONDS,
    });
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
