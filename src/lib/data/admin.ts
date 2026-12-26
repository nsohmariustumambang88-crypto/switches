import { z } from "zod";
import { revalidateTag } from "next/cache";
import { db } from "@/lib/db";
import { CATALOG_TAG, rowToProduct, selectProducts } from "@/lib/data/catalog";
import { DEALERS_TAG, rowToDealer, type DealerRow } from "@/lib/data/dealers";
import { SETTINGS_TAG, type StoreSettings } from "@/lib/data/settings";
import { ORDER_STATUSES } from "@/lib/data/orders";

const expireNow = { expire: 0 };

// ── Products ────────────────────────────────────────────────────────────

export const productInput = z.object({
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase letters, numbers and dashes."),
  name: z.string().trim().min(2),
  brand: z.string().trim().min(1),
  category: z.enum(["handguns", "ammunition", "triggers", "parts"]),
  type: z.string().trim().min(1),
  caliber: z.string().trim().nullable().optional(),
  price: z.number().nonnegative(),
  compareAt: z.number().nonnegative().nullable().optional(),
  rating: z.number().min(0).max(5).default(0),
  reviews: z.number().int().min(0).default(0),
  image: z.string().trim().min(1),
  photo: z.enum(["light", "scene"]).nullable().optional(),
  figureLabel: z.string().trim().default(""),
  figureValue: z.string().trim().default(""),
  strip: z.array(z.string().trim().min(1)).default([]),
  description: z.string().trim().default(""),
  summary: z.string().trim().max(200).nullable().optional(),
  metaTitle: z.string().trim().max(80).nullable().optional(),
  imageAlt: z.string().trim().max(200).nullable().optional(),
  mpn: z.string().trim().max(60).nullable().optional(),
  gtin: z.string().trim().regex(/^(\d{8}|\d{12,14})?$/, "GTIN/UPC must be 8, 12, 13 or 14 digits.").nullable().optional(),
  specs: z.array(z.tuple([z.string(), z.string()])).default([]),
  ffl: z.boolean().default(false),
  notice: z.string().trim().nullable().optional(),
  trending: z.boolean().default(false),
  active: z.boolean().default(true),
  stock: z.number().int().min(0).default(0),
  packs: z.array(z.object({ rounds: z.number().int().positive(), price: z.number().nonnegative() })).default([]),
});
export type ProductInput = z.infer<typeof productInput>;

function toRow(p: ProductInput) {
  return {
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    category_id: p.category,
    type: p.type,
    caliber: p.caliber || null,
    price: p.packs.length ? Math.min(...p.packs.map((k) => k.price)) : p.price,
    compare_at: p.compareAt ?? null,
    rating: p.rating,
    reviews: p.reviews,
    image: p.image,
    photo: p.photo ?? null,
    figure_label: p.figureLabel,
    figure_value: p.figureValue,
    strip: p.strip,
    description: p.description,
    summary: p.summary || null,
    meta_title: p.metaTitle || null,
    image_alt: p.imageAlt || null,
    mpn: p.mpn || null,
    gtin: p.gtin || null,
    specs: p.specs,
    ffl: p.ffl,
    notice: p.notice || null,
    trending: p.trending,
    active: p.active,
    stock: p.stock,
  };
}

async function writePacks(tx: ReturnType<typeof db>, productId: string, packs: ProductInput["packs"]) {
  await tx`delete from product_packs where product_id = ${productId}`;
  if (packs.length) await tx`insert into product_packs ${tx(packs.map((k) => ({ product_id: productId, rounds: k.rounds, price: k.price })))}`;
}

export async function listProductsAdmin() {
  return (await selectProducts()).map(rowToProduct);
}

export async function getProductAdmin(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await selectProducts({ id });
  return row ? rowToProduct(row) : null;
}

export async function createProduct(p: ProductInput) {
  const row = toRow(p);
  const id = await db().begin(async (tx) => {
    const [created] = await tx`insert into products ${tx({ ...row, specs: tx.json(row.specs) } as never)} returning id`;
    await writePacks(tx as never, created.id, p.packs);
    return created.id as string;
  });
  revalidateTag(CATALOG_TAG, expireNow);
  return getProductAdmin(id);
}

export async function updateProduct(id: string, p: ProductInput) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const row = toRow(p);
  const found = await db().begin(async (tx) => {
    const updated = await tx`update products set ${tx({ ...row, specs: tx.json(row.specs) } as never)} where id = ${id} returning id`;
    if (!updated.length) return false;
    await writePacks(tx as never, id, p.packs);
    return true;
  });
  if (!found) return null;
  revalidateTag(CATALOG_TAG, expireNow);
  return getProductAdmin(id);
}

export async function deleteProduct(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db()`delete from products where id = ${id}`;
  revalidateTag(CATALOG_TAG, expireNow);
}

// ── FFL dealers ─────────────────────────────────────────────────────────

export const dealerInput = z.object({
  name: z.string().trim().min(2),
  licenseNo: z.string().trim().nullable().optional(),
  address: z.string().trim().min(2),
  city: z.string().trim().min(1),
  state: z.string().trim().length(2).transform((s) => s.toUpperCase()),
  zip: z.string().trim().min(5).max(10),
  phone: z.string().trim().nullable().optional(),
  email: z.union([z.email(), z.literal("")]).nullable().optional(),
  transferFee: z.number().nonnegative().nullable().optional(),
  active: z.boolean().default(true),
});

