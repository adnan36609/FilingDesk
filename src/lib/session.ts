import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";

export const SESSION_COOKIE_NAME = "filingdesk_analyst_id";

const DEMO_ANALYST_EMAIL = "demo.analyst@filingdesk.ai";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_VALUE_SEPARATOR = ".";

/**
 * Resolves the HMAC secret used to sign session cookies.
 *
 * - `SESSION_SECRET` takes precedence in every environment.
 * - In production, a missing `SESSION_SECRET` is a hard failure (fail-closed:
 *   no silently guessable dev cookies in production).
 * - In non-production, a stable local dev secret is used only when
 *   `SESSION_SECRET` is unset, so local development works without setup.
 */
function resolveSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "SESSION_SECRET is required in production; set it before deploying"
    );
  }
  return "filingdesk-dev-session-secret-do-not-use-in-production";
}

/**
 * Signs a plain session value (the user id) with HMAC-SHA256.
 * Returns `value.signature` so callers can store it as a cookie value.
 */
export function signSessionValue(value: string): string {
  const signature = createHmac("sha256", resolveSessionSecret())
    .update(value)
    .digest("base64url");
  return `${value}${SESSION_VALUE_SEPARATOR}${signature}`;
}

/**
 * Verifies and extracts the signed session value. Returns `null` for unsigned,
 * malformed, or tampered cookies so callers fail closed to the demo session.
 */
export function verifySessionValue(signed: string): string | null {
  const separatorIndex = signed.lastIndexOf(SESSION_VALUE_SEPARATOR);
  if (separatorIndex <= 0 || separatorIndex === signed.length - 1) {
    return null;
  }

  const value = signed.slice(0, separatorIndex);
  const signature = signed.slice(separatorIndex + 1);
  const expected = createHmac("sha256", resolveSessionSecret())
    .update(value)
    .digest("base64url");

  if (signature.length !== expected.length) return null;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ? value
    : null;
}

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

  let userId: string | null = null;
  if (cookieId) {
    // Verify the HMAC signature first: unsigned or tampered cookie values
    // are rejected cleanly and never hit the database by email lookup.
    const signed = verifySessionValue(cookieId);
    if (signed && UUID_REGEX.test(signed)) {
      userId = signed;
    }
  }

  if (userId) {
    const existing = await db.query.users.findFirst({
      where: eq(users.id, userId),
    });
    if (existing) {
      return { user: existing, shouldSetCookie: false };
    }
  }

  const demoUser = await getOrCreateDemoUser();
  return { user: demoUser, shouldSetCookie: true };
}

function isUniqueViolation(err: unknown): boolean {
  return (
    err instanceof Error &&
    /duplicate key|unique constraint/i.test(err.message)
  );
}

export async function switchToAnalystProfile(params: {
  name: string;
  email?: string;
  role?: string;
}): Promise<SessionUser> {
  const cleanName = params.name.trim();
  if (!cleanName) {
    throw new Error("Analyst name is required");
  }

  const providedEmail = params.email?.trim().toLowerCase();
  const defaultEmail = `${cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")}.analyst@filingdesk.ai`;
  const cleanEmail = providedEmail || defaultEmail;
  const cleanRole = params.role?.trim() || "Equity Research Analyst";

  // Analyst mode always provisions a fresh profile row. An existing account
  // is never reused or switched into solely because an email matches — that
  // would allow profile/session takeover via email lookup.
  let email = cleanEmail;
  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const [created] = await db
        .insert(users)
        .values({
          email,
          name: cleanName,
          role: cleanRole,
          isDemo: false,
        })
        .returning();
      return created;
    } catch (err) {
      lastErr = err;
      if (!isUniqueViolation(err)) throw err;
      // Disambiguate the local part and retry so the same display email can
      // provision many independent analyst profiles without colliding.
      const atIndex = email.indexOf("@");
      const local = atIndex === -1 ? email : email.slice(0, atIndex);
      const domain = atIndex === -1 ? "" : email.slice(atIndex);
      email = `${local}.${attempt + 1}${domain}`;
    }
  }

  throw lastErr;
}

export function attachSessionCookie(
  res: NextResponse,
  userId: string
): NextResponse {
  res.cookies.set(SESSION_COOKIE_NAME, signSessionValue(userId), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
