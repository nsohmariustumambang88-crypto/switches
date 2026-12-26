import { admin, adminWrite, fail, isResponse } from "@/lib/api";
import { audit } from "@/lib/audit";
import { deleteVisitor, getVisitor } from "@/lib/data/audience";

type Ctx = RouteContext<"/api/admin/audience/visitors/[id]">;
const parseId = (raw: string) => (/^\d{1,9}$/.test(raw) ? Number(raw) : null);

/** GET /api/admin/audience/visitors/:id — one visitor and the path they took. */
export async function GET(_req: Request, ctx: Ctx) {
  const gate = await admin();
  if (isResponse(gate)) return gate;
  const id = parseId((await ctx.params).id);
  const visitor = id && !gate.demo ? await getVisitor(id) : null;
  return visitor ? Response.json({ visitor }) : fail(404, "Visitor not found.");
}

/** DELETE /api/admin/audience/visitors/:id — forget a visitor; their orders stay. */
export async function DELETE(_req: Request, ctx: Ctx) {
  const gate = await adminWrite();
  if (isResponse(gate)) return gate;
  const id = parseId((await ctx.params).id);
  if (!id || !(await deleteVisitor(id))) return fail(404, "Visitor not found.");
  await audit(gate.viewer.email, "audience.forget", String(id), {});
  return Response.json({ ok: true });
}
