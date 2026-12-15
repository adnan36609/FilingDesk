import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { chats, messages } from "@/db/schema";
import { attachSessionCookie, getSessionUser } from "@/lib/session";
import { clientIp, rateLimitResponse, writeRateLimiter } from "@/lib/rateLimit";
import {
  ChatTitleUpdateSchema,
  ChatsRequestSchema,
  formatValidationError,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const chatId = req.nextUrl.searchParams.get("chatId");
    const { user, shouldSetCookie } = await getSessionUser(req);

    const userChats = await db
      .select()
      .from(chats)
      .where(eq(chats.userId, user.id))
      .orderBy(desc(chats.updatedAt));

    let activeMessages: (typeof messages.$inferSelect)[] = [];
    if (chatId) {
      const ownedChat = await db.query.chats.findFirst({
        where: and(eq(chats.id, chatId), eq(chats.userId, user.id)),
      });
      if (ownedChat) {
        activeMessages = await db
          .select()
          .from(messages)
          .where(eq(messages.chatId, ownedChat.id))
          .orderBy(asc(messages.createdAt));
      }
    }

    const res = NextResponse.json({
      user,
      chats: userChats,
      messages: activeMessages,
    });
    return shouldSetCookie ? attachSessionCookie(res, user.id) : res;
  } catch (err) {
    console.error("GET /api/chats error:", err);
    return NextResponse.json(
      { error: "Failed to load chats" },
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

    const result = ChatsRequestSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        formatValidationError(result.error),
        { status: 400 }
      );
    }

    const { user, shouldSetCookie } = await getSessionUser(req);
    const { title, filterTicker, filterFiscalYear } = result.data;
    const [created] = await db
      .insert(chats)
      .values({
        userId: user.id,
        title: title?.trim() || "New Filing Analysis",
        filterTicker: filterTicker ?? null,
        filterFiscalYear: filterFiscalYear ?? null,
      })
      .returning();

    const res = NextResponse.json({ chat: created, user }, { status: 201 });
    return shouldSetCookie ? attachSessionCookie(res, user.id) : res;
  } catch (err) {
    console.error("POST /api/chats error:", err);
    return NextResponse.json(
      { error: "Failed to create chat thread" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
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

    const result = ChatTitleUpdateSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(formatValidationError(result.error), {
        status: 400,
      });
    }

    const { user, shouldSetCookie } = await getSessionUser(req);
    const { chatId, title } = result.data;
    const [updated] = await db
      .update(chats)
      .set({ title, updatedAt: new Date() })
      .where(and(eq(chats.id, chatId), eq(chats.userId, user.id)))
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Chat not found" }, { status: 404 });
    }

    const res = NextResponse.json({ chat: updated });
    return shouldSetCookie ? attachSessionCookie(res, user.id) : res;
  } catch (err) {
    console.error("PATCH /api/chats error:", err);
    return NextResponse.json(
      { error: "Failed to update chat title" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ip = clientIp(req);
    const limit = writeRateLimiter.check(ip);
    if (!limit.allowed) {
      return rateLimitResponse(limit);
    }

    const chatId = req.nextUrl.searchParams.get("chatId");
    if (!chatId) {
      return NextResponse.json({ error: "chatId is required" }, { status: 400 });
    }

    const { user, shouldSetCookie } = await getSessionUser(req);
    await db
      .delete(chats)
      .where(and(eq(chats.id, chatId), eq(chats.userId, user.id)));

    const res = NextResponse.json({ deleted: true, chatId });
    return shouldSetCookie ? attachSessionCookie(res, user.id) : res;
  } catch (err) {
    console.error("DELETE /api/chats error:", err);
    return NextResponse.json(
      { error: "Failed to delete chat thread" },
      { status: 500 }
    );
  }
}
