import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    findFirstMock,
    insertReturningMock,
    updateReturningMock,
    valuesMock,
} = vi.hoisted(() => ({
    findFirstMock: vi.fn(),
    insertReturningMock: vi.fn(),
    updateReturningMock: vi.fn(),
    valuesMock: vi.fn(() => ({ returning: insertReturningMock })),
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

import { NextRequest } from "next/server";
import {
    SESSION_COOKIE_NAME,
    signSessionValue,
    verifySessionValue,
    getSessionUser,
    switchToAnalystProfile,
} from "@/lib/session";

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SESSION_SECRET", "test-session-secret-do-not-use-in-production");
    vi.stubEnv("NODE_ENV", "test");
    findFirstMock.mockResolvedValue(undefined);
    insertReturningMock.mockResolvedValue([undefined as never]);
});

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

function makeRequest(cookieValue: string | undefined): NextRequest {
    const headers: HeadersInit = {};
    if (cookieValue !== undefined) {
        headers.cookie = `${SESSION_COOKIE_NAME}=${cookieValue}`;
    }
    return new NextRequest("http://localhost:3000/api/session", { headers });
}

describe("session cookie signing", () => {
    it("signs a value into value.signature form", () => {
        const signed = signSessionValue(EXISTING_USER.id);
        const parts = signed.split(".");
        expect(parts).toHaveLength(2);
        expect(parts[0]).toBe(EXISTING_USER.id);
        expect(parts[1]).toBeTruthy();
    });

    it("verifies a valid signed value and recovers the user id", () => {
        const signed = signSessionValue(EXISTING_USER.id);
        expect(verifySessionValue(signed)).toBe(EXISTING_USER.id);
    });

    it("rejects an unsigned cookie (no separator)", () => {
        expect(verifySessionValue(EXISTING_USER.id)).toBeNull();
    });

    it("rejects a tampered signature", () => {
        const signed = signSessionValue(EXISTING_USER.id);
        const tampered = signed.replace(/.$/, (ch) => (ch === "9" ? "0" : "9"));
        expect(verifySessionValue(tampered)).toBeNull();
    });

    it("rejects malformed cookie values", () => {
        expect(verifySessionValue("")).toBeNull();
        expect(verifySessionValue("value.")).toBeNull();
        expect(verifySessionValue(".")).toBeNull();
        expect(verifySessionValue("no.dot.here.extra")).toBeNull();
    });

    it("rejects a different-length signature without throwing", () => {
        const signed = signSessionValue(EXISTING_USER.id);
        const shortSig = signed.slice(0, signed.lastIndexOf("."));
        const longSig = `${signed}extra`;
        expect(verifySessionValue(shortSig)).toBeNull();
        expect(verifySessionValue(longSig)).toBeNull();
        expect(() => verifySessionValue(shortSig)).not.toThrow();
        expect(() => verifySessionValue(longSig)).not.toThrow();
    });

    it("fails closed in production when SESSION_SECRET is unset", () => {
        vi.stubEnv("SESSION_SECRET", undefined);
        vi.stubEnv("NODE_ENV", "production");
        expect(() => signSessionValue(EXISTING_USER.id)).toThrow(
            /SESSION_SECRET/
        );
    });

    it("falls back to a local dev secret in non-production when unset", () => {
        vi.stubEnv("SESSION_SECRET", undefined);
        vi.stubEnv("NODE_ENV", "development");
        const signed = signSessionValue(EXISTING_USER.id);
        expect(verifySessionValue(signed)).toBe(EXISTING_USER.id);
    });
});

describe("getSessionUser", () => {
    beforeEach(() => {
        findFirstMock.mockResolvedValue(DEMO_USER);
    });

    it("falls back to the demo analyst for an unsigned cookie", async () => {
        const res = await getSessionUser(makeRequest(EXISTING_USER.id));

        expect(res.user.id).toBe(DEMO_USER.id);
        expect(res.shouldSetCookie).toBe(true);
    });

    it("resolves the user behind a valid signed cookie without resetting it", async () => {
        findFirstMock.mockResolvedValueOnce(EXISTING_USER);
        const res = await getSessionUser(
            makeRequest(signSessionValue(EXISTING_USER.id))
        );

        expect(res.user.id).toBe(EXISTING_USER.id);
        expect(res.user.email).toBe("priya.analyst@filingdesk.ai");
        expect(res.shouldSetCookie).toBe(false);
    });

    it("falls back to demo when a signed cookie references an unknown user", async () => {
        findFirstMock.mockResolvedValueOnce(undefined);
        insertReturningMock.mockResolvedValueOnce([DEMO_USER]);
        const res = await getSessionUser(
            makeRequest(signSessionValue("33333333-3333-4333-8333-333333333333"))
        );

        expect(res.user.id).toBe(DEMO_USER.id);
        expect(res.shouldSetCookie).toBe(true);
    });

    it("rejects a tampered cookie and never switches into another account", async () => {
        const signed = signSessionValue(EXISTING_USER.id);
        const tampered = signed.replace(/.$/, (ch) => (ch === "9" ? "0" : "9"));
        const res = await getSessionUser(makeRequest(tampered));

        expect(res.user.id).toBe(DEMO_USER.id);
        expect(res.shouldSetCookie).toBe(true);
    });
});

describe("switchToAnalystProfile", () => {
    beforeEach(() => {
        valuesMock.mockReset();
        insertReturningMock.mockReset();
    });
    it("always creates a fresh profile and never reuses an existing account by email", async () => {
        const createdAnalyst = {
            id: "33333333-3333-4333-8333-333333333333",
            email: "arjun.analyst@filingdesk.ai",
            name: "Arjun",
            role: "Equity Research Analyst",
            isDemo: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        insertReturningMock.mockResolvedValueOnce([createdAnalyst]);

        const user = await switchToAnalystProfile({
            name: "Arjun",
            email: "priya.analyst@filingdesk.ai",
        });

        expect(user.id).toBe(createdAnalyst.id);
        expect(user.email).toBe("arjun.analyst@filingdesk.ai");
        expect(user.isDemo).toBe(false);
        expect(valuesMock).toHaveBeenCalledTimes(1);
        expect(updateReturningMock).not.toHaveBeenCalled();
        const insertValues = (valuesMock.mock.calls[0] as unknown as [Record<string, unknown>] | undefined)?.[0];
        expect(insertValues).toMatchObject({
            name: "Arjun",
            email: "priya.analyst@filingdesk.ai",
            role: "Equity Research Analyst",
            isDemo: false,
        });
    });

    it("derives an email from the name when none is provided", async () => {
        const createdAnalyst = {
            id: "44444444-4444-4444-8444-444444444444",
            email: "sarah.analyst@filingdesk.ai",
            name: "Sarah",
            role: "Equity Research Analyst",
            isDemo: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        insertReturningMock.mockResolvedValueOnce([createdAnalyst]);

        const user = await switchToAnalystProfile({ name: "Sarah" });

        expect(user.email).toBe("sarah.analyst@filingdesk.ai");
    });

    it("retries with a disambiguated email on unique conflict instead of reusing the existing account", async () => {
        const conflictError = new Error(
            'duplicate key value violates unique constraint "users_email_key"'
        );
        const createdAnalyst = {
            id: "55555555-5555-4555-8555-555555555555",
            email: "analyst.1@filingdesk.ai",
            name: "Analyst",
            role: "Equity Research Analyst",
            isDemo: false,
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
        };
        insertReturningMock
            .mockRejectedValueOnce(conflictError)
            .mockResolvedValueOnce([createdAnalyst]);

        const user = await switchToAnalystProfile({
            name: "Analyst",
            email: "analyst@filingdesk.ai",
        });

        expect(user.id).toBe(createdAnalyst.id);
        expect(valuesMock).toHaveBeenCalledTimes(2);
        const secondValues = (valuesMock.mock.calls[1] as unknown as [Record<string, unknown>] | undefined)?.[0];
        expect(secondValues?.email).toBe("analyst.1@filingdesk.ai");
    });
});
