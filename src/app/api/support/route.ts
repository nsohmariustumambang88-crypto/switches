import { body, fail, isResponse, notConnected } from "@/lib/api";
import { hasDatabase } from "@/lib/db";
import { clientIp, failureLimiter } from "@/lib/rate-limit";
import { saveSupportMessage, supportInput } from "@/lib/data/support";

/** At most 5 messages per visitor every 15 minutes (per server instance). */
const limiter = failureLimiter(5, 15 * 60_000);

/**
 * POST /api/support — a buyer's question for the support team, sent from the
 * checkout screen. Saved for Admin → Messages; the owner replies by email or phone.
 */
export async function POST(req: Request) {
  const ip = clientIp(req);
  if (limiter.blocked(ip)) return fail(429, "You’ve sent several messages already. We’ll reply to those first.");
  const data = await body(req, supportInput);
  if (isResponse(data)) return data;
  // Bots fill the hidden field: accept silently so they don't retry.
  if (data.website) return Response.json({ ok: true }, { status: 201 });
  if ((data.contactBy === "call" || data.contactBy === "text") && data.phone.replace(/\D/g, "").length < 10) {
    return fail(400, "Add a phone number so we can call or text you.");
  }
  if (!hasDatabase) return notConnected();
  limiter.fail(ip);
  try {
    await saveSupportMessage(data, ip === "local" ? null : ip);
  } catch (e) {
    console.error("[support] save failed", e);
    return fail(500, "Your message didn’t send. Please try again.");
  }
  return Response.json({ ok: true }, { status: 201 });
}
