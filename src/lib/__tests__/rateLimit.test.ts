import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  checkRateLimit,
  getClientIp,
  isSameOriginRequest,
  resetRateLimitStore,
  stripControlChars,
} from "../rateLimit.ts";

describe("rateLimit & sanitization", () => {
  it("allows requests within window, blocks overflow, and resets after window", () => {
    resetRateLimitStore();
    const r1 = checkRateLimit({
      key: "ip1",
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 1000,
    });
    const r2 = checkRateLimit({
      key: "ip1",
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 2000,
    });
    const r3 = checkRateLimit({
      key: "ip1",
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 3000,
    });

    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);
    assert.ok(r3.retryAfterSeconds >= 58);

    const r4 = checkRateLimit({
      key: "ip1",
      maxRequests: 2,
      windowMs: 60_000,
      nowMs: 62_000,
    });
    assert.equal(r4.allowed, true);
  });

  it("strips unsafe ASCII control chars while preserving newlines", () => {
    assert.equal(stripControlChars("Hello\x00World\nLine2\x07"), "HelloWorld\nLine2");
  });

  it("extracts client IP and validates same-origin headers", () => {
    const reqSame = new Request("https://app.example/api/test", {
      headers: {
        "x-forwarded-for": "203.0.113.5, 10.0.0.1",
        origin: "https://app.example",
        host: "app.example",
      },
    });
    assert.equal(getClientIp(reqSame), "203.0.113.5");
    assert.equal(isSameOriginRequest(reqSame), true);

    const reqCross = new Request("https://app.example/api/test", {
      headers: {
        origin: "https://evil.example",
        host: "app.example",
      },
    });
    assert.equal(isSameOriginRequest(reqCross), false);

    const reqSecFetchCross = new Request("https://app.example/api/test", {
      headers: {
        "sec-fetch-site": "cross-site",
        host: "app.example",
      },
    });
    assert.equal(isSameOriginRequest(reqSecFetchCross), false);

    const reqVercelIp = new Request("https://app.example/api/test", {
      headers: {
        "x-vercel-forwarded-for": "198.51.100.42",
        "x-forwarded-for": "1.2.3.4",
      },
    });
    assert.equal(getClientIp(reqVercelIp), "198.51.100.42");
  });

  it("evicts oldest rate-limit buckets cleanly under high-cardinality bursts", () => {
    resetRateLimitStore();
    for (let i = 0; i < 1050; i++) {
      const res = checkRateLimit({
        key: `burst-${i}`,
        maxRequests: 5,
        windowMs: 60_000,
        nowMs: 1000 + i,
      });
      assert.equal(res.allowed, true);
    }
    const stillAllowed = checkRateLimit({
      key: "burst-1049",
      maxRequests: 5,
      windowMs: 60_000,
      nowMs: 3000,
    });
    assert.equal(stillAllowed.allowed, true);
    assert.equal(stillAllowed.remaining, 3);
  });
});
