import { z } from "zod";
import { db } from "@/lib/db";
import { decoyHash, verifyPassword } from "@/lib/crypto";
import { accountsConfigured, startSession, syncAdminRole, toViewer } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { clientIp, failureLimiter, isSecure, pause } from "@/lib/rate-limit";
import { body, fail, isResponse, notConnected } from "@/lib/api";

const input = z.object({ email: z.email().max(200), password: z.string().min(1).max(200) });
const limiter = failureLimiter(5, 15 * 60_000);

/** POST /api/auth/sign-in — { email, password }; sets the session cookie. */
export async function POST(req: Request) {
  if (!accountsConfigured()) return notConnected();
  const ip = clientIp(req);
  if (limiter.blocked(ip)) return fail(429, "Too many attempts. Try again in 15 minutes.");
  const data = await body(req, input);
  if (isResponse(data)) return data;

  const email = data.email.toLowerCase();
  const [user] = await db()`select id, email, full_name, role, session_version, password_hash from users where email = ${email}`;
  // Always run the hash, so response time doesn't reveal whether the email exists.
  const ok = await verifyPassword(data.password, user?.password_hash ?? (await decoyHash()));
  if (!user || !ok) {
    limiter.fail(ip);
    await audit(email, "account.sign-in-failed", null, null, ip);
    await pause(400);
    return fail(401, "Email or password is incorrect.");
  }

  limiter.clear(ip);
  await db()`update users set last_sign_in_at = now() where id = ${user.id}`;
  await syncAdminRole(user.id, email);
  await startSession({ id: user.id, session_version: user.session_version }, isSecure(req));
  await audit(email, "account.sign-in", user.id, null, ip);
  const [fresh] = await db()`select id, email, full_name, role, session_version from users where id = ${user.id}`;
  return Response.json({ viewer: toViewer(fresh as never) });
}
