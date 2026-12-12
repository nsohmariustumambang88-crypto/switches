// Seeds categories, products, packs, sample FFL dealers, settings and the /learn
// guides from src/lib (Node strips the TypeScript types). Idempotent (upserts).
// Runs as the least-privilege app role (DATABASE_URL) — seeding needs no schema rights.
// Usage: npm run db:seed
import postgres from "postgres";
import { categories, products } from "../src/lib/catalog.ts";
import { authors, builtinArticles } from "../src/lib/learn.ts";
import { DEFAULT_SHIPPING } from "../src/lib/delivery.ts";

process.loadEnvFile(".env.local");
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is empty in .env.local.");
  process.exit(1);
}
const sql = postgres(url, { ssl: "require", max: 1, prepare: false, onnotice: () => {} });

// PLACEHOLDER dealers — replace from the admin (Admin → FFL dealers).
const dealers = [
  { name: "Demo Dealer — Range & Supply", address: "100 Sample Ave", city: "Austin", state: "TX", zip: "78701" },
  { name: "Demo Dealer — Gunsmith Co.", address: "220 Example St", city: "Round Rock", state: "TX", zip: "78664" },
  { name: "Demo Dealer — Outdoor Outfitters", address: "48 Placeholder Rd", city: "Cedar Park", state: "TX", zip: "78613" },
];

const settings = {
  store: { name: "Boreline Arms", tagline: "Licensed firearms, ammunition & parts", supportEmail: "support@borelinearms.com", supportPhone: "(000) 000-0000" },
  shipping: DEFAULT_SHIPPING,
  preview: { enabled: true },
};

try {
  await sql.begin(async (tx) => {
    for (const [i, c] of categories.entries()) {
      await tx`insert into categories (id, name, short, blurb, sort, meta_title, meta_description, intro)
               values (${c.id}, ${c.name}, ${c.short}, ${c.blurb}, ${i}, ${c.metaTitle ?? null}, ${c.metaDescription ?? null}, ${c.intro ?? null})
               on conflict (id) do update set name = excluded.name, short = excluded.short, blurb = excluded.blurb, sort = excluded.sort,
                 meta_title = excluded.meta_title, meta_description = excluded.meta_description, intro = excluded.intro`;
      for (const [j, t] of c.types.entries()) {
        await tx`insert into category_types (category_id, id, name, sort)
                 values (${c.id}, ${t.id}, ${t.name}, ${j})
                 on conflict (category_id, id) do update set name = excluded.name, sort = excluded.sort`;
      }
    }

    for (const [i, p] of products.entries()) {
      const [row] = await tx`
        insert into products
          (slug, name, brand, category_id, type, caliber, price, compare_at, rating, reviews, image, photo,
           figure_label, figure_value, strip, description, summary, meta_title, image_alt, mpn, gtin,
           specs, ffl, notice, trending, active, stock, sort)
        values
          (${p.slug}, ${p.name}, ${p.brand}, ${p.category}, ${p.type}, ${p.caliber ?? null}, ${p.price},
           ${p.compareAt ?? null}, ${p.rating}, ${p.reviews}, ${p.image}, ${p.photo ?? null},
           ${p.figure.label}, ${p.figure.value}, ${p.strip}, ${p.description},
           ${p.summary ?? null}, ${p.metaTitle ?? null}, ${p.imageAlt ?? null}, ${p.mpn ?? null}, ${p.gtin ?? null},
           ${tx.json(p.specs)}, ${!!p.ffl}, ${p.notice ?? null}, ${!!p.trending}, true, 25, ${i})
        on conflict (slug) do update set
          name = excluded.name, brand = excluded.brand, category_id = excluded.category_id, type = excluded.type,
          caliber = excluded.caliber, image = excluded.image, photo = excluded.photo,
          figure_label = excluded.figure_label, figure_value = excluded.figure_value, strip = excluded.strip,
          description = excluded.description, summary = excluded.summary, meta_title = excluded.meta_title,
          image_alt = excluded.image_alt, mpn = excluded.mpn, gtin = excluded.gtin,
          specs = excluded.specs, ffl = excluded.ffl, notice = excluded.notice
        returning id`;
      await tx`delete from product_packs where product_id = ${row.id}`;
      for (const k of p.packs ?? []) {
        await tx`insert into product_packs (product_id, rounds, price) values (${row.id}, ${k.rounds}, ${k.price})`;
      }
    }

    const [{ count }] = await tx`select count(*)::int as count from ffl_dealers`;
    if (count === 0) {
      for (const d of dealers) {
        await tx`insert into ffl_dealers (name, address, city, state, zip) values (${d.name}, ${d.address}, ${d.city}, ${d.state}, ${d.zip})`;
      }
    }

    for (const [key, value] of Object.entries(settings)) {
      await tx`insert into settings (key, value) values (${key}, ${tx.json(value)}) on conflict (key) do nothing`;
    }

    // Guides: inserted once. Re-seeding never overwrites edits made in Admin → Learn.
    for (const a of authors) {
      await tx`insert into authors (slug, name, kind, role, bio, credentials, url)
               values (${a.slug}, ${a.name}, ${a.kind}, ${a.role}, ${a.bio}, ${a.credentials ?? null}, ${a.url ?? null})
               on conflict (slug) do nothing`;
    }
    for (const a of builtinArticles) {
      await tx`insert into articles
                 (slug, pillar, title, meta_title, description, body, cover, cover_alt, author_slug, reviewer, reviewed_at,
                  sources, changelog, related_products, status, published_at, updated_at)
               values
                 (${a.slug}, ${a.pillar}, ${a.title}, ${a.metaTitle ?? null}, ${a.description}, ${a.body}, ${a.cover ?? null},
                  ${a.coverAlt ?? null}, ${a.author}, ${a.reviewer ?? null}, ${a.reviewedAt ?? null},
                  ${tx.json(a.sources)}, ${tx.json(a.changelog)}, ${a.relatedProducts}, ${a.status},
                  ${a.status === "published" ? a.publishedAt : null}, ${a.updatedAt})
               on conflict (pillar, slug) do nothing`;
    }
  });
  console.log(`seeded ${categories.length} categories, ${products.length} products, ${builtinArticles.length} guides, dealers and settings`);
} catch (e) {
  console.error("seed failed:", e.message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
