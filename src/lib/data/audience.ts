import { z } from "zod";
import { db } from "@/lib/db";
import { site } from "@/config/site";
import { getCatalog, getCategories } from "@/lib/data/catalog";
import { articlePath, getArticles } from "@/lib/data/articles";
import { getSettings } from "@/lib/data/settings";
import type { OrderStatus } from "@/lib/catalog";

/**
 * Reads and deletes for Admin → Audience. Days start at midnight UTC and times
 * are shown in UTC, like the rest of the back office.
 */

export const audienceSettingsInput = z.object({
  enabled: z.boolean(),
  retentionDays: z.number().int().min(7).max(730),
});

export const VISITOR_FILTERS = ["all", "today", "returning", "identified", "buyers"] as const;
export type VisitorFilter = (typeof VISITOR_FILTERS)[number];
export const audienceQuery = z.object({
  filter: z.enum(VISITOR_FILTERS).catch("all"),
  q: z.string().trim().max(100).catch(""),
});

/** Masked on these screens: a traffic report is not a customer directory. */
function maskEmail(email: string | null) {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  return `${email.slice(0, at <= 2 ? 1 : 2)}••••••••@${email.slice(at + 1)}`;
}

// ── Page names ──────────────────────────────────────────────────────────

const PAGES: Record<string, string> = {
  "/": "Home",
  "/categories": "Categories",
  "/shop/all": "Shop all",
  "/shop/9mm-self-defense-ammo": "9mm self-defense ammo",
  "/shipping": "Shipping & delivery",
  "/returns": "Returns & refunds",
  "/favorites": "Favorites",
  "/cart": "Cart",
  "/checkout": "Checkout",
  "/orders": "Orders",
  "/profile": "Profile",
  "/welcome": "Sign in",
  "/learn": "Buying guides",
};

export type PathInfo = { path: string; label: string; image: string | null };

/** Stored paths as a person would say them: product and guide names, not slugs. */
async function pathLabeler(): Promise<(path: string) => PathInfo> {
  const [{ products }, categories, articles] = await Promise.all([getCatalog(), getCategories(), getArticles()]);
  const names = new Map<string, { label: string; image?: string | null }>([
    ...Object.entries(PAGES).map(([p, label]) => [p, { label }] as const),
    ...categories.map((c) => [`/shop/${c.id}`, { label: c.name }] as const),
    ...products.map((p) => [`/product/${p.slug}`, { label: p.name, image: p.image }] as const),
    ...articles.map((a) => [articlePath(a), { label: a.title }] as const),
  ]);
  return (path) => {
    const hit = names.get(path);
    const order = /^\/orders\/([^/]+)(\/pay)?/.exec(path);
    const label = hit?.label ?? (order ? `${order[2] ? "Payment page" : "Order page"} · #${order[1]}` : path);
    return { path, label, image: hit?.image ?? null };
  };
}

// ── Overview and list ───────────────────────────────────────────────────