const dealerRow = (d: z.infer<typeof dealerInput>) => ({
  name: d.name,
  license_no: d.licenseNo || null,
  address: d.address,
  city: d.city,
  state: d.state,
  zip: d.zip,
  phone: d.phone || null,
  email: d.email || null,
  transfer_fee: d.transferFee ?? null,
  active: d.active,
});

export async function listDealersAdmin() {
  return (await db()<DealerRow[]>`select * from ffl_dealers order by name`).map(rowToDealer);
}

export async function createDealer(d: z.infer<typeof dealerInput>) {
  const [row] = await db()<DealerRow[]>`insert into ffl_dealers ${db()(dealerRow(d))} returning *`;
  revalidateTag(DEALERS_TAG, expireNow);
  return rowToDealer(row);
}

export async function updateDealer(id: string, d: z.infer<typeof dealerInput>) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const [row] = await db()<DealerRow[]>`update ffl_dealers set ${db()(dealerRow(d))} where id = ${id} returning *`;
  revalidateTag(DEALERS_TAG, expireNow);
  return row ? rowToDealer(row) : null;
}

export async function deleteDealer(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db()`delete from ffl_dealers where id = ${id}`;
  revalidateTag(DEALERS_TAG, expireNow);
}

// ── Customers ───────────────────────────────────────────────────────────

export type Customer = {
  id: string;
  email: string | null;
  fullName: string | null;
  role: "customer" | "admin";
  joined: string;
  orders: number;
  spent: number;
};

export async function listCustomers(): Promise<Customer[]> {
  const rows = await db()`
    select u.id, u.email, u.full_name, u.role, u.created_at,
           count(o.id) filter (where o.status <> 'cancelled')::int as orders,
           coalesce(sum(o.total) filter (where o.status <> 'cancelled'), 0) as spent
    from users u
    left join orders o on o.user_id = u.id
    group by u.id
    order by u.created_at desc`;
  return rows.map((r) => ({
    id: r.id,
    email: r.email,
    fullName: r.full_name,
    role: r.role,
    joined: r.created_at,
    orders: r.orders,
    spent: Number(r.spent),
  }));
}

export const roleInput = z.object({ role: z.enum(["customer", "admin"]) });

/** Changes a role and signs that account out everywhere (session_version bump). */
export async function setRole(id: string, role: "customer" | "admin") {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db()`update users set role = ${role}, session_version = session_version + 1 where id = ${id}`;
}

// ── Dashboard ───────────────────────────────────────────────────────────

export type Stats = {
  ordersToday: number;
  revenue30d: number;
  byStatus: Record<(typeof ORDER_STATUSES)[number], number>;
  products: number;
  lowStock: { id?: string; slug: string; name: string; stock: number }[];
  customers: number;
};

export async function getStats(): Promise<Stats> {
  const sql = db();
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const [orders, prods, [{ customers }]] = await Promise.all([
    sql`select status, total, created_at from orders where created_at >= ${since}`,
    sql`select id, slug, name, stock, active from products`,
    sql`select count(*)::int as customers from users`,
  ]);
  const byStatus = Object.fromEntries(ORDER_STATUSES.map((s) => [s, 0])) as Stats["byStatus"];
  for (const o of orders) byStatus[o.status as keyof Stats["byStatus"]]++;
  return {
    ordersToday: orders.filter((o) => o.created_at >= today.toISOString()).length,
    revenue30d: orders.filter((o) => o.status !== "cancelled").reduce((n, o) => n + Number(o.total), 0),
    byStatus,
    products: prods.filter((p) => p.active).length,
    lowStock: prods
      .filter((p) => p.active && p.stock < 5)
      .sort((a, b) => a.stock - b.stock)
      .slice(0, 8)
      .map((p) => ({ id: p.id, slug: p.slug, name: p.name, stock: p.stock })),
    customers,
  };
}

// ── Settings ────────────────────────────────────────────────────────────

export const settingsInput = z.object({
  store: z.object({
    name: z.string().trim().min(1),
    tagline: z.string().trim(),
    supportEmail: z.string().trim(),
    supportPhone: z.string().trim(),
  }),
  shipping: z.object({
    freeOver: z.number().nonnegative(),
    flat: z.number().nonnegative(),
    standardDays: z.number().int().min(1).max(14),
    express: z.number().nonnegative(),
    expressDays: z.number().int().min(1).max(14),
  }),
  preview: z.object({ enabled: z.boolean() }),
  firearms: z.object({ online: z.boolean() }),
});

/** Saves the sections given; the others keep their values. */
export async function saveSettings(s: Partial<StoreSettings>) {
  const sql = db();
  await sql.begin(async (tx) => {
    for (const [key, value] of Object.entries(s)) {
      await tx`insert into settings (key, value, updated_at) values (${key}, ${tx.json(value)}, now())
               on conflict (key) do update set value = excluded.value, updated_at = now()`;
    }
  });
  revalidateTag(SETTINGS_TAG, expireNow);
}
