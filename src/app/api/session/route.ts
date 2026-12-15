import { NextRequest, NextResponse } from "next/server";
import { clientIp, rateLimitResponse, writeRateLimiter } from "@/lib/rateLimit";
import {
  attachSessionCookie,
  getOrCreateDemoUser,
  getSessionUser,
  switchToAnalystProfile,
} from "@/lib/session";
import { SessionRequestSchema, formatValidationError } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { user, shouldSetCookie } = await getSessionUser(req);
    const res = NextResponse.json({ user });
    return shouldSetCookie ? attachSessionCookie(res, user.id) : res;
  } catch (err) {
    console.error("GET /api/session error:", err);
    return NextResponse.json(
      { error: "Failed to resolve session" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const ip = clientIp(req);
    const limit = writeRateLimiter.check(ip);
    if (!limit.allowed) {
      return rateLimitResponse(limit);
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const result = SessionRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        formatValidationError(result.error),
        { status: 400 }
      );
    }

    const { mode, name, email, role } = result.data;

    let user;
    if (mode === "analyst") {
      if (!name) {
        return NextResponse.json(
          { error: "Analyst name is required" },
          { status: 400 }
        );
      }
      user = await switchToAnalystProfile({ name, email: email ?? undefined, role });
    } else {
      user = await getOrCreateDemoUser();
    }

    const res = NextResponse.json({ user });
    return attachSessionCookie(res, user.id);
  } catch (err) {
    console.error("POST /api/session error:", err);
    return NextResponse.json(
      { error: "Failed to switch analyst session" },
      { status: 500 }
    );
  }
}
