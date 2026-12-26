import { adminWrite, body, fail, isResponse } from "@/lib/api";
import { audit } from "@/lib/audit";
import { handledInput, setSupportHandled } from "@/lib/data/support";

/** PATCH /api/admin/support/:id — { handled: boolean }. */
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/support/[id]">) {
  const gate = await adminWrite();
  if (isResponse(gate)) return gate;
  const { id } = await ctx.params;
  const data = await body(req, handledInput);
  if (isResponse(data)) return data;
  if (!(await setSupportHandled(id, data.handled))) return fail(404, "That message no longer exists.");
  await audit(gate.viewer.email, data.handled ? "support.handled" : "support.reopened", id);
  return Response.json({ ok: true });
}
