import { after, NextResponse, type NextRequest } from "next/server";
import { hasDatabase } from "@/lib/db";
import { OWNER_COOKIE } from "@/lib/owner-auth";
import { clientIp, failureLimiter, isSecure } from "@/lib/rate-limit";
import { getSettings } from "@/lib/data/settings";
import {
  cleanPath,
  deviceFrom,
  isBot,
  isVisitorToken,
  locationFrom,
  newVisitorToken,
  recordViews,
  referrerHost,
  VISITOR_COOKIE,
} from "@/lib/analytics/track";

const YEAR = 60 * 60 * 24 * 365;
const MAX_BATCH = 20;
const MAX_AGO_MS = 12 * 60 * 60 * 1000;

// In memory, per server instance: a cap on what one tab or one script can write.
// The address is only a key here; it is never stored.
const perToken = failureLimiter(40, 60_000);
const newPerAddress = failureLimiter(30, 10 * 60_000);

/**
 * POST /api/track — page views from components/analytics/visit-tracker.tsx.
 * Body: { views: [{ path, ago, referrer }] }, as JSON or as sendBeacon's plain text.
 * Always answers 204 at once (setting the visitor cookie) and writes afterwards,
 * so a slow database is never felt in the browser. Robots and the signed-in
 * store owner are not counted.
 */
export async function POST(request: NextRequest) {
  const existing = request.cookies.get(VISITOR_COOKIE)?.value;
  const known = isVisitorToken(existing);
  const token = known ? existing : newVisitorToken();
  const ua = request.headers.get("user-agent") ?? "";

  const response = new NextResponse(null, { status: 204 });
  if (!hasDatabase || isBot(ua) || request.cookies.has(OWNER_COOKIE)) return response;
  response.cookies.set({ name: VISITOR_COOKIE, value: token, httpOnly: true, sameSite: "lax", path: "/", maxAge: YEAR, secure: isSecure(request) });

  if (perToken.blocked(token)) return response;
  perToken.fail(token);
  if (!known) {
    const ip = clientIp(request);
    if (newPerAddress.blocked(ip)) return response;
    newPerAddress.fail(ip);
  }

  let body: { views?: unknown } | null = null;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return response;
  }
  const now = Date.now();
  const views = (Array.isArray(body?.views) ? body.views : []).slice(0, MAX_BATCH).flatMap((raw: unknown) => {
    const v = (raw ?? {}) as { path?: unknown; ago?: unknown; referrer?: unknown };
    const path = cleanPath(v.path);
    if (!path) return [];
    const ago = Math.min(Math.max(Number(v.ago) || 0, 0), MAX_AGO_MS);
    return [{ path, referrer: referrerHost(v.referrer), at: new Date(now - ago).toISOString() }];
  });
  if (!views.length) return response;

  const batch = { token, ...locationFrom(request.headers), device: deviceFrom(ua), views };
  after(async () => {
    try {
      if ((await getSettings()).analytics.enabled) await recordViews(batch);
    } catch (e) {
      console.error("[track] write failed", (e as Error).message);
    }
  });
  return response;
}
