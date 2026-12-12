import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  getOrCreateDemoUser,
  getSessionUser,
  switchToAnalystProfile,
} from "@/lib/session";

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
    const body = (await req.json().catch(() => ({}))) as {
      mode?: "demo" | "analyst";
      name?: string;
      email?: string;
      role?: string;
    };

    let user;
    if (body.mode === "analyst") {
      if (!body.name?.trim()) {
        return NextResponse.json(
          { error: "Analyst name is required" },
          { status: 400 }
        );
      }
      user = await switchToAnalystProfile({
        name: body.name,
        email: body.email,
        role: body.role,
      });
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