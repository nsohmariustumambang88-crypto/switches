import { z } from "zod";
import type { TransactionSql } from "postgres";
import { db } from "@/lib/db";
import { rowToProduct, type ProductRow } from "@/lib/data/catalog";
import { getSettings, shippingFor } from "@/lib/data/settings";
import { dealerAddress, type Order, type OrderStatus } from "@/lib/catalog";
import type { Viewer } from "@/lib/auth";
import { COIN_IDS, type PaymentMethod, type PaymentStatus } from "@/lib/payments";
import { normalizeFflLicense, sameStateMessage } from "@/lib/ffl";

/** The dealer as stored on the order (orders.ffl_snapshot). */
type FflSnapshot = Omit<NonNullable<Order["ffl"]>, "verifiedAt">;

export const ORDER_STATUSES = ["placed", "shipped", "at-ffl", "complete", "cancelled"] as const;
const FLOW: OrderStatus[] = ["placed", "shipped", "at-ffl", "complete"];

export const orderInput = z.object({
  email: z.email().max(200),
  items: z
    .array(
      z.object({
        slug: z.string().min(1).max(120),
        qty: z.number().int().min(1).max(99),
        rounds: z.number().int().positive().optional(),
      })
    )
    .min(1)
    .max(50),
  billing: z.object({
    name: z.string().trim().min(1).max(120),
    line1: z.string().trim().min(1).max(200),
    city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(2).max(2),
    zip: z.string().trim().min(5).max(10),
    phone: z.string().trim().max(30).optional(),
  }),
  /** A dealer from the store's list… */
  fflDealerId: z.uuid().optional(),
  /** …or one the buyer enters (checked against their home state; the owner verifies the license). */
  fflDealer: z
    .object({
      name: z.string().trim().min(2).max(160),
      license: z.string().trim().min(15).max(30),
      address: z.string().trim().min(1).max(200),
      city: z.string().trim().min(1).max(100),
      state: z.string().trim().regex(/^[A-Za-z]{2}$/),
      zip: z.string().trim().regex(/^\d{5}(-\d{4})?$/),
      phone: z.string().trim().min(10).max(30),
      email: z.email().max(200).optional(),
    })
    .optional(),
  payment: z.enum(COIN_IDS),
  delivery: z.enum(["standard", "express"]).default("standard"),
  attested: z.literal(true),
});
export type OrderInput = z.infer<typeof orderInput>;

export class OrderError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

type OrderRow = {
  id: string;
  user_id: string | null;
  email: string;
  status: OrderStatus;
  subtotal: number | string;
  shipping: number | string;
  total: number | string;
  billing: Order["billing"];
  ffl_snapshot: FflSnapshot | null;
  ffl_verified_at: string | null;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  payment_id: string | null;
  pay_amount: number | string | null;
  pay_address: string | null;
  paid_at: string | null;
  delivery?: "standard" | "express" | null;
  carrier: string | null;
  tracking: string | null;
  created_at: string;
  order_items?: {
    slug: string;
    name: string;
    image: string;
    ffl: boolean;
    qty: number;
    rounds: number | null;
    unit_price: number | string;
  }[];
  order_events?: { status: OrderStatus; note: string | null; created_at: string }[];
};

/** Orders with their items and status events, filtered by parameterized fragments only. */
function selectOrders(f: { id?: string; userId?: string; status?: OrderStatus; q?: string; limit?: number }) {
  const sql = db();
  const like = f.q ? `%${f.q.replace(/[\\%_]/g, (c) => "\\" + c)}%` : null;
  return sql<OrderRow[]>`
    select o.*,
      coalesce((select json_agg(json_build_object('slug', i.slug, 'name', i.name, 'image', i.image, 'ffl', i.ffl,
                  'qty', i.qty, 'rounds', i.rounds, 'unit_price', i.unit_price) order by i.id)
                from order_items i where i.order_id = o.id), '[]'::json) as order_items,
      coalesce((select json_agg(json_build_object('status', e.status, 'note', e.note, 'created_at', e.created_at) order by e.created_at)
                from order_events e where e.order_id = o.id), '[]'::json) as order_events
    from orders o
    where true
      ${f.id ? sql`and o.id = ${f.id}` : sql``}
      ${f.userId ? sql`and o.user_id = ${f.userId}` : sql``}
      ${f.status ? sql`and o.status = ${f.status}` : sql``}
      ${like ? sql`and (o.id ilike ${like} or o.email ilike ${like})` : sql``}
    order by o.created_at desc
    limit ${f.limit ?? 100}`;
}

