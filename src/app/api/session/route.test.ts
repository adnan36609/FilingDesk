import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/session";

const {
    findFirstMock,
    insertReturningMock,
    updateReturningMock,
    cookieGetMock,
} = vi.hoisted(() => ({
    findFirstMock: vi.fn(),
    insertReturningMock: vi.fn(),
    updateReturningMock: vi.fn(),
    cookieGetMock: vi.fn(),
}));

vi.mock("next/headers", () => ({
    cookies: vi.fn(async () => ({
        get: cookieGetMock,
    })),
}));

vi.mock("@/db", () => ({
    db: {
        query: {
            users: {
                findFirst: findFirstMock,
            },
        },
        insert: vi.fn(() => ({
            values: vi.fn(() => ({
                returning: insertReturningMock,
            })),
        })),
        update: vi.fn(() => ({
            set: vi.fn(() => ({
                where: vi.fn(() => ({
                    returning: updateReturningMock,
                })),
            })),
        })),
    },
}));

import { GET, POST } from "@/app/api/session/route";

const DEMO_USER = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "demo.analyst@filingdesk.ai",
    name: "Demo Analyst",
    role: "Senior Equity Analyst",
    isDemo: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

describe("/api/session route", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cookieGetMock.mockReturnValue(undefined);
    });

    it("GET resolves demo analyst and attaches session cookie when missing", async () => {
        findFirstMock.mockResolvedValueOnce(DEMO_USER);

        const req = new NextRequest("http://localhost:3000/api/session");
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.email).toBe("demo.analyst@filingdesk.ai");
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(DEMO_USER.id);
    });

    it("GET reuses existing valid UUID cookie without resetting cookie", async () => {
        const customAnalyst = {
            id: "22222222-2222-4222-8222-222222222222",
            email: "priya.analyst@filingdesk.ai",
            name: "Priya",
            role: "VP Research",
            isDemo: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        findFirstMock.mockResolvedValueOnce(customAnalyst);

        const req = new NextRequest("http://localhost:3000/api/session", {
            headers: {
                cookie: `${SESSION_COOKIE_NAME}=${customAnalyst.id}`,
            },
        });
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.name).toBe("Priya");
        expect(res.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    });

    it("POST mode=analyst returns 400 when name is blank", async () => {
        const req = new NextRequest("http://localhost:3000/api/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "analyst", name: "   " }),
        });

        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error).toBe("Analyst name is required");
    });

    it("POST mode=analyst creates a new profile and sets session cookie", async () => {
        const createdAnalyst = {
            id: "33333333-3333-4333-8333-333333333333",
            email: "arjun.analyst@filingdesk.ai",
            name: "Arjun",
            role: "Equity Research Analyst",
            isDemo: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        findFirstMock.mockResolvedValueOnce(undefined);
        insertReturningMock.mockResolvedValueOnce([createdAnalyst]);

        const req = new NextRequest("http://localhost:3000/api/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "analyst", name: "Arjun" }),
        });

        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.id).toBe(createdAnalyst.id);
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(createdAnalyst.id);
    });

    it("POST mode=demo restores demo analyst and sets session cookie", async () => {
        findFirstMock.mockResolvedValueOnce(DEMO_USER);

        const req = new NextRequest("http://localhost:3000/api/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode: "demo" }),
        });

        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.id).toBe(DEMO_USER.id);
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(DEMO_USER.id);
    });
});