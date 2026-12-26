import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { BOT_UA } from "@/lib/analytics/bots";

/*
 * The visit counter, ported from Mushytrip. It records a random token, the paths
 * asked for, the host that sent the visitor, the place Vercel's edge worked out
 * and the device class. It never sees or stores the IP address.
 */

export const VISITOR_COOKIE = "bl_vid";

export const newVisitorToken = () => randomBytes(16).toString("hex");
export const isVisitorToken = (v: string | null | undefined): v is string => typeof v === "string" && /^[0-9a-f]{32}$/.test(v);
export const isBot = (ua: string) => !ua || BOT_UA.test(ua);

const OWN_HOST = /(^|\.)borelinearms\.com$|\.vercel\.app$|^localhost$|^127\.0\.0\.1$/;

/** A referrer reduced to its hostname; its query string is somebody else's data. */
export function referrerHost(referrer: unknown): string | null {
  if (typeof referrer !== "string" || !referrer) return null;
  try {
    const host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
    if (!host || OWN_HOST.test(host)) return null;
    if (/^google\.[a-z.]+$/.test(host) || host === "com.google.android.googlequicksearchbox") return "google.com";
    return host.slice(0, 120);
  } catch {
    return null;
  }
}

/** Same-site paths only, without query or hash (a ?t= payment token must never be stored). */
export function cleanPath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const path = value.trim().split(/[?#]/)[0];
  if (!path.startsWith("/") || path.startsWith("//")) return null;
  if (/^\/(admin|admin-login|api)(\/|$)/.test(path)) return null;
  return path.slice(0, 300);
}

function code(value: string | null) {
  const v = value?.trim().toUpperCase();
  return v && /^[A-Z0-9]{1,3}$/.test(v) && v !== "XX" && v !== "T1" ? v : null;
}

/** Location from the headers Vercel's edge sets (none when running locally). */
export function locationFrom(headers: Headers) {
  const country = code(headers.get("x-vercel-ip-country"));
  if (!country || country.length !== 2) return { country: null, region: null, city: null };
  let city: string | null = null;
  try {
    city = decodeURIComponent(headers.get("x-vercel-ip-city") ?? "").trim().slice(0, 80) || null;
  } catch {}
  return { country, region: code(headers.get("x-vercel-ip-country-region")), city };
}

export function deviceFrom(ua: string): "mobile" | "tablet" | "desktop" {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(ua)) return "tablet";
  if (/Mobi|iPhone|iPod|Android/i.test(ua)) return "mobile";
  return "desktop";
}

export type ViewInput = { path: string; referrer: string | null; at: string };
export type VisitBatch = {
  token: string;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string;
  views: ViewInput[];
};

/**
 * Upserts the visitor and appends their page views in one statement: one round
 * trip, atomic. Source, landing page and first visit are written once; a late
 * batch never moves the last page backwards.
 */
export async function recordViews(b: VisitBatch) {
  if (!b.views.length) return;
  const sql = db();
  const views = [...b.views].sort((x, y) => x.at.localeCompare(y.at));
  const first = views[0];
  const last = views[views.length - 1];
  await sql`
    with v as (
      insert into visitors (token, country, region, city, device, source, landing_path, last_path, view_count, first_seen_at, last_seen_at)
      values (${b.token}, ${b.country}, ${b.region}, ${b.city}, ${b.device}, ${first.referrer ?? "direct"}, ${first.path}, ${last.path},
              ${views.length}, ${first.at}, ${last.at})
      on conflict (token) do update set
        view_count = visitors.view_count + excluded.view_count,
        last_path = case when excluded.last_seen_at >= visitors.last_seen_at then excluded.last_path else visitors.last_path end,
        last_seen_at = greatest(visitors.last_seen_at, excluded.last_seen_at),
        device = excluded.device,
        country = coalesce(excluded.country, visitors.country),
        region = case when excluded.country is null then visitors.region else excluded.region end,
        city = case when excluded.country is null then visitors.city else excluded.city end
      returning id
    )
    insert into page_views (visitor_id, path, referrer, occurred_at)
    select v.id, x.path, x.referrer, x.at
    from v cross join jsonb_to_recordset(${sql.json(views)}::jsonb) as x(path text, referrer text, at timestamptz)`;
}

/**
 * Names a visitor, only when they typed the address themselves (checkout or the
 * email sign-up). The first address wins, so a shared browser can't hand one
 * person's history to another. With an order, links it for its path to purchase.
 * Call inside after(): it never throws and never delays a sign-up or an order.
 */
export async function identifyVisitor(token: string | undefined, email: string, orderId?: string) {
  if (!isVisitorToken(token)) return;
  try {
    const sql = db();
    const [v] = await sql`update visitors set email = coalesce(email, ${email.trim().toLowerCase()}) where token = ${token} returning id`;
    if (v && orderId) await sql`update orders set visitor_id = ${v.id} where id = ${orderId}`;
  } catch (e) {
    console.error("[audience] could not link a visitor", (e as Error).message);
  }
}
