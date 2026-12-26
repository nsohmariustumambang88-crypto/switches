import { after } from "next/server";
import { cookies } from "next/headers";
import { identifyVisitor, VISITOR_COOKIE } from "@/lib/analytics/track";
import { hasDatabase } from "@/lib/db";
import { getViewer } from "@/lib/auth";
import { site } from "@/config/site";
import { body, fail, isResponse, notConnected } from "@/lib/api";
import { createPayment, paymentsConfigured } from "@/lib/nowpayments";
import { payToken, payTokensConfigured } from "@/lib/pay-token";
import {
  abandonOrder,
  attachPayment,
  createOrder,
  getOrderById,
  listOrdersForUser,
  orderInput,
  OrderError,
} from "@/lib/data/orders";

/** GET /api/orders — the signed-in customer's orders. */
export async function GET() {
  if (!hasDatabase) return notConnected();
  const viewer = await getViewer();
  if (!viewer) return fail(401, "Sign in to see your orders.");
  return Response.json({ orders: await listOrdersForUser(viewer.id) });
}

/**
 * POST /api/orders — place an order and start its crypto payment.
 * Body: { email, items:[{slug, qty, rounds?}], billing:{name,line1,city,state,zip},
 *         fflDealerId?, payment:"btc"|"eth", delivery:"standard"|"express", attested:true }
 *
 * 1. The order is priced and stock reserved in one database transaction
 *    (prices, packs, stock, the FFL dealer and the firearm switch re-checked).
 * 2. NOWPayments is asked for a payment for the server's total in the chosen coin.
 *    If that fails, the order is cancelled and its stock released at once.
 * 3. The response carries the payment page link, signed for this order.
 */
export async function POST(req: Request) {
  if (!hasDatabase) return notConnected();
  if (!paymentsConfigured() || !payTokensConfigured()) {
    return fail(503, "Crypto payments aren’t connected yet, so orders can’t be placed. Try again later.");
  }
  const input = await body(req, orderInput);
  if (isResponse(input)) return input;

  let orderId: string;
  let total: number;
  try {
    const order = await createOrder(input, await getViewer());
    orderId = order.id;
    total = order.total ?? 0;
  } catch (e) {
    if (e instanceof OrderError) return fail(e.status, e.message);
    console.error("[orders] create failed", e);
    return fail(500, "Could not place the order. Try again.");
  }

  // NOWPayments posts payment updates here. A configured site URL wins; otherwise this deployment's own origin.
  const base = process.env.NEXT_PUBLIC_SITE_URL ? site.url : new URL(req.url).origin;
  try {
    const quote = await createPayment({
      orderId,
      amountUsd: total,
      coin: input.payment,
      callbackUrl: `${base}/api/webhooks/nowpayments`,
    });
    await attachPayment(orderId, quote);
  } catch (e) {
    console.error("[orders] payment start failed", orderId, (e as Error).message);
    await abandonOrder(orderId).catch((err) => console.error("[orders] could not release", orderId, err));
    return fail(
      502,
      "We couldn’t start the crypto payment, so the order wasn’t placed and nothing was charged. Try again, or choose the other coin."
    );
  }

  // Links the browsing path to the order (Admin → Orders → Path to purchase), after the reply.
  const visitorToken = (await cookies()).get(VISITOR_COOKIE)?.value;
  after(() => identifyVisitor(visitorToken, input.email, orderId));

  const placed = await getOrderById(orderId);
  if (!placed) return fail(500, "The order was placed but could not be read back. Check your orders page.");
  const { userId: _owner, ...order } = placed;
  void _owner;
  const payUrl = `/orders/${orderId}/pay?t=${encodeURIComponent(await payToken(orderId))}`;
  return Response.json({ order: { ...order, payUrl }, payUrl }, { status: 201 });
}
