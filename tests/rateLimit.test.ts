import { describe, expect, it } from "vitest";
import { clearFails, recordFail, retryAfter } from "../lib/rateLimit";

describe("login rate limit", () => {
  it("allows 5 failed tries, blocks the 6th for the rest of the 10 minutes, then allows again", () => {
    const k = "test:1.2.3.4", t0 = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect(retryAfter(k, t0 + i)).toBe(0);
      recordFail(k, t0 + i);
    }
    expect(retryAfter(k, t0 + 10)).toBeGreaterThan(590);
    expect(retryAfter(k, t0 + 10 * 60 * 1000 + 5)).toBe(0);
  });
  it("a success clears the count", () => {
    const k = "test:5.6.7.8";
    for (let i = 0; i < 5; i++) recordFail(k, 1000 + i);
    clearFails(k);
    expect(retryAfter(k, 2000)).toBe(0);
  });
});
