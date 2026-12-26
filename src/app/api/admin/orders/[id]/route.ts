import { admin, adminWrite, body, fail, isResponse } from "@/lib/api";
import { audit } from "@/lib/audit";
import { OrderError, getOrderById, orderUpdate, updateOrderAdmin } from "@/lib/data/orders";
import { pathToPurchase } from "@/lib/data/audience";
import { demoAdminOrders } from "@/lib/data/demo-admin";

type Ctx = RouteContext<"/api/admin/orders/[id]">;

/** GET /api/admin/orders/:id */
export async function GET(_req: Request, ctx: Ctx) {
  const gate = await admin();
  if (isResponse(gate)) return gate;
  const { id } = await ctx.params;
  const [order, journey] = gate.demo
    ? [demoAdminOrders().find((o) => o.id === id), null]
    : await Promise.all([getOrderById(id), pathToPurchase(id)]);
  if (!order) return fail(404, "Order not found.");
  return Response.json({ demo: gate.demo, order, journey });
}

/** PATCH /api/admin/orders/:id — { status?, carrier?, tracking?, note?, fflVerified? }; a status change logs an event.
 *  A firearm order can't move to shipped (or later) until its FFL license is verified: 409. */
export async function PATCH(req: Request, ctx: Ctx) {
  const gate = await adminWrite();
  if (isResponse(gate)) return gate;
  const { id } = await ctx.params;
  const data = await body(req, orderUpdate);
  if (isResponse(data)) return data;
  let order;
  try {
    order = await updateOrderAdmin(id, data);
  } catch (e) {
    if (e instanceof OrderError) return fail(e.status, e.message);
    throw e;
  }
  if (!order) return fail(404, "Order not found.");
  await audit(gate.viewer.email, "order.update", id, data);
  return Response.json({ order });
}
