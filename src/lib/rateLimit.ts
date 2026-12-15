import { NextRequest, NextResponse } from "next/server";

export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the current window resets (0 when allowed). */
  retryAfterSeconds: number;
  limit: number;
  remaining: number;
}

interface Bucket {
  count: number;
  windowStart: number;
}

/**
 * Fixed-window per-key rate limiter backed by an in-memory map.
 *
 * Intended for write/chat endpoints (POST /api/chat, POST /api/chats,
 * DELETE /api/chats, POST /api/session) to protect Gemini and Neon usage
 * during public testing. Note: in-memory state is per serverless instance,
 * so limits are per-instance, not globally shared across functions.
 */
export class RateLimiter {
  private buckets = new Map<string, Bucket>();

  constructor(
    public readonly maxRequests: number,
    public readonly windowMs: number,
    private readonly now: () => number = Date.now
  ) {}

  check(key: string): RateLimitResult {
    const now = this.now();
    const bucket = this.buckets.get(key);

    if (!bucket || now - bucket.windowStart >= this.windowMs) {
      this.buckets.set(key, { count: 1, windowStart: now });
      return { allowed: true, retryAfterSeconds: 0, limit: this.maxRequests, remaining: Math.max(0, this.maxRequests - 1) };
    }

    if (bucket.count >= this.maxRequests) {
      const retryAfterMs = this.windowMs - (now - bucket.windowStart);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        limit: this.maxRequests,
        remaining: 0,
      };
    }

    bucket.count += 1;
    return {
      allowed: true,
      retryAfterSeconds: 0,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - bucket.count),
    };
  }

  reset(key?: string): void {
    if (key) {
      this.buckets.delete(key);
    } else {
      this.buckets.clear();
    }
  }
}

/** Extracts a client identifier from the request (best-effort, XFF first). */
export function clientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp;
  return "unknown";
}

/**
 * Shared limiter for write/chat endpoints: 20 requests per minute per client
 * IP. Tunable via constructor; kept low enough to protect paid LLM/DB usage
 * during public testing while allowing normal interactive use.
 */
export const writeRateLimiter = new RateLimiter(20, 60 * 1000);

/**
 * Builds a `429 Too Many Requests` response with a `Retry-After` header.
 */
export function rateLimitResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      error: "Too many requests. Please slow down and try again later.",
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSeconds) },
    }
  );
}
