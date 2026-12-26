import { admin, isResponse } from "@/lib/api";
import { listSupportMessages } from "@/lib/data/support";

/** GET /api/admin/support — buyer questions from checkout, open ones first. */
export async function GET() {
  const gate = await admin();
  if (isResponse(gate)) return gate;
  if (gate.demo) return Response.json({ demo: true, messages: [] });
  return Response.json({ demo: false, messages: await listSupportMessages() });
}