export function rowToOrder(r: OrderRow): Order {
  const events = [...(r.order_events ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const at = (s: OrderStatus) => [...events].reverse().find((e) => e.status === s)?.created_at ?? null;
  const flow = FLOW.map((s) => ({ status: s, at: at(s) }));
  return {
    id: r.id,
    date: r.created_at,
    status: r.status,
    items: (r.order_items ?? []).map((i) => ({
      slug: i.slug,
      qty: i.qty,
      rounds: i.rounds ?? undefined,
      name: i.name,
      image: i.image,
      unitPrice: Number(i.unit_price),
      ffl: i.ffl,
    })),
    ffl: r.ffl_snapshot ? { ...r.ffl_snapshot, verifiedAt: r.ffl_verified_at } : undefined,
    carrier: r.carrier ?? "Pending",
    tracking: r.tracking ?? "—",
    events: r.status === "cancelled" ? [...flow, { status: "cancelled", at: at("cancelled") }] : flow,
    email: r.email,
    subtotal: Number(r.subtotal),
    shipping: Number(r.shipping),
    total: Number(r.total),
    billing: r.billing,
    payment: r.payment_method,
    delivery: r.delivery ?? "standard",
    paymentStatus: r.payment_status,
    paymentId: r.payment_id,
    pay: r.pay_address && r.pay_amount != null ? { amount: Number(r.pay_amount), address: r.pay_address } : undefined,
    paidAt: r.paid_at,
  };
}

const newOrderId = () => "CB" + String(Math.floor(10000 + Math.random() * 89999));

/**
 * Places an order in one transaction: locks the products, re-checks prices,
 * packs, stock and the FFL dealer against the database, reserves stock, and
 * writes the order, its items and the first event. Any failure rolls it all back.
 * Firearms need an FFL dealer in the buyer's home state (listed or buyer-entered),
 * and are refused while firearm orders are switched off in Admin → Settings.
 * The order starts as "waiting" for its crypto payment (see attachPayment).
 */
export async function createOrder(input: OrderInput, viewer: Viewer | null): Promise<Order> {
  const settings = await getSettings();
  const slugs = [...new Set(input.items.map((i) => i.slug))];

  const id = await db().begin(async (tx) => {
    const rows = await tx<ProductRow[]>`
      select p.*,
             coalesce((select json_agg(json_build_object('rounds', k.rounds, 'price', k.price) order by k.rounds)
                       from product_packs k where k.product_id = p.id), '[]'::json) as product_packs
      from products p
      where p.slug in ${tx(slugs)} and p.active
      for update of p`;
    const bySlug = new Map(rows.map((r) => [r.slug, r]));

    const lines = input.items.map((i) => {
      const row = bySlug.get(i.slug);
      if (!row) throw new OrderError(409, `“${i.slug}” is no longer available.`);
      const p = rowToProduct(row);
      let unit = p.price;
      if (p.packs?.length) {
        const pack = p.packs.find((k) => k.rounds === i.rounds);
        if (!pack) throw new OrderError(400, `Choose a valid round count for ${p.name}.`);
        unit = pack.price;
      }
      return { row, p, qty: i.qty, rounds: i.rounds, unit };
    });

    // A firearm always ships to a licensed dealer in the buyer's home state: one
    // from the store's list, or one the buyer enters. Either way the owner
    // confirms the license before it can ship (see updateOrderAdmin).
    let ffl: { id: string | null; snapshot: FflSnapshot } | null = null;
    if (lines.some((l) => l.p.ffl)) {
      if (!settings.firearms.online) {
        throw new OrderError(409, "Firearm orders are paused right now. Remove the firearm from your cart to check out the rest.");
      }
      const home = input.billing.state.toUpperCase();
      if (input.fflDealerId) {
        const [d] = await tx`select * from ffl_dealers where id = ${input.fflDealerId} and active`;
        if (!d) throw new OrderError(400, "That FFL dealer is not available.");
        if (d.state !== home) throw new OrderError(400, sameStateMessage(home));
        ffl = {
          id: d.id,
          snapshot: { name: d.name, address: dealerAddress(d as never), license: d.license_no ?? null, phone: d.phone ?? null, email: d.email ?? null, source: "store" },
        };
      } else if (input.fflDealer) {
        const f = input.fflDealer;
        const license = normalizeFflLicense(f.license);
        if (!license) throw new OrderError(400, "Enter the dealer’s full FFL number, like 1-23-456-01-2A-12345.");
        const state = f.state.toUpperCase();
        if (state !== home) throw new OrderError(400, sameStateMessage(home));
        ffl = {
          id: null,
          snapshot: {
            name: f.name,
            address: dealerAddress({ address: f.address, city: f.city, state, zip: f.zip }),
            license,
            phone: f.phone,
            email: f.email ? f.email.toLowerCase() : null,
            source: "buyer",
          },
        };
      } else {
        throw new OrderError(400, "Choose an FFL dealer to receive the firearm, or enter your own.");
      }
    }

    // Reserve stock (rows are locked, so the check and the decrement can't race).
    const need = new Map<string, number>();
    for (const l of lines) need.set(l.row.id, (need.get(l.row.id) ?? 0) + l.qty);
    for (const [productId, qty] of need) {
      const updated = await tx`update products set stock = stock - ${qty} where id = ${productId} and stock >= ${qty} returning id`;
      if (!updated.length) {
        const name = lines.find((l) => l.row.id === productId)!.p.name;
        throw new OrderError(409, `Not enough stock left for ${name}.`);
      }
    }

    const subtotal = Math.round(lines.reduce((n, l) => n + l.unit * l.qty, 0) * 100) / 100;
    const shipping = shippingFor(subtotal, settings.shipping, input.delivery);
    const total = Math.round((subtotal + shipping) * 100) / 100;

    // Insert with a fresh id until one is free (no aborted statements inside the transaction).
    let orderId = "";
    for (let attempt = 0; attempt < 8 && !orderId; attempt++) {
      const candidate = newOrderId();
      const ins = await tx`
        insert into orders (id, user_id, email, status, subtotal, shipping, total, billing, ffl_dealer_id, ffl_snapshot,
                            payment_method, payment_status, delivery, attested_at)
        values (${candidate}, ${viewer?.id && viewer.id !== "owner" ? viewer.id : null}, ${input.email.toLowerCase()}, 'placed',
                ${subtotal}, ${shipping}, ${total}, ${tx.json(input.billing)}, ${ffl?.id ?? null},
                ${ffl ? tx.json(ffl.snapshot) : null},
                ${input.payment}, 'waiting', ${input.delivery}, now())
        on conflict (id) do nothing
        returning id`;
      if (ins.length) orderId = candidate;
    }
    if (!orderId) throw new OrderError(503, "Could not allocate an order number. Try again.");

    await tx`insert into order_items ${tx(
      lines.map((l) => ({
        order_id: orderId,
        product_id: l.row.id,
        slug: l.p.slug,
        name: l.p.name,
        image: l.p.image,
        ffl: !!l.p.ffl,
        qty: l.qty,
        rounds: l.rounds ?? null,
        unit_price: l.unit,
      }))
    )}`;
    await tx`insert into order_events (order_id, status) values (${orderId}, 'placed')`;
    return orderId;
  });

  const order = await getOrderById(id);
  if (!order) throw new Error("Order was written but could not be read back.");
  return order;
}

export async function getOrderById(id: string): Promise<(Order & { userId: string | null }) | null> {
  const [row] = await selectOrders({ id, limit: 1 });
  return row ? { ...rowToOrder(row), userId: row.user_id } : null;
}

export async function listOrdersForUser(userId: string) {
  return (await selectOrders({ userId })).map(rowToOrder);
}

// ── Admin ────────────────────────────────────────────────────────────────

export async function listOrdersAdmin(opts: { status?: OrderStatus; q?: string; limit?: number }) {
  return (await selectOrders({ status: opts.status, q: opts.q?.trim().slice(0, 80) || undefined, limit: opts.limit ?? 100 })).map(rowToOrder);
}

export const orderUpdate = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  carrier: z.string().trim().max(60).nullable().optional(),
  tracking: z.string().trim().max(80).nullable().optional(),
  note: z.string().trim().max(500).optional(),
  /** The owner checked the FFL dealer's license (ATF FFL eZ Check + a signed copy). */
  fflVerified: z.boolean().optional(),
});