const DAYS = 30;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const startOfToday = () => `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;

/** Everything the Audience screen shows, in one request (one function call). */
export async function getAudience({ filter, q }: { filter: VisitorFilter; q: string }) {
  const sql = db();
  const since = daysAgo(DAYS);
  const today = startOfToday();
  const isBuyer = sql`exists (select 1 from orders o where o.visitor_id = v.id)`;
  const where = {
    all: sql`true`,
    today: sql`v.last_seen_at >= ${today}`,
    returning: sql`v.view_count > 1`,
    identified: sql`v.email is not null`,
    buyers: isBuyer,
  };
  const like = `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
  const search = q
    ? sql`and (v.token ilike ${like} or v.email ilike ${like} or v.source ilike ${like} or v.city ilike ${like}
               or v.last_path ilike ${like} or v.landing_path ilike ${like})`
    : sql``;

  const [[c], topPages, sources, places, devices, list, settings, describe] = await Promise.all([
    sql`
      select
        count(*)::int as all,
        count(*) filter (where ${where.today})::int as today,
        count(*) filter (where ${where.returning})::int as returning,
        count(*) filter (where ${where.identified})::int as identified,
        count(*) filter (where ${where.buyers})::int as buyers,
        count(*) filter (where v.last_seen_at >= ${daysAgo(7)})::int as week,
        count(*) filter (where v.last_seen_at >= ${since})::int as period,
        count(*) filter (where v.first_seen_at >= ${since})::int as new_in_period,
        (select count(*)::int from page_views where occurred_at >= ${since}) as views,
        (select count(distinct visitor_id)::int from page_views where occurred_at >= ${since} and path like '/product/%') as product,
        (select count(distinct visitor_id)::int from page_views where occurred_at >= ${since} and path = '/checkout') as checkout,
        (select count(distinct visitor_id)::int from orders where created_at >= ${since} and visitor_id is not null) as ordered,
        (select count(*)::int from subscribers) as subscribers
      from visitors v`,
    sql`select path, count(*)::int as n, count(distinct visitor_id)::int as people from page_views
        where occurred_at >= ${since} group by path order by n desc limit 8`,
    sql`select source, count(*)::int as n from visitors where first_seen_at >= ${since} group by source order by n desc limit 6`,
    sql`select city, region, country, count(*)::int as n from visitors
        where last_seen_at >= ${since} and country is not null group by city, region, country order by n desc limit 6`,
    sql`select coalesce(device, 'unknown') as device, count(*)::int as n from visitors
        where last_seen_at >= ${since} group by 1 order by n desc`,
    sql`select v.*, ${isBuyer} as buyer from visitors v where ${where[filter]} ${search} order by v.last_seen_at desc limit 200`,
    getSettings(),
    pathLabeler(),
  ]);

  return {
    recording: settings.analytics,
    subscribers: c.subscribers as number,
    counts: { today: c.today, week: c.week, period: c.period, newInPeriod: c.new_in_period, views: c.views } as Record<
      "today" | "week" | "period" | "newInPeriod" | "views",
      number
    >,
    tabs: { all: c.all, today: c.today, returning: c.returning, identified: c.identified, buyers: c.buyers } as Record<VisitorFilter, number>,
    funnel: [
      { label: "Visited the store", n: c.period as number },
      { label: "Opened a product", n: c.product as number },
      { label: "Reached checkout", n: c.checkout as number },
      { label: "Placed an order", n: c.ordered as number },
    ],
    topPages: topPages.map((p) => ({ label: describe(p.path).label, n: p.n as number, people: p.people as number, path: p.path as string })),
    sources: sources.map((s) => ({ label: s.source === "direct" ? "Direct / unknown" : (s.source as string), n: s.n as number })),
    places: places.map((p) => ({ label: [p.city, p.region, p.country].filter(Boolean).join(", "), n: p.n as number })),
    devices: devices.map((d) => ({ label: d.device as string, n: d.n as number })),
    visitors: list.map((v) => toVisitor(v, describe)),
  };
}
export type Audience = Awaited<ReturnType<typeof getAudience>>;

function toVisitor(v: Record<string, unknown>, describe: (p: string) => PathInfo) {
  return {
    id: v.id as number,
    code: (v.token as string).slice(0, 8),
    email: maskEmail(v.email as string | null),
    place: [v.city, v.region, v.country].filter(Boolean).join(", "),
    device: (v.device as string | null) ?? "unknown",
    source: v.source as string,
    landing: v.landing_path ? describe(v.landing_path as string) : null,
    last: v.last_path ? describe(v.last_path as string) : null,
    views: v.view_count as number,
    firstSeen: v.first_seen_at as string,
    lastSeen: v.last_seen_at as string,
    buyer: !!v.buyer,
  };
}

// ── One visitor's path ──────────────────────────────────────────────────

export type PathStep =
  | { type: "view"; at: string; page: PathInfo }
  | { type: "order"; at: string; id: string; total: number; status: OrderStatus };
export type Visit = { start: string; end: string; source: string; steps: PathStep[]; views: number };

/** A visit ends after 30 minutes without a page view. */
const VISIT_GAP_MS = 30 * 60_000;
const VIEW_CAP = 500;

type ViewRow = { path: string; referrer: string | null; occurred_at: string };
type OrderRow = { id: string; total: number | string; status: OrderStatus; created_at: string };

