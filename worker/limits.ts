// Cloudflare's rate limiters (wrangler.jsonc "ratelimits"). They count per
// Cloudflare location, unlike an in-memory counter that each copy of the
// Worker keeps for itself and loses when it restarts. A missing binding
// (unit tests, an old local wrangler) or a failing call lets the request
// through: a limiter outage must never close co-op.
export async function overLimit(limiter: RateLimit | undefined, key: string): Promise<boolean> {
  if (!limiter) return false;
  try {
    return !(await limiter.limit({ key })).success;
  } catch {
    return false;
  }
}

/** The caller's address as Cloudflare saw it ("local" outside Cloudflare). */
export const callerAddress = (request: Request) => request.headers.get("CF-Connecting-IP") ?? "local";
