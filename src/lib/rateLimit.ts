/**
 * Lightweight in-memory sliding-window rate limiter & input sanitizer
 * for Next.js Route Handlers.
 */

const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(params: {
  key: string;
  maxRequests: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitResult {
  const now = params.nowMs ?? Date.now();
  const cutoff = now - params.windowMs;
  const existing = buckets.get(params.key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= params.maxRequests) {
    const oldest = active[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + params.windowMs - now) / 1000)
    );
    buckets.set(params.key, active);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  active.push(now);
  buckets.set(params.key, active);

  // Bound memory strictly across both expired buckets and active burst keys
  if (buckets.size > 1000) {
    for (const [k, timestamps] of buckets.entries()) {
      if (timestamps.every((t) => t <= cutoff)) {
        buckets.delete(k);
      }
    }
    while (buckets.size > 1000) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey === undefined) break;
      buckets.delete(oldestKey);
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, params.maxRequests - active.length),
    retryAfterSeconds: 0,
  };
}

export function resetRateLimitStore(): void {
  buckets.clear();
}

export function getClientIp(req: Request): string {
  const vercelFwd = req.headers.get("x-vercel-forwarded-for");
  if (vercelFwd) {
    const first = vercelFwd.split(",")[0]?.trim();
    if (first) return first;
  }
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) {
    const first = fwd.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

export function stripControlChars(input: string): string {
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

export function isSameOriginRequest(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser clients / Cron / server-side curl
  const host = req.headers.get("host");
  if (!host) return true;
  try {
    const parsed = new URL(origin);
    return parsed.host === host;
  } catch {
    return false;
  }
}
