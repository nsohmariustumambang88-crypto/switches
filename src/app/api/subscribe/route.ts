import { after } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { identifyVisitor, VISITOR_COOKIE } from "@/lib/analytics/track";
import { body, fail, isResponse, notConnected } from "@/lib/api";
import { db, hasDatabase } from "@/lib/db";

const input = z.object({
  email: z.email().max(200),
  country: z.string().trim().max(60).optional(),
  source: z.string().trim().max(40).default("site"),
  /** Honeypot: real visitors never see or fill this field. */
  website: z.string().max(0).optional(),
});

/**
 * POST /api/subscribe — add an email to the list (e.g. international visitors
 * asking to be told if shipping opens). Runs only when someone submits the form.
 */
export async function POST(req: Request) {
  const data = await body(req, input);
  if (isResponse(data)) return data;
  if (!hasDatabase) return notConnected();
  try {
    await db()`insert into subscribers (email, country, source)
               values (${data.email.toLowerCase()}, ${data.country || null}, ${data.source})
               on conflict (email) do nothing`;
  } catch {
    return fail(500, "Could not save your email. Please try again.");
  }
  const visitorToken = (await cookies()).get(VISITOR_COOKIE)?.value;
  after(() => identifyVisitor(visitorToken, data.email));
  return Response.json({ ok: true }, { status: 201 });
}
