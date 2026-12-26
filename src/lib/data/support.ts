import { z } from "zod";
import { db } from "@/lib/db";

/**
 * Support messages (table support_messages): questions buyers send from the
 * checkout screen before they pay. The chat assistant, once connected, can
 * save its hand-offs here too (source "chat").
 */

export const CONTACT_BY = ["email", "call", "text"] as const;
export type ContactBy = (typeof CONTACT_BY)[number];

export const supportInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(120),
  email: z.email("Enter a valid email.").max(200),
  phone: z.string().trim().max(40).optional().default(""),
  contactBy: z.enum(CONTACT_BY).default("email"),
  message: z.string().trim().min(1, "Write your question.").max(2000),
  source: z.enum(["checkout", "chat"]).default("checkout"),
  /** What was in the cart when they asked (names only), so support has context. */
  cart: z.array(z.string().trim().max(160)).max(30).optional(),
  /** Honeypot: real visitors never see or fill this field. */
  website: z.string().max(0).optional(),
});
export type SupportInput = z.infer<typeof supportInput>;

export type SupportMessage = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  contactBy: ContactBy;
  message: string;
  source: string;
  cart: string[];
  createdAt: string;
  handledAt: string | null;
};

export async function saveSupportMessage(m: SupportInput, ip: string | null) {
  await db()`
    insert into support_messages (name, email, phone, contact_by, message, source, cart, ip)
    values (${m.name}, ${m.email.toLowerCase()}, ${m.phone || null}, ${m.contactBy}, ${m.message}, ${m.source},
            ${m.cart?.length ? db().json(m.cart) : null}, ${ip ? ip.slice(0, 64) : null})`;
}

/** Newest first; open messages before handled ones. */
export async function listSupportMessages(limit = 200): Promise<SupportMessage[]> {
  const rows = await db()`
    select id, name, email, phone, contact_by, message, source, cart, created_at, handled_at
    from support_messages
    order by (handled_at is null) desc, created_at desc
    limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    phone: r.phone,
    contactBy: r.contact_by,
    message: r.message,
    source: r.source,
    cart: Array.isArray(r.cart) ? r.cart : [],
    createdAt: r.created_at,
    handledAt: r.handled_at,
  }));
}

export const handledInput = z.object({ handled: z.boolean() });

export async function setSupportHandled(id: string, handled: boolean) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return false;
  const rows = handled
    ? await db()`update support_messages set handled_at = now() where id = ${id} returning id`
    : await db()`update support_messages set handled_at = null where id = ${id} returning id`;
  return rows.length > 0;
}
