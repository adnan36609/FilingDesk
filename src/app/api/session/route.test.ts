import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, signSessionValue } from "@/lib/session";

const {
    findFirstMock,
    insertReturningMock,
    updateReturningMock,
    cookieGetMock,
    valuesMock,
} = vi.hoisted(() => ({
    findFirstMock: vi.fn(),
    insertReturningMock: vi.fn(),
    updateReturningMock: vi.fn(),
    cookieGetMock: vi.fn(),
    valuesMock: vi.fn(() => ({ returning: insertReturningMock })),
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
            values: valuesMock,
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

process.env.SESSION_SECRET = "route-test-secret-not-for-production";

import { GET, POST } from "@/app/api/session/route";

const DEMO_USER = {
    id: "11111111-1111-4111-8111-111111111111",
    email: "demo.analyst@filingdesk.ai",
    name: "Demo Analyst",
    role: "Senior Equity Analyst",
    isDemo: true,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

const EXISTING_USER = {
    id: "22222222-2222-4222-8222-222222222222",
    email: "priya.analyst@filingdesk.ai",
    name: "Priya",
    role: "VP Research",
    isDemo: false,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
};

function jsonBody(body: unknown): NextRequest {
    return new NextRequest("http://localhost:3000/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

describe("/api/session route", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        cookieGetMock.mockReturnValue(undefined);
        findFirstMock.mockResolvedValue(DEMO_USER);
    });

    it("GET resolves demo analyst and attaches a signed session cookie when missing", async () => {
        const req = new NextRequest("http://localhost:3000/api/session");
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.email).toBe("demo.analyst@filingdesk.ai");
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(
            signSessionValue(DEMO_USER.id)
        );
    });

    it("GET replaces an unsigned cookie with a signed demo cookie", async () => {
        findFirstMock.mockResolvedValueOnce(DEMO_USER);
        const req = new NextRequest("http://localhost:3000/api/session", {
            headers: { cookie: `${SESSION_COOKIE_NAME}=${EXISTING_USER.id}` },
        });
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.email).toBe("demo.analyst@filingdesk.ai");
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(
            signSessionValue(DEMO_USER.id)
        );
    });

    it("GET rejects a tampered cookie and falls back to demo", async () => {
        const signed = signSessionValue(EXISTING_USER.id);
        const tampered = signed.replace(/.$/, (ch) => (ch === "9" ? "0" : "9"));
        findFirstMock.mockResolvedValueOnce(DEMO_USER);

        const req = new NextRequest("http://localhost:3000/api/session", {
            headers: { cookie: `${SESSION_COOKIE_NAME}=${tampered}` },
        });
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.email).toBe("demo.analyst@filingdesk.ai");
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(
            signSessionValue(DEMO_USER.id)
        );
    });

    it("GET resolves the user behind a valid signed cookie without resetting it", async () => {
        findFirstMock.mockResolvedValueOnce(EXISTING_USER);
        const req = new NextRequest("http://localhost:3000/api/session", {
            headers: { cookie: `${SESSION_COOKIE_NAME}=${signSessionValue(EXISTING_USER.id)}` },
        });
        const res = await GET(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.name).toBe("Priya");
        expect(res.cookies.get(SESSION_COOKIE_NAME)).toBeUndefined();
    });

    it("POST mode=analyst returns 400 when name is blank", async () => {
        const res = await POST(jsonBody({ mode: "analyst", name: "   " }));
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error).toBe("Invalid request body");
        expect(body.details.name).toBeDefined();
    });

    it("POST mode=analyst returns 400 for an invalid email", async () => {
        const res = await POST(
            jsonBody({ mode: "analyst", name: "Arjun", email: "not-an-email" })
        );
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.details.email).toBeDefined();
    });

    it("POST mode=analyst creates a fresh profile instead of hijacking an existing account with the same email", async () => {
        const createdAnalyst = {
            id: "33333333-3333-4333-8333-333333333333",
            email: "priya.analyst@filingdesk.ai",
            name: "Arjun",
            role: "Equity Research Analyst",
            isDemo: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        insertReturningMock.mockResolvedValueOnce([createdAnalyst]);

        const req = jsonBody({
            mode: "analyst",
            name: "Arjun",
            email: "priya.analyst@filingdesk.ai",
        });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.id).toBe(createdAnalyst.id);
        expect(body.user.id).not.toBe(EXISTING_USER.id);
        expect(body.user.name).toBe("Arjun");
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(
            signSessionValue(createdAnalyst.id)
        );
        expect(insertReturningMock).toHaveBeenCalledTimes(1);
        const insertValues = (valuesMock.mock.calls[0] as unknown as [Record<string, unknown>] | undefined)?.[0];
        expect(insertValues).toMatchObject({
            email: "priya.analyst@filingdesk.ai",
            name: "Arjun",
            role: "Equity Research Analyst",
            isDemo: false,
        });
        expect(updateReturningMock).not.toHaveBeenCalled();
    });

    it("POST mode=demo restores demo analyst and sets a signed session cookie", async () => {
        findFirstMock.mockResolvedValueOnce(DEMO_USER);

        const req = jsonBody({ mode: "demo" });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(200);
        expect(body.user.id).toBe(DEMO_USER.id);
        expect(res.cookies.get(SESSION_COOKIE_NAME)?.value).toBe(
            signSessionValue(DEMO_USER.id)
        );
    });
});
