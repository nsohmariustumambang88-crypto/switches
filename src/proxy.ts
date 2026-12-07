import { NextResponse, type NextRequest } from "next/server";
import { OWNER_COOKIE, readOwnerSession } from "@/lib/owner-auth";
import { SESSION_COOKIE } from "@/lib/cookies";

/**
 * Locks the back office. Runs on /admin/* and /api/admin/* only and makes no
 * network or database calls. A request gets through with either:
 *  - a valid owner session (signed cookie from /admin-login), or
 *  - a customer session cookie — the admin role is then verified against the
 *    database in every /api/admin/* handler (adminGate), so a customer sees
 *    "Not an admin" and no data.
 * Everyone else is sent to /admin-login (pages) or gets a 401 (API).
 */
export async function proxy(request: NextRequest) {
  if (await readOwnerSession(request.cookies.get(OWNER_COOKIE)?.value)) return NextResponse.next();
  if (request.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();

  if (request.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Sign in to the back office." }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/admin-login";
  url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
