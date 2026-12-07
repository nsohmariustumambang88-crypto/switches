import { cookies } from "next/headers";
import { z } from "zod";
import { body, fail, isResponse } from "@/lib/api";
import { audit } from "@/lib/audit";
import { clientIp, failureLimiter, isSecure, pause } from "@/lib/rate-limit";
import { OWNER_COOKIE, checkOwnerCredentials, createOwnerSession, ownerConfigured, ownerCookieOptions } from "@/lib/owner-auth";

const input = z.object({ email: z.string().trim().max(200), password: z.string().min(1).max(200) });
const limiter = failureLimiter(5, 15 * 60_000);

/** POST /api/auth/owner — owner sign-in for /admin. Sets a signed, HttpOnly session cookie. */
export async function POST(req: Request) {
  if (!ownerConfigured()) return fail(503, "Owner sign-in isn't configured. Set ADMIN_LOGIN_EMAIL, ADMIN_PASSWORD_HASH and ADMIN_SESSION_SECRET.");
  const ip = clientIp(req);
  if (limiter.blocked(ip)) return fail(429, "Too many attempts. Try again in 15 minutes.");
  const data = await body(req, input);
  if (isResponse(data)) return data;

  if (!(await checkOwnerCredentials(data.email, data.password))) {
    limiter.fail(ip);
    await audit(data.email.toLowerCase() || "unknown", "owner.sign-in-failed", null, null, ip);
    await pause(600);
    return fail(401, "Wrong email or password.");
  }

  limiter.clear(ip);
  (await cookies()).set(OWNER_COOKIE, await createOwnerSession(), ownerCookieOptions(isSecure(req)));
  await audit(data.email.toLowerCase(), "owner.sign-in", null, null, ip);
  return Response.json({ ok: true });
}

/** DELETE /api/auth/owner — sign out of the back office. */
export async function DELETE(req: Request) {
  (await cookies()).set(OWNER_COOKIE, "", { ...ownerCookieOptions(isSecure(req)), maxAge: 0 });
  return Response.json({ ok: true });
}
