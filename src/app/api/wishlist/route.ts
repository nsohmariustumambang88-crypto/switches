import { z } from "zod";
import { db } from "@/lib/db";
import { accountsConfigured, getViewer } from "@/lib/auth";
import { body, fail, isResponse, notConnected } from "@/lib/api";

const input = z.object({ slug: z.string().min(1).max(120) });

/** GET /api/wishlist — saved product slugs for the signed-in customer. */
export async function GET() {
  if (!accountsConfigured()) return notConnected();
  const viewer = await getViewer();
  if (!viewer) return fail(401, "Sign in to sync favorites.");
  const rows = await db()`select p.slug from wishlists w join products p on p.id = w.product_id where w.user_id = ${viewer.id} order by w.created_at`;
  return Response.json({ slugs: rows.map((r) => r.slug) });
}

/** POST /api/wishlist — { slug } adds a favorite. */
export async function POST(req: Request) {
  if (!accountsConfigured()) return notConnected();
  const viewer = await getViewer();
  if (!viewer) return fail(401, "Sign in to sync favorites.");
  const data = await body(req, input);
  if (isResponse(data)) return data;
  const rows = await db()`
    insert into wishlists (user_id, product_id)
    select ${viewer.id}, id from products where slug = ${data.slug}
    on conflict do nothing
    returning product_id`;
  const [exists] = rows.length ? rows : await db()`select id from products where slug = ${data.slug}`;
  if (!exists) return fail(404, "Product not found.");
  return Response.json({ ok: true }, { status: 201 });
}

/** DELETE /api/wishlist — { slug } removes a favorite. */
export async function DELETE(req: Request) {
  if (!accountsConfigured()) return notConnected();
  const viewer = await getViewer();
  if (!viewer) return fail(401, "Sign in to sync favorites.");
  const data = await body(req, input);
  if (isResponse(data)) return data;
  await db()`delete from wishlists where user_id = ${viewer.id} and product_id in (select id from products where slug = ${data.slug})`;
  return Response.json({ ok: true });
}
