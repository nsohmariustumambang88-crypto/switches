import { z } from "zod";
import { db, isUniqueViolation } from "@/lib/db";
import { hashPassword } from "@/lib/crypto";
import { accountsConfigured, startSession, syncAdminRole, toViewer } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { clientIp, failureLimiter, isSecure } from "@/lib/rate-limit";
import { body, fail, isResponse, notConnected } from "@/lib/api";

const input = z.object({
  fullName: z.string().trim().min(1).max(120),
  email: z.email().max(200),
  password: z.string().min(10, "Use at least 10 characters.").max(200),
  ageConfirmed: z.literal(true),
});

// Slow down scripted account creation from one IP.
const signups = failureLimiter(10, 60 * 60_000);

/** POST /api/auth/sign-up — { fullName, email, password, ageConfirmed:true }; signs the new account in. */
export async function POST(req: Request) {
  if (!accountsConfigured()) return notConnected();
  const ip = clientIp(req);
  if (signups.blocked(ip)) return fail(429, "Too many sign-ups from this connection. Try again later.");
  const data = await body(req, input);
  if (isResponse(data)) return data;
  signups.fail(ip); // counts every attempt
  const email = data.email.toLowerCase();
  try {
    const [user] = await db()`
      insert into users (email, password_hash, full_name)
      values (${email}, ${await hashPassword(data.password)}, ${data.fullName})
      returning id, email, full_name, role, session_version`;
    await syncAdminRole(user.id, email);
    await startSession({ id: user.id, session_version: user.session_version }, isSecure(req));
    await audit(email, "account.sign-up", user.id, null, ip);
    return Response.json({ needsConfirmation: false, viewer: toViewer(user as never) }, { status: 201 });
  } catch (e) {
    if (isUniqueViolation(e)) return fail(409, "An account with this email already exists. Sign in instead.");
    console.error("[auth] sign-up failed", e);
    return fail(500, "Could not create the account. Try again.");
  }
}
