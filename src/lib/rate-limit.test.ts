import { beforeEach, describe, expect, it, vi } from "vitest";

const redisMock = {
  incr: vi.fn(),
  expire: vi.fn(),
  ttl: vi.fn()
};

vi.mock("@/lib/redis", () => ({
  getRedisConnection: () => redisMock
}));

import { checkRateLimit, clientIdentifier } from "@/lib/rate-limit";

const rule = { key: "public-form", limit: 3, windowSeconds: 600 };

describe("rate limit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sets the expiry only on the first hit of a window", async () => {
    redisMock.incr.mockResolvedValue(1);

    const result = await checkRateLimit(rule, "1.2.3.4");

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(2);
    expect(redisMock.expire).toHaveBeenCalledWith("ratelimit:public-form:1.2.3.4", 600);
  });

  it("allows hits up to the limit without resetting the window", async () => {
    redisMock.incr.mockResolvedValue(3);

    const result = await checkRateLimit(rule, "1.2.3.4");

    expect(result.allowed).toBe(true);
    expect(redisMock.expire).not.toHaveBeenCalled();
  });

  it("blocks past the limit and reports the remaining window", async () => {
    redisMock.incr.mockResolvedValue(4);
    redisMock.ttl.mockResolvedValue(120);

    const result = await checkRateLimit(rule, "1.2.3.4");

    expect(result.allowed).toBe(false);
    expect(result.retryAfterSeconds).toBe(120);
  });

  it("fails open when Redis is unavailable", async () => {
    redisMock.incr.mockRejectedValue(new Error("ECONNREFUSED"));

    // Un Redis caido no puede dejar sin formulario publico a las agencias.
    const result = await checkRateLimit(rule, "1.2.3.4");

    expect(result.allowed).toBe(true);
  });

  it("takes the first address of x-forwarded-for", () => {
    const request = new Request("https://example.com", {
      headers: { "x-forwarded-for": "203.0.113.9, 70.41.3.18" }
    });

    expect(clientIdentifier(request)).toBe("203.0.113.9");
  });

  it("falls back to a constant when no proxy header is present", () => {
    expect(clientIdentifier(new Request("https://example.com"))).toBe("unknown");
  });
});
