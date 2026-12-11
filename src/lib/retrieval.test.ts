import { beforeEach, describe, expect, it, vi } from "vitest";

const { embedQueryMock, dbExecuteMock } = vi.hoisted(() => ({
    embedQueryMock: vi.fn(),
    dbExecuteMock: vi.fn(),
}));

vi.mock("./gemini", () => ({
    embedQuery: embedQueryMock,
}));

vi.mock("@/db", () => ({
    db: {
        execute: dbExecuteMock,
    },
}));

import { retrieveHybridChunks } from "./retrieval";

describe("retrieveHybridChunks", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        embedQueryMock.mockResolvedValue([0.12, -0.34, 0.56]);
    });

    it("returns ranked citations with prev/next chunk neighbors and trace telemetry", async () => {
        dbExecuteMock
            .mockResolvedValueOnce({
                rows: [
                    {
                        id: "chunk-2",
                        documentId: "11111111-1111-4111-8111-111111111111",
                        ticker: "NVDA",
                        companyName: "NVIDIA CORP",
                        fiscalYear: 2026,
                        filingType: "10-K",
                        itemSection: "ITEM 7. MD&A",
                        chunkIndex: 2,
                        content: "Data Center revenue reached record levels.",
                        vectorRank: 1,
                        ftsRank: 2,
                        rrfScore: 1 / 61 + 1 / 62,
                    },
                ],
            })
            .mockResolvedValueOnce({
                rows: [
                    { chunk_index: 1, content: "Previous chunk context." },
                    { chunk_index: 3, content: "Next chunk context." },
                ],
            });

        const result = await retrieveHybridChunks({
            query: "Data Center revenue growth",
            ticker: "NVDA",
            fiscalYear: 2026,
            topK: 5,
            rrfK: 60,
            mode: "hybrid",
        });

        expect(embedQueryMock).toHaveBeenCalledWith("Data Center revenue growth");
        expect(dbExecuteMock).toHaveBeenCalledTimes(2);
        expect(result.hasEvidence).toBe(true);
        expect(result.trace.filters).toEqual({ ticker: "NVDA", fiscalYear: 2026 });
        expect(result.trace.candidateCount).toBe(1);
        expect(result.trace.insufficientEvidence).toBe(false);
        expect(result.citations).toHaveLength(1);
        expect(result.citations[0]).toMatchObject({
            citationNumber: 1,
            ticker: "NVDA",
            fiscalYear: 2026,
            chunkIndex: 2,
            prevContent: "Previous chunk context.",
            nextContent: "Next chunk context.",
            vectorRank: 1,
            ftsRank: 2,
        });
        expect(result.citations[0].rrfScore).toBeCloseTo(1 / 61 + 1 / 62, 6);
    });

    it("marks hasEvidence false and insufficientEvidence true when no rows match", async () => {
        dbExecuteMock.mockResolvedValueOnce({ rows: [] });

        const result = await retrieveHybridChunks({
            query: "Non-existent filing metric",
            ticker: "ALL",
        });

        expect(result.hasEvidence).toBe(false);
        expect(result.citations).toEqual([]);
        expect(result.trace.candidateCount).toBe(0);
        expect(result.trace.insufficientEvidence).toBe(true);
    });
});