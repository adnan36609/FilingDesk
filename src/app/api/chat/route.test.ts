import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { writeRateLimiter } from "@/lib/rateLimit";

const {
    insertReturningMock,
    findFirstMock,
    genMock,
    retrieveMock,
} = vi.hoisted(() => ({
    insertReturningMock: vi.fn(),
    findFirstMock: vi.fn(),
    genMock: vi.fn(),
    retrieveMock: vi.fn(),
}));

vi.mock("@/lib/gemini", () => ({
    ai: {
        models: {
            generateContentStream: genMock,
        },
    },
    GENERATION_MODEL: "gemini-test-model",
    EMBEDDING_MODEL: "gemini-embedding-001",
    EMBEDDING_DIMS: 768,
    embedQuery: vi.fn(),
    embedDocumentBatch: vi.fn(),
}));

vi.mock("@/lib/retrieval", () => ({
    retrieveHybridChunks: retrieveMock,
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
        insert: vi.fn(() => ({
            values: vi.fn(() => ({
                returning: insertReturningMock,
            })),
        })),
        update: vi.fn(() => ({
            set: vi.fn(() => ({
                where: vi.fn(() => ({})),
            })),
        })),
        query: {
            chats: {
                findFirst: findFirstMock,
            },
        },
    },
}));

import { getSessionUser } from "@/lib/session";
import { retrieveHybridChunks } from "@/lib/retrieval";
import { POST } from "@/app/api/chat/route";

const getSessionUserMock = vi.mocked(getSessionUser);
const retrieveHybridChunksMock = vi.mocked(retrieveHybridChunks);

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
    title: "Apple revenue drivers",
    filterTicker: "AAPL",
    filterFiscalYear: 2025,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
};

const CITATION = {
    citationNumber: 1,
    chunkId: "chunk-1",
    documentId: "doc-1",
    ticker: "AAPL",
    companyName: "Apple Inc.",
    fiscalYear: 2025,
    filingType: "10-K",
    itemSection: "ITEM 7. MD&A",
    chunkIndex: 0,
    content: "Total net sales grew to 391,035 million.",
    prevContent: null,
    nextContent: null,
    vectorRank: 1,
    ftsRank: null,
    rrfScore: 0.5,
};

const chatUrl = "http://localhost:3000/api/chat";

async function collectJsonLines(res: Response): Promise<unknown[]> {
    const text = await res.text();
    return text
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line));
}

describe("/api/chat route", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        writeRateLimiter.reset();
        getSessionUserMock.mockResolvedValue({
            user: DEMO_USER,
            shouldSetCookie: false,
        });
        insertReturningMock.mockResolvedValue([CREATED_CHAT]);
        findFirstMock.mockResolvedValue(undefined);
        retrieveHybridChunksMock.mockResolvedValue({
            citations: [CITATION],
            trace: {
                query: "Apple revenue drivers",
                filters: { ticker: "AAPL", fiscalYear: 2025 },
                latencyMs: { embedding: 10, hybridSearch: 20, totalRetrieval: 30 },
                candidateCount: 1,
                insufficientEvidence: false,
            },
            hasEvidence: true,
        });
        genMock.mockResolvedValue(
            (async function* () {
                yield { text: "Apple revenue grew [1]." };
                yield { text: "" };
            })()
        );
    });

    it("POST returns 400 for a missing query", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({}),
        });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.error).toBe("Invalid request body");
        expect(body.details.query).toBeDefined();
    });

    it("POST returns 400 for an invalid ticker filter", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: "Apple revenue?", ticker: "bad!!" }),
        });
        const res = await POST(req);
        const body = await res.json();

        expect(res.status).toBe(400);
        expect(body.details.ticker).toBeDefined();
    });

    it("POST returns 400 for invalid JSON", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: "not json",
        });
        const res = await POST(req);

        expect(res.status).toBe(400);
    });

    it("POST streams a grounded answer and persists the assistant message", async () => {
        const req = new NextRequest(chatUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                query: "What were Apple's revenue drivers in FY2025?",
                ticker: "AAPL",
                fiscalYear: 2025,
            }),
        });
        const res = await POST(req);

        expect(res.status).toBe(200);
        expect(res.headers.get("Content-Type")).toContain(
            "application/x-ndjson"
        );

        const events = await collectJsonLines(res);
        const doneEvent = events.find((e) => (e as { type: string }).type === "done");

        expect(doneEvent).toBeDefined();
        expect((doneEvent as { chatId: string }).chatId).toBe(CREATED_CHAT.id);
        expect((doneEvent as { finalText: string }).finalText).toBe(
            "Apple revenue grew [1]."
        );
        expect((doneEvent as { citations: unknown[] }).citations).toHaveLength(1);
        expect(retrieveHybridChunksMock).toHaveBeenCalledWith({
            query: "What were Apple's revenue drivers in FY2025?",
            ticker: "AAPL",
            fiscalYear: 2025,
            topK: 5,
            mode: "hybrid",
        });
        expect(insertReturningMock).toHaveBeenCalledTimes(2);
    });

    it("enforces 429 rate limiting on repeated POST requests with Retry-After", async () => {
        const ip = "chat-rate-limit-test";
        const headers = { "x-forwarded-for": ip };
        const statuses: number[] = [];

        for (let i = 0; i < writeRateLimiter.maxRequests; i++) {
            const res = await POST(
                new NextRequest(chatUrl, {
                    method: "POST",
                    headers: { ...headers, "Content-Type": "application/json" },
                    body: JSON.stringify({
                        query: "Apple revenue?",
                        ticker: "AAPL",
                    }),
                })
            );
            statuses.push(res.status);
        }
        const rejected = await POST(
            new NextRequest(chatUrl, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({ query: "Apple revenue?", ticker: "AAPL" }),
            })
        );
        statuses.push(rejected.status);

        expect(statuses.filter((s) => s === 200)).toHaveLength(
            writeRateLimiter.maxRequests
        );
        expect(rejected.status).toBe(429);
        expect(rejected.headers.get("Retry-After")).toBeTruthy();
    });
});
