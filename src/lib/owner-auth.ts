/**
 * Owner login for the back office — independent of customer accounts.
 *
 * Credentials live only in environment variables (never in the repo or DB):
 *   ADMIN_LOGIN_EMAIL     the owner's email
 *   ADMIN_PASSWORD_HASH   pbkdf2-sha256:<iterations>:<salt>:<hash>  (npm run admin:hash)
 *   ADMIN_SESSION_SECRET  32+ random characters used to sign the session cookie
 *
 * The session is a signed, HttpOnly cookie that expires after SESSION_HOURS.
 */
import { decoyHash, hashPassword, sameText, signToken, verifyPassword, verifyToken } from "@/lib/crypto";

export const OWNER_COOKIE = "owner_session";
export const SESSION_HOURS = 12;
export { hashPassword };

const ownerEmail = () => (process.env.ADMIN_LOGIN_EMAIL ?? "").trim().toLowerCase();
const secret = () => process.env.ADMIN_SESSION_SECRET ?? "";

export function ownerConfigured() {
  return Boolean(ownerEmail() && process.env.ADMIN_PASSWORD_HASH && secret().length >= 32);
}

/** True only for the configured owner email + password. Always runs the hash, so timing doesn't reveal which part failed. */
export async function checkOwnerCredentials(email: string, password: string) {
  if (!ownerConfigured()) return false;
  const passwordOk = await verifyPassword(password, process.env.ADMIN_PASSWORD_HASH || (await decoyHash()));
  return passwordOk && sameText(email.trim().toLowerCase(), ownerEmail());
}

export async function createOwnerSession() {
  return signToken({ e: ownerEmail(), exp: Date.now() + SESSION_HOURS * 3600_000 }, secret());
}

/** The owner's email if the token is genuine, unexpired and for the current owner; otherwise null. */
export async function readOwnerSession(token?: string | null): Promise<{ email: string } | null> {
  if (!ownerConfigured()) return null;
  const p = await verifyToken<{ e: string; exp: number }>(token, secret());
  return p && p.e === ownerEmail() ? { email: p.e } : null;
}

export const ownerCookieOptions = (secure: boolean) => ({
  httpOnly: true,
  secure,
  sameSite: "strict" as const,
  path: "/",
  maxAge: SESSION_HOURS * 3600,
});
