import { getDealers } from "@/lib/data/dealers";
import { getSettings } from "@/lib/data/settings";
import { hasDatabase } from "@/lib/db";

/**
 * GET /api/ffl-dealers — every active FFL dealer as one static, CDN-cached
 * response (no per-request function or DB call). The browser sorts by ZIP
 * with sortDealersByZip(). Admin edits invalidate it via the "dealers" tag.
 * While firearm orders are switched off (Admin → Settings) the list is empty.
 */
export async function GET() {
  const { firearms } = await getSettings();
  if (!firearms.online) return Response.json({ sample: false, paused: true, dealers: [] });
  return Response.json({ sample: !hasDatabase, paused: false, dealers: await getDealers() });
}
