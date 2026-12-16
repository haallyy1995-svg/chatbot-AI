interface RateLimitEntry {
  timestamps: number[];
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const buckets = new Map<string, RateLimitEntry>();
const WINDOW_MS = 60_000;

/**
 * Sliding-window rate limiter di memori server.
 * Catatan Vercel: pada arsitektur serverless tanpa Redis eksternal,
 * state bersifat per-instance function.
 */
export function checkRateLimit(
  key: string,
  limitPerMinute: number,
  nowMs: number = Date.now()
): RateLimitResult {
  const cutoff = nowMs - WINDOW_MS;
  const existing = buckets.get(key);
  const recent = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (recent.length >= limitPerMinute) {
    const oldest = recent[0] ?? nowMs;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + WINDOW_MS - nowMs) / 1000)
    );
    buckets.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  recent.push(nowMs);
  buckets.set(key, { timestamps: recent });

  // Pembersihan ringan agar map tidak tumbuh tanpa batas
  if (buckets.size > 2000) {
    for (const [entryKey, entry] of buckets.entries()) {
      if (entry.timestamps.every((ts) => ts <= cutoff)) {
        buckets.delete(entryKey);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, limitPerMinute - recent.length),
    retryAfterSeconds: 0,
  };
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  return realIp || "unknown-client";
}
