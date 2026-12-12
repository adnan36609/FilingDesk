import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

export const SESSION_COOKIE_NAME = "filingdesk_analyst_id";

const DEMO_ANALYST_EMAIL = "demo.analyst@filingdesk.ai";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SessionUser = typeof users.$inferSelect;

export async function getOrCreateDemoUser(): Promise<SessionUser> {
  const existing = await db.query.users.findFirst({
    where: eq(users.email, DEMO_ANALYST_EMAIL),
  });
  if (existing) return existing;

  const [created] = await db
    .insert(users)
    .values({
      email: DEMO_ANALYST_EMAIL,
      name: "Demo Analyst",
      role: "Senior Equity Analyst",
      isDemo: true,
    })
    .returning();

  return created;
}

export async function getSessionUser(
  req?: NextRequest
): Promise<{ user: SessionUser; shouldSetCookie: boolean }> {
  const cookieId = req
    ? req.cookies.get(SESSION_COOKIE_NAME)?.value
    : (await cookies()).get(SESSION_COOKIE_NAME)?.value;

  if (cookieId && UUID_REGEX.test(cookieId)) {
    const existing = await db.query.users.findFirst({
      where: eq(users.id, cookieId),
    });
    if (existing) {
      return { user: existing, shouldSetCookie: false };
    }
  }

  const demoUser = await getOrCreateDemoUser();
  return { user: demoUser, shouldSetCookie: true };
}

export async function switchToAnalystProfile(params: {
  name: string;
  email?: string;
  role?: string;
}): Promise<SessionUser> {
  const cleanName = params.name.trim();
  const cleanEmail = (
    params.email?.trim().toLowerCase() ||
    `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, ".")}.analyst@filingdesk.ai`
  );
  const cleanRole = params.role?.trim() || "Equity Research Analyst";

  const existing = await db.query.users.findFirst({
    where: eq(users.email, cleanEmail),
  });

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        name: cleanName,
        role: cleanRole,
      })
      .where(eq(users.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(users)
    .values({
      email: cleanEmail,
      name: cleanName,
      role: cleanRole,
      isDemo: false,
    })
    .returning();

  return created;
}

export function attachSessionCookie(
  res: NextResponse,
  userId: string
): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}