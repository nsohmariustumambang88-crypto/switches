/**
 * Customer accounts (Neon `users` table) and the back-office access check.
 *
 * Sessions are signed (HMAC-SHA256, SESSION_SECRET), HttpOnly, SameSite=Lax
 * cookies that last 30 days and carry the account's session_version: bumping
 * that column signs the account out everywhere. Passwords are PBKDF2 hashes.
 */
import { cookies } from "next/headers";
import { db, hasDatabase } from "@/lib/db";
import { signToken, verifyToken } from "@/lib/crypto";
import { SESSION_COOKIE, SIGNED_IN_HINT } from "@/lib/cookies";
import { OWNER_COOKIE, readOwnerSession } from "@/lib/owner-auth";

export type Viewer = {
  id: string;
  email: string;
  fullName: string | null;
  role: "customer" | "admin";
};

type UserRow = { id: string; email: string; full_name: string | null; role: "customer" | "admin"; session_version: number };

const SESSION_DAYS = 30;
const secret = () => process.env.SESSION_SECRET ?? "";

/** Accounts work once Neon is connected and SESSION_SECRET is set. */
export const accountsConfigured = () => hasDatabase && secret().length >= 32;

const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

const cookieBase = (secure: boolean) => ({ secure, sameSite: "lax" as const, path: "/", maxAge: SESSION_DAYS * 86400 });

/** Sets the session cookie (plus a readable signed-in hint) after sign-in or sign-up. */
export async function startSession(user: { id: string; session_version: number }, secure: boolean) {
  const token = await signToken({ u: user.id, v: user.session_version, exp: Date.now() + SESSION_DAYS * 864e5 }, secret());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, { ...cookieBase(secure), httpOnly: true });
  jar.set(SIGNED_IN_HINT, "1", { ...cookieBase(secure), httpOnly: false });
}

export async function endSession(secure: boolean) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, "", { ...cookieBase(secure), httpOnly: true, maxAge: 0 });
  jar.set(SIGNED_IN_HINT, "", { ...cookieBase(secure), httpOnly: false, maxAge: 0 });
}

export function toViewer(u: UserRow): Viewer {
  const role = u.role === "admin" || adminEmails().includes(u.email) ? "admin" : "customer";
  return { id: u.id, email: u.email, fullName: u.full_name, role };
}

/** The signed-in customer, or null. Never throws. */
export async function getViewer(): Promise<Viewer | null> {
  if (!accountsConfigured()) return null;
  try {
    const p = await verifyToken<{ u: string; v: number; exp: number }>((await cookies()).get(SESSION_COOKIE)?.value, secret());
    if (!p) return null;
    const [u] = await db()<UserRow[]>`select id, email, full_name, role, session_version from users where id = ${p.u}`;
    if (!u || u.session_version !== p.v) return null;
    return toViewer(u);
  } catch {
    return null;
  }
}

/** Promote ADMIN_EMAILS accounts on sign-up and sign-in. */
export async function syncAdminRole(userId: string, email: string) {
  if (!adminEmails().includes(email.toLowerCase())) return;
  await db()`update users set role = 'admin' where id = ${userId} and role <> 'admin'`;
}

export type AdminGate =
  | { ok: true; demo: false; viewer: Viewer; via: "owner" | "account" }
  | { ok: true; demo: true; viewer: Viewer; via: "owner" }
  | { ok: false; status: 401 | 403; message: string };

/** The owner, when the request carries a valid owner session cookie (see lib/owner-auth.ts). */
export async function getOwner(): Promise<Viewer | null> {
  const session = await readOwnerSession((await cookies()).get(OWNER_COOKIE)?.value);
  return session ? { id: "owner", email: session.email, fullName: "Store owner", role: "admin" } : null;
}

/**
 * Back-office access check for every /api/admin/* handler (the proxy is the
 * first lock; this is the second). Access needs a valid owner session, or a
 * customer account with the admin role. Without a database, a signed-in owner
 * sees the read-only demo data; nobody else gets in.
 */
export async function adminGate(): Promise<AdminGate> {
  const owner = await getOwner();
  if (owner) return hasDatabase ? { ok: true, demo: false, viewer: owner, via: "owner" } : { ok: true, demo: true, viewer: owner, via: "owner" };
  if (!accountsConfigured()) return { ok: false, status: 401, message: "Sign in to the back office." };
  const viewer = await getViewer();
  if (!viewer) return { ok: false, status: 401, message: "Sign in with an admin account." };
  if (viewer.role !== "admin") return { ok: false, status: 403, message: "This account is not an admin." };
  return { ok: true, demo: false, viewer, via: "account" };
}
