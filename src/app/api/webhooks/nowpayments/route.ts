import { hasDatabase } from "@/lib/db";
import { audit } from "@/lib/audit";
import { fail, notConnected } from "@/lib/api";
import { mapStatus, verifyIpn } from "@/lib/nowpayments";
import { applyPayment } from "@/lib/data/orders";

/**
 * POST /api/webhooks/nowpayments — NOWPayments' payment notifications (IPN).
 *
 * The x-nowpayments-sig header must verify against NOWPAYMENTS_IPN_SECRET.
 * A valid signature only proves NOWPayments sent it, so applyPayment also
 * requires this order's payment id and its USD total. Answered 200 once
 * handled or ignored (no retries); 500 on our own failure, so it retries.
 */
export async function POST(req: Request) {
  if (!hasDatabase) return notConnected();
  const raw = await req.text();
  if (raw.length > 20_000) return fail(413, "Too large.");
  if (!verifyIpn(raw, req.headers.get("x-nowpayments-sig"))) return fail(401, "Invalid signature.");

  let p: { order_id?: unknown; payment_id?: unknown; payment_status?: unknown; price_amount?: unknown };
  try {
    p = JSON.parse(raw);
  } catch {
    return fail(400, "Invalid JSON.");
  }

  const id = String(p.order_id ?? "").toUpperCase();
  // The NOWPayments account is shared with another store; its orders are not ours.
  if (!/^CB\d{5}$/.test(id) || p.payment_id == null) return Response.json({ ok: true });

  try {
    const price = Number(p.price_amount);
    const r = await applyPayment(id, {
      paymentId: String(p.payment_id),
      status: mapStatus(String(p.payment_status ?? "")),
      priceAmount: Number.isFinite(price) ? price : undefined,
    });
    if (r.changed) await audit("nowpayments", "payment.status", id, { from: r.from, to: r.to, via: "ipn" });
    else if (r.reason) console.warn("[nowpayments] ignored notification for", id, "-", r.reason);
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[nowpayments] could not apply notification for", id, e);
    return fail(500, "Could not record the payment.");
  }
}
