import { describe, expect, it } from "vitest";
import { modelForAttempt, retryable } from "../../lib/ai/retry";

describe("Gemini retry rules", () => {
  it("alternates the main model and the fallback", () => {
    const seq = [0, 1, 2, 3].map((i) => modelForAttempt(i, "lite", "flash", new Set()));
    expect(seq).toEqual(["lite", "flash", "lite", "flash"]);
  });
  it("keeps retrying the main model when there is no fallback", () => {
    expect([0, 1, 2].map((i) => modelForAttempt(i, "lite", null, new Set()))).toEqual(["lite", "lite", "lite"]);
  });
  it("drops a model that answered 404, and stops when none is left", () => {
    expect(modelForAttempt(1, "lite", "flash", new Set(["flash"]))).toBe("lite");
    expect(modelForAttempt(0, "lite", null, new Set(["lite"]))).toBeNull();
  });
  it("retries overload, rate limits, server errors and dropped connections, not bad requests", () => {
    for (const s of [undefined, 429, 500, 503]) expect(retryable(s)).toBe(true);
    for (const s of [400, 403, 404]) expect(retryable(s)).toBe(false);
  });
});
