import { describe, expect, it } from "vitest";
import {
    ChatRequestSchema,
    ChatsRequestSchema,
    SessionRequestSchema,
    formatValidationError,
} from "@/lib/validation";

describe("ChatRequestSchema", () => {
    it("accepts a valid query with optional filters", () => {
        const result = ChatRequestSchema.safeParse({
            query: "What drove Apple's revenue growth in FY2025?",
            chatId: "11111111-1111-4111-8111-111111111111",
            ticker: "aapl",
            fiscalYear: 2025,
        });
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.ticker).toBe("AAPL");
            expect(result.data.query).toBe(
                "What drove Apple's revenue growth in FY2025?"
            );
        }
    });

    it("accepts ticker ALL and null fiscal year", () => {
        const result = ChatRequestSchema.safeParse({
            query: "Compare revenue across filings",
            ticker: "ALL",
            fiscalYear: null,
        });
        expect(result.success).toBe(true);
    });

    it.each([
        { query: "" },
        { query: "   " },
        { query: "x".repeat(2001) },
        { ticker: "ab@#" },
        { ticker: "TOOLONG" },
        { fiscalYear: 2024.5 },
        { fiscalYear: 1899 },
        { fiscalYear: 2101 },
        { chatId: "not-a-uuid" },
    ])("rejects invalid input %j", (input) => {
        const result = ChatRequestSchema.safeParse({ query: "hello", ...input });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.error.flatten().fieldErrors).toBeTruthy();
        }
    });

    it("returns 400-shaped error details for invalid bodies", () => {
        const result = ChatRequestSchema.safeParse({});
        expect(result.success).toBe(false);
        if (!result.success) {
            const formatted = formatValidationError(result.error);
            expect(formatted.error).toBe("Invalid request body");
            expect(formatted.details.query).toBeDefined();
        }
    });
});

describe("ChatsRequestSchema", () => {
    it("accepts valid create-chat input", () => {
        const result = ChatsRequestSchema.safeParse({
            title: "Apple FY2025 analysis",
            filterTicker: "AAPL",
            filterFiscalYear: 2025,
        });
        expect(result.success).toBe(true);
    });

    it.each([
        { title: "" },
        { title: "x".repeat(201) },
        { filterTicker: "invalid ticker!" },
        { filterFiscalYear: 99999 },
    ])("rejects invalid input %j", (input) => {
        expect(
            ChatsRequestSchema.safeParse({ ...input }).success
        ).toBe(false);
    });
});

describe("SessionRequestSchema", () => {
    it("accepts demo mode without a name", () => {
        const result = SessionRequestSchema.safeParse({ mode: "demo" });
        expect(result.success).toBe(true);
        if (result.success) expect(result.data.mode).toBe("demo");
    });

    it("requires a name for analyst mode", () => {
        const result = SessionRequestSchema.safeParse({
            mode: "analyst",
            name: "   ",
        });
        expect(result.success).toBe(false);
        if (!result.success) {
            expect(result.error.flatten().fieldErrors.name).toBeDefined();
        }
    });

    it("accepts analyst mode with name and optional email/role", () => {
        const result = SessionRequestSchema.safeParse({
            mode: "analyst",
            name: "Arjun",
            email: "Arjun.Analyst@Example.COM",
            role: "Equity Research Analyst",
        });
        expect(result.success).toBe(true);
        if (result.success) {
            expect(result.data.email).toBe("arjun.analyst@example.com");
        }
    });

    it("rejects an invalid email", () => {
        const result = SessionRequestSchema.safeParse({
            mode: "analyst",
            name: "Arjun",
            email: "not-an-email",
        });
        expect(result.success).toBe(false);
    });
});