const SHIPPING_STATUSES: OrderStatus[] = ["shipped", "at-ffl", "complete"];

export async function updateOrderAdmin(id: string, patch: z.infer<typeof orderUpdate>) {
  const current = await getOrderById(id);
  if (!current) return null;
  // A firearm can't leave until its receiving dealer's license is confirmed.
  const hasFirearm = current.items.some((i) => i.ffl);
  const verified = patch.fflVerified ?? !!current.ffl?.verifiedAt;
  if (hasFirearm && patch.status && patch.status !== current.status && SHIPPING_STATUSES.includes(patch.status) && !verified) {
    throw new OrderError(409, "Check the FFL dealer’s license and mark it verified before shipping this order.");
  }
  await db().begin(async (tx) => {
    if (patch.fflVerified !== undefined) {
      await tx`update orders set ffl_verified_at = case when ${patch.fflVerified}::boolean then now() end
               where id = ${id} and ffl_snapshot is not null`;
    }
    if (patch.status) await tx`update orders set status = ${patch.status} where id = ${id}`;
    if (patch.carrier !== undefined) await tx`update orders set carrier = ${patch.carrier} where id = ${id}`;
    if (patch.tracking !== undefined) await tx`update orders set tracking = ${patch.tracking} where id = ${id}`;
    if (patch.status && patch.status !== current.status) {
      await tx`insert into order_events (order_id, status, note) values (${id}, ${patch.status}, ${patch.note ?? null})`;
    }
  });
  return getOrderById(id);
}

