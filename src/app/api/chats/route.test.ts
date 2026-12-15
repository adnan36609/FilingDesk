import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { writeRateLimiter } from "@/lib/rateLimit";

const {
    findFirstMock,
    insertReturningMock,
    selectMock,
    insertMock,
    valuesMock,
    updateMock,
    deleteMock,
} = vi.hoisted(() => ({
    findFirstMock: vi.fn(),
    insertReturningMock: vi.fn(),
    selectMock: vi.fn(),
    insertMock: vi.fn(),
    valuesMock: vi.fn(() => ({ returning: insertReturningMock })),
    updateMock: vi.fn(),
    deleteMock: vi.fn(),
}));

vi.mock("@/lib/session", async (importActual) => {
    const actual = await importActual<typeof import("@/lib/session")>();
    return {
        ...actual,
        getSessionUser: vi.fn(),
    };
});

vi.mock("@/db", () => ({
    db: {
        select: selectMock,
        insert: insertMock,
        update: updateMock,
        delete: deleteMock,
        query: {
            chats: {
                findFirst: findFirstMock,
            },
        },
    },
}));

import { getSessionUser } from "@/lib/session";
import { GET, POST, DELETE } from "@/app/api/chats/route";

const getSessionUserMock = vi.mocked(getSessionUser);

const DEMO_USER = {
    id: "11111111-1111-4111-4111-111111111111",
    email: "demo.analyst@filingdesk.ai",
    name: "Demo Analyst",
    role: "Senior Equity Analyst",
    isDemo: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

const CREATED_CHAT = {
    id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    userId: DEMO_USER.id,
    title: "Apple FY2025 analysis",
    filterTicker: "AAPL",
    filterFiscalYear: 2025,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const chatUrl = "http://localhost:3000/api/chats";

describe("/api/chats route", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        writeRateLimiter.reset();
        getSessionUserMock.mockResolvedValue({
            user: DEMO_USER,
            shouldSetCookie: true,
        });
        selectMock.mockReturnValue({
            from: vi.fn(() => ({
                where: vi.fn(() => ({
                    orderBy: vi.fn(() => []),
                })),
            })),
        });
        insertMock.mockReturnValue({
            values: valuesMock,
        });
        valuesMock.mockReturnValue({
            returning: insertReturningMock,
        });
        updateMock.mockReturnValue({
            set: vi.fn(() => ({
                where: vi.fn(() => ({})),
            })),
        });
        deleteMock.mockReturnValue({
            where: vi.fn(() => ({})),
        });
        findFirstMock.mockResolvedValue(undefined);
        insertReturningMock.mockResolvedValue([CREATED_CHAT]);
    });

    it("GET lists the demo user's chats with no messages", async () => {
        const req = new NextRequest(chatUrl);
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.id).toBe(DEMO_USER.id);
        expect(body.chats).toEqual([]);
        expect(body.messages).toEqual([]);
        expect(res.cookies.get("filingdesk_analyst_id")).toBeDefined();
    });

    it("GET loads messages for an owned chat", async () => {
        findFirstMock.mockResolvedValueOnce(CREATED_CHAT);
        const req = new NextRequest(`${chatUrl}?chatId=${CREATED_CHAT.id}`);
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.messages).toEqual([]);
    });

    it("POST creates a chat thread for the session user", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title: "Apple FY2025 analysis",
                filterTicker: "aapl",
                filterFiscalYear: 2025,
            }),
        });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(201);
        expect(body.chat.id).toBe(CREATED_CHAT.id);
        const values = (valuesMock.mock.calls[0] as unknown as [Record<string, unknown>] | undefined)?.[0];
        expect(values).toMatchObject({
            userId: DEMO_USER.id,
            title: "Apple FY2025 analysis",
            filterTicker: "AAPL",
            filterFiscalYear: 2025,
        });
    });

    it("POST returns 400 for an invalid body", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: "x".repeat(300) }),
        });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error).toBe("Invalid request body");
        expect(body.details.title).toBeDefined();
    });

    it("POST returns 400 for invalid JSON", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "not json",
        });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error).toBe("Invalid request body");
    });

    it("DELETE returns 400 without chatId", async () => {
        const req = new NextRequest(`${chatUrl}?chatId=`);
        const res = await DELETE(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error).toBe("chatId is required");
    });

    it("DELETE removes an owned chat", async () => {
        const req = new NextRequest(`${chatUrl}?chatId=${CREATED_CHAT.id}`, {
            method: "DELETE",
        });
        const res = await DELETE(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.deleted).toBe(true);
    });

    it("enforces 429 rate limiting on POST with Retry-After", async () => {
        const ip = "chats-rate-limit-test";
        const headers = { "x-forwarded-for": ip };
        const statuses: number[] = [];

        for (let i = 0; i < writeRateLimiter.maxRequests; i++) {
            const res = await POST(
                new NextRequest(chatUrl, {
                    method: "POST",
                    headers: { ...headers, "Content-Type": "application/json" },
                    body: JSON.stringify({ title: "Thread" }),
                })
            );
            statuses.push(res.status);
        }
        const rejected = await POST(
            new NextRequest(chatUrl, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ title: "Thread" }),
            })
        );
        statuses.push(rejected.status);

        expect(statuses.filter((s) => s === 201)).toHaveLength(
            writeRateLimiter.maxRequests
        );
        expect(rejected.status).toBe(429);
        expect(rejected.headers.get("Retry-After")).toBeTruthy();
        expect(insertReturningMock).toHaveBeenCalledTimes(
            writeRateLimiter.maxRequests
        );
    });
});
