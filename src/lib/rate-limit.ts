/**
 * Best-effort brute-force brake for sign-in endpoints: after `max` failures
 * from one IP within the window, further attempts get 429 until it passes.
 * In-memory per server instance (no extra service on the free tier); the real
 * protection is the slow PBKDF2 hash plus strong passwords.
 */
type Entry = { n: number; until: number };

export function failureLimiter(max = 5, windowMs = 15 * 60_000) {
  const fails = new Map<string, Entry>();
  return {
    blocked(key: string) {
      const e = fails.get(key);
      return !!e && e.until > Date.now() && e.n >= max;
    },
    fail(key: string) {
      const now = Date.now();
      const e = fails.get(key);
      fails.set(key, e && e.until > now ? { n: e.n + 1, until: e.until } : { n: 1, until: now + windowMs });
      if (fails.size > 10_000) for (const [k, v] of fails) if (v.until <= now) fails.delete(k);
    },
    clear(key: string) {
      fails.delete(key);
    },
  };
}

export const clientIp = (req: Request) => (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "local";

/** Cookies are Secure on HTTPS and in production builds. */
export const isSecure = (req: Request) => new URL(req.url).protocol === "https:" || process.env.NODE_ENV === "production";

export const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
