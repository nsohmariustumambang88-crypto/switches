import { admin, adminWrite, body, isResponse } from "@/lib/api";
import { audit } from "@/lib/audit";
import { saveSettings } from "@/lib/data/admin";
import { audienceQuery, audienceSettingsInput, getAudience, purgeOldViews } from "@/lib/data/audience";

/** GET /api/admin/audience?filter=&q= — the whole Audience screen in one response. */
export async function GET(req: Request) {
  const gate = await admin();
  if (isResponse(gate)) return gate;
  if (gate.demo) return Response.json({ demo: true, audience: null });
  const params = Object.fromEntries(new URL(req.url).searchParams);
  return Response.json({ demo: false, audience: await getAudience(audienceQuery.parse(params)) });
}

/** PUT /api/admin/audience — recording on/off and how long page views are kept. */
export async function PUT(req: Request) {
  const gate = await adminWrite();
  if (isResponse(gate)) return gate;
  const data = await body(req, audienceSettingsInput);
  if (isResponse(data)) return data;
  await saveSettings({ analytics: data });
  await audit(gate.viewer.email, "audience.settings", null, data);
  return Response.json({ recording: data });
}

/** DELETE /api/admin/audience — delete page views older than the saved retention. */
export async function DELETE() {
  const gate = await adminWrite();
  if (isResponse(gate)) return gate;
  const result = await purgeOldViews();
  await audit(gate.viewer.email, "audience.purge", null, result);
  return Response.json(result);
}