/** Views and orders in time order, grouped into visits. Newest visit first. */
function groupVisits(views: ViewRow[], placed: OrderRow[], describe: (p: string) => PathInfo): Visit[] {
  const steps = [
    ...views.map((v) => ({ source: v.referrer ?? "direct", step: { type: "view", at: v.occurred_at, page: describe(v.path) } as PathStep })),
    ...placed.map((o) => ({ source: "direct", step: { type: "order", at: o.created_at, id: o.id, total: Number(o.total), status: o.status } as PathStep })),
  ].sort((a, b) => a.step.at.localeCompare(b.step.at));

  const visits: Visit[] = [];
  for (const { step, source } of steps) {
    let current = visits.at(-1);
    if (!current || Date.parse(step.at) - Date.parse(current.end) > VISIT_GAP_MS) {
      current = { start: step.at, end: step.at, source, steps: [], views: 0 };
      visits.push(current);
    }
    current.steps.push(step);
    current.end = step.at;
    if (step.type === "view") current.views++;
  }
  return visits.reverse();
}

export async function getVisitor(id: number) {
  const sql = db();
  const [[v], views, placed, describe] = await Promise.all([
    sql`select v.*, exists (select 1 from orders o where o.visitor_id = v.id) as buyer from visitors v where v.id = ${id}`,
    sql<ViewRow[]>`select path, referrer, occurred_at from page_views where visitor_id = ${id} order by occurred_at desc limit ${VIEW_CAP}`,
    sql<OrderRow[]>`select id, total, status, created_at from orders where visitor_id = ${id} order by created_at desc`,
    pathLabeler(),
  ]);
  if (!v) return null;
  return { ...toVisitor(v, describe), visits: groupVisits([...views], [...placed], describe), capped: views.length === VIEW_CAP };
}
export type VisitorDetail = NonNullable<Awaited<ReturnType<typeof getVisitor>>>;

/** What the buyer looked at before placing an order: their last 40 pages up to it. */
export async function pathToPurchase(orderId: string) {
  try {
    const sql = db();
    const [v] = await sql`
      select v.id, v.source, v.landing_path, o.created_at + interval '1 minute' as until
      from orders o join visitors v on v.id = o.visitor_id where o.id = ${orderId}`;
    if (!v) return null;
    const [views, describe] = await Promise.all([
      sql<ViewRow[]>`select path, referrer, occurred_at from page_views
                     where visitor_id = ${v.id} and occurred_at <= ${v.until} order by occurred_at desc limit 40`,
      pathLabeler(),
    ]);
    return {
      visitorId: v.id as number,
      source: v.source as string,
      landing: v.landing_path ? describe(v.landing_path).label : null,
      visits: groupVisits([...views], [], describe),
    };
  } catch (e) {
    console.error("[audience] path to purchase failed", (e as Error).message);
    return null; // never the reason an order won't open
  }
}
export type Journey = Awaited<ReturnType<typeof pathToPurchase>>;

/** Forget one visitor: their page views go too; their orders stay, unlinked. */
export async function deleteVisitor(id: number) {
  return (await db()`delete from visitors where id = ${id} returning id`).length > 0;
}

/** Deletes page views older than the saved retention. Visitors and their counts stay. */
export async function purgeOldViews() {
  const { retentionDays } = (await getSettings()).analytics;
  const gone = await db()`delete from page_views where occurred_at < ${daysAgo(retentionDays)}`;
  return { deleted: gone.count, retentionDays };
}

// ── Subscribers ─────────────────────────────────────────────────────────

export async function listSubscribers() {
  const rows = await db()`select email, country, source, created_at from subscribers order by created_at desc`;
  return rows.map((r) => ({
    email: r.email as string,
    country: (r.country as string | null) ?? "",
    source: (r.source as string | null) ?? "site",
    joined: r.created_at as string,
  }));
}
export type Subscriber = Awaited<ReturnType<typeof listSubscribers>>[number];

const cell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export const subscribersCsv = (rows: Subscriber[]) =>
  ["email,country,source,joined", ...rows.map((r) => [r.email, r.country, r.source, r.joined].map(cell).join(","))].join("\n");
export const csvName = `${site.shortName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-subscribers.csv`;