// ── Crypto payments ──────────────────────────────────────────────────────

type Tx = TransactionSql<{ timestamp: string; day: string }>;

/** Puts an unshipped order's stock back and cancels it, with a note on the event. */
async function cancelAndRestock(tx: Tx, id: string, paymentStatus: PaymentStatus, note: string) {
  await tx`
    update products p set stock = p.stock + i.qty
    from (select product_id, sum(qty)::int as qty from order_items
          where order_id = ${id} and product_id is not null group by product_id) i
    where p.id = i.product_id`;
  await tx`update orders set status = 'cancelled', payment_status = ${paymentStatus} where id = ${id}`;
  await tx`insert into order_events (order_id, status, note) values (${id}, 'cancelled', ${note})`;
}

/** Records the NOWPayments quote on a new order. */
export async function attachPayment(id: string, q: { paymentId: string; status: PaymentStatus; payAmount: number; payAddress: string }) {
  await db()`
    update orders set payment_id = ${q.paymentId}, payment_status = ${q.status}, pay_amount = ${q.payAmount},
                      pay_address = ${q.payAddress}, payment_checked_at = now()
    where id = ${id} and payment_id is null`;
}

/** The payment could not be started: release the stock and cancel. Nothing was paid. */
export async function abandonOrder(id: string) {
  await db().begin(async (tx) => {
    const [o] = await tx`select status from orders where id = ${id} for update`;
    if (o?.status === "placed") await cancelAndRestock(tx, id, "failed", "Payment could not be started.");
  });
}

export type PaymentView = {
  id: string;
  userId: string | null;
  status: OrderStatus;
  total: number;
  coin: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentId: string | null;
  payAmount: number | null;
  payAddress: string | null;
  paidAt: string | null;
  checkedAt: string | null;
};

export async function getPaymentView(id: string): Promise<PaymentView | null> {
  const [r] = await db()`
    select id, user_id, status, total, payment_method, payment_status, payment_id, pay_amount, pay_address,
           paid_at, payment_checked_at
    from orders where id = ${id}`;
  if (!r) return null;
  return {
    id: r.id,
    userId: r.user_id,
    status: r.status,
    total: Number(r.total),
    coin: r.payment_method,
    paymentStatus: r.payment_status,
    paymentId: r.payment_id,
    payAmount: r.pay_amount == null ? null : Number(r.pay_amount),
    payAddress: r.pay_address,
    paidAt: r.paid_at,
    checkedAt: r.payment_checked_at,
  };
}

/**
 * Applies a payment status from NOWPayments (a verified IPN, or a status read
 * with our API key). The update must name this order's payment and its USD
 * total; anything else is ignored. "paid" is final. An expired or failed
 * payment cancels an unshipped order and puts its stock back.
 */
export async function applyPayment(
  id: string,
  u: { paymentId: string; status: PaymentStatus; priceAmount?: number }
): Promise<{ changed: boolean; reason?: string; from?: PaymentStatus; to?: PaymentStatus }> {
  return db().begin(async (tx) => {
    const [o] = await tx`select status, total, payment_id, payment_status from orders where id = ${id} for update`;
    if (!o) return { changed: false, reason: "no such order" };
    if (!o.payment_id || o.payment_id !== u.paymentId) return { changed: false, reason: "payment id does not match" };
    if (u.priceAmount !== undefined && !(Math.abs(u.priceAmount - Number(o.total)) <= 0.01)) {
      return { changed: false, reason: "amount does not match the order total" };
    }
    const from = o.payment_status as PaymentStatus;
    await tx`update orders set payment_checked_at = now() where id = ${id}`;
    if (from === "paid" || from === u.status) return { changed: false };

    if (u.status === "paid") {
      await tx`update orders set payment_status = 'paid', paid_at = now() where id = ${id}`;
    } else if ((u.status === "expired" || u.status === "failed") && o.status === "placed") {
      await cancelAndRestock(tx, id, u.status, u.status === "expired" ? "Payment expired." : "Payment failed.");
    } else {
      await tx`update orders set payment_status = ${u.status} where id = ${id}`;
    }
    return { changed: true, from, to: u.status };
  });
}
