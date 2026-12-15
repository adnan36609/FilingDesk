import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { RateLimiter, clientIp, writeRateLimiter } from "@/lib/rateLimit";

describe("RateLimiter", () => {
    it("allows requests up to the limit within a window", () => {
        const now = 0;
        const limiter = new RateLimiter(3, 60_000, () => now);

        for (let i = 1; i <= 3; i++) {
            const result = limiter.check("user-a");
            expect(result.allowed).toBe(true);
            expect(result.retryAfterSeconds).toBe(0);
            expect(result.remaining).toBe(3 - i);
        }
    });

    it("rejects requests over the limit with a Retry-After value", () => {
        const now = 0;
        const limiter = new RateLimiter(2, 60_000, () => now);

        expect(limiter.check("user-a").allowed).toBe(true);
        expect(limiter.check("user-a").allowed).toBe(true);

        const rejected = limiter.check("user-a");
        expect(rejected.allowed).toBe(false);
        expect(rejected.retryAfterSeconds).toBe(60);
        expect(rejected.remaining).toBe(0);
        expect(rejected.limit).toBe(2);
    });

    it("keys limits separately per client", () => {
        const now = 0;
        const limiter = new RateLimiter(1, 60_000, () => now);

        expect(limiter.check("user-a").allowed).toBe(true);
        expect(limiter.check("user-b").allowed).toBe(true);
        expect(limiter.check("user-a").allowed).toBe(false);
    });

    it("opens the window again after it expires", () => {
        let now = 0;
        const limiter = new RateLimiter(1, 60_000, () => now);

        expect(limiter.check("user-a").allowed).toBe(true);
        expect(limiter.check("user-a").allowed).toBe(false);

        now += 60_000;
        expect(limiter.check("user-a").allowed).toBe(true);
    });

    it("resets a single key or all keys", () => {
        const now = 0;
        const limiter = new RateLimiter(1, 60_000, () => now);

        limiter.check("user-a");
        limiter.check("user-b");
        limiter.reset("user-a");
        expect(limiter.check("user-a").allowed).toBe(true);
        expect(limiter.check("user-b").allowed).toBe(false);

        limiter.reset();
        expect(limiter.check("user-b").allowed).toBe(true);
    });
});

describe("writeRateLimiter", () => {
    beforeEach(() => {
        writeRateLimiter.reset();
    });

    it("enforces 429 on repeated requests from the same IP", () => {
        const ip = "rate-limit-test-ip";
        for (let i = 0; i < writeRateLimiter.maxRequests; i++) {
            expect(writeRateLimiter.check(ip).allowed).toBe(true);
        }
        const rejected = writeRateLimiter.check(ip);
        expect(rejected.allowed).toBe(false);
        expect(rejected.retryAfterSeconds).toBeGreaterThan(0);
    });
});

describe("clientIp", () => {
    it("prefers the first x-forwarded-for entry", () => {
        const req = new NextRequest("http://localhost/api/chat", {
            headers: { "x-forwarded-for": "203.0.113.5, 10.0.0.1" },
        });
        expect(clientIp(req)).toBe("203.0.113.5");
    });

    it("falls back to x-real-ip", () => {
        const req = new NextRequest("http://localhost/api/chat", {
            headers: { "x-real-ip": "198.51.100.7" },
        });
        expect(clientIp(req)).toBe("198.51.100.7");
    });

    it("defaults to unknown", () => {
        const req = new NextRequest("http://localhost/api/chat");
        expect(clientIp(req)).toBe("unknown");
    });
});
