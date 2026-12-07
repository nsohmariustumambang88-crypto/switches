import { db, hasDatabase } from "@/lib/db";

/**
 * Append-only audit trail of back-office actions and sign-ins (table audit_log;
 * the app role can insert and read but never edit or delete entries).
 * Best-effort: a logging failure never blocks the action itself.
 */
export async function audit(actor: string, action: string, target?: string | null, detail?: Record<string, unknown> | null, ip?: string | null) {
  if (!hasDatabase) return;
  try {
    await db()`insert into audit_log (actor, action, target, detail, ip)
               values (${actor}, ${action}, ${target ?? null}, ${detail ? db().json(detail as never) : null}, ${ip ?? null})`;
  } catch (e) {
    console.error("[audit] write failed", e);
  }
}
