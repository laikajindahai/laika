// Retry rules for the Gemini call, kept apart from gemini.ts (server-only) so they can be unit-tested.

// Which model each attempt uses: the main model, then the fallback, alternating. A model that answered
// 404 (retired or unknown) is dropped from the rotation.
export function modelForAttempt(attempt: number, primary: string, fallback: string | null, dropped: Set<string>): string | null {
  const order = [primary, fallback].filter((m): m is string => Boolean(m) && !dropped.has(m as string));
  return order.length ? order[attempt % order.length] : null;
}

// A failure worth another attempt: overload, rate limit, server error or a dropped connection.
export function retryable(status: number | undefined): boolean {
  return status === undefined || status === 429 || status >= 500;
}
