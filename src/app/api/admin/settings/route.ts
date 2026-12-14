import { admin, adminWrite, body, isResponse } from "@/lib/api";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/data/settings";
import { saveSettings, settingsInput } from "@/lib/data/admin";

/** GET /api/admin/settings */
export async function GET() {
  const gate = await admin();
  if (isResponse(gate)) return gate;
  return Response.json({ demo: gate.demo, settings: await getSettings() });
}

/** PUT /api/admin/settings — { store, shipping, preview, firearms }. */
export async function PUT(req: Request) {
  const gate = await adminWrite();
  if (isResponse(gate)) return gate;
  const data = await body(req, settingsInput);
  if (isResponse(data)) return data;
  await saveSettings(data);
  await audit(gate.viewer.email, "settings.update", null, { shipping: data.shipping, preview: data.preview, firearms: data.firearms });
  return Response.json({ settings: data });
}
