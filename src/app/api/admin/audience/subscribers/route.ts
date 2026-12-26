import { admin, isResponse } from "@/lib/api";
import { csvName, listSubscribers, subscribersCsv } from "@/lib/data/audience";

/** GET /api/admin/audience/subscribers — the email list; ?format=csv downloads it. */
export async function GET(req: Request) {
  const gate = await admin();
  if (isResponse(gate)) return gate;
  const subscribers = gate.demo ? [] : await listSubscribers();
  if (new URL(req.url).searchParams.get("format") !== "csv") return Response.json({ demo: gate.demo, subscribers });
  return new Response(subscribersCsv(subscribers), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${csvName}"` },
  });
}
