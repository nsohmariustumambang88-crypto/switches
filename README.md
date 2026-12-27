# Storefront and admin

Next.js 16 (App Router, Cache Components) · Tailwind CSS 4 · shadcn/ui (Base UI) · GSAP 3 · Zustand · Neon Postgres · Cloudinary.

A mobile-first storefront and admin backend for a licensed firearms retailer. The catalog is legal products only: handguns (shipped to an FFL), ammunition, FRT triggers, and parts & accessories.

[ROUTES.md](ROUTES.md) maps every page, API route, server function and table.

## Run

```bash
npm install
cp .env.example .env.local   # then fill in the keys (see below)
npm run dev          # http://localhost:3000   (admin: /admin)
npm run build && npm start
```

### What git tracks

Only source code, config, migrations, scripts and docs are tracked. These are deliberately ignored:

- `.env.local`: secrets. `.env.example` is the template.
- `public/catalog/`: product images. They're served from Cloudinary.
- `.impeccable/`: design-review screenshots.
- `node_modules/` and `.next/`.

Images on a fresh clone load from Cloudinary once `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` is set. To re-upload, place the originals in `public/catalog/<department>/` and run `npm run cloudinary:upload`.

Without `DATABASE_URL` the app runs in **demo mode**:

- The storefront serves the built-in catalog.
- Checkout saves orders in the browser only.
- `/admin` shows sample data, read-only, and only after the owner signs in.

## Free-tier friendly: nothing keeps running

Nothing runs in the background: there are no cron jobs, no polling, no realtime subscriptions and no keep-alive pings. Server work happens only when someone does something.

| What | Cost per visit |
| --- | --- |
| Storefront pages (home, listings, product pages) | Static HTML from the CDN. Data is cached with `cacheLife("max")` and refreshed only when an admin saves a change (`revalidateTag`). |
| `/api/search-index`, `/api/ffl-dealers`, `/api/categories`, `/api/settings` | Static and CDN-cached. Search and dealer sorting run in the browser. |
| Images | Cloudinary `f_auto,q_auto` through a custom loader, so Vercel's image optimisation quota isn't used. |
| Account check | Skipped entirely without a session cookie. Signed-in visitors make one `/api/auth/me` call, cached for 10 minutes per tab. |
| Proxy (middleware) | Runs on `/admin/*` only, and checks a cookie without any network call. |
| Function calls | Only for real actions: sign-in or sign-up, placing an order, syncing favorites, and admin work. |

Autofill and speed features keep everything on the device:

- remembered checkout details, with an opt-out at checkout
- recent searches and recently viewed products
- ZIP→state lookup, done offline
- browser autofill tokens on every form field

Hosting notes:

- Neon's free plan scales the database to zero when idle and wakes it on the next query (a short cold start). Nothing here pings it.
- Vercel's Hobby (free) plan is for non-commercial use. A client's live store needs the Pro plan or another host.

## Back office access

`/admin` and every `/api/admin/*` endpoint are locked:

- **Three layers.** `src/proxy.ts` turns away any request without a session: pages redirect to `/admin-login`, and API calls get a 401. Every admin API handler checks again on the server (`adminGate` in `src/lib/auth.ts`). The admin shell sends an expired session back to sign-in.
- **Owner login.** Sign in at `/admin-login` with `ADMIN_LOGIN_EMAIL` and the password whose hash is in `ADMIN_PASSWORD_HASH` (PBKDF2-SHA256, 310,000 iterations). The session is a signed, HttpOnly, Secure, SameSite=Strict cookie that lasts 12 hours. Five wrong attempts from one IP block it for 15 minutes.
- **Changing the password.** Run `"new password" | npm run -s admin:hash` in PowerShell, then put the output in `.env.local` and in Vercel as `ADMIN_PASSWORD_HASH`. Changing `ADMIN_SESSION_SECRET` signs everyone out.
- **Admin customer accounts:** accounts listed in `ADMIN_EMAILS` (or promoted with `npm run db:make-admin`) that sign in through `/welcome` also get in. Signed-in customers who aren't admins see "Not an admin".
- **Security headers** on every page: no framing, nosniff, strict referrer policy, HSTS. Admin and auth responses are also `no-store` and `noindex`.

## Delivery

There are two speeds, set in Admin → Settings → Shipping (`src/lib/delivery.ts` holds the defaults):

- **Standard (discreet):** a plain, unbranded box, arriving within 3 days. It's free over the threshold and a flat rate below it.
- **Fast-track:** express delivery for a flat fee, in the same plain packaging.

The server prices every order (`createOrder`), and the cart and checkout show an estimate. Firearms ship to the buyer's chosen FFL dealer at either speed. Ammunition, triggers, parts and accessories ship to the buyer's address where state law allows. The store ships within the **United States only**: firearms, ammunition, triggers and most parts are export-controlled. `/shipping` explains this and collects emails from international visitors (`POST /api/subscribe` → the `subscribers` table).

## Search engines and guides

Set `NEXT_PUBLIC_SITE_URL` to the live domain (for example `https://www.yourstore.com`, no trailing slash). Canonical URLs, the sitemap and structured data all use it.

| What | Where |
| --- | --- |
| `/robots.txt` | `src/app/robots.ts`. Allows the store and blocks `/admin`, `/api/` and internal search results (`?q=`). |
| `/sitemap.xml` | `src/app/sitemap.ts`. Lists products (with images), categories, guides and authors. `lastmod` comes only from real content edits. |
| Titles and snippets | Every product has a short description (`summary`, ≤155 characters) and an optional search title. Categories have a search title, snippet and visible intro. Edit them in Admin → Products (Search & sharing). |
| Structured data | `src/lib/seo.ts`: Organization, WebSite, Product with Offer or AggregateOffer, BreadcrumbList, ItemList, Article and ProfilePage. **No ratings are marked up:** the current ratings are placeholders. Add AggregateRating only once reviews come from verified buyers. |
| Crawlable listings | Category pages ship the full product grid in the static HTML. The interactive filters take over in the browser. |
| No-index | Cart, checkout, orders, favorites, profile, sign-in and admin. |

**Guides (`/learn`)** are evergreen buying guides, grouped by topic, each written as Markdown:

- **Pillars:** buying online, handguns, ammunition, triggers, glossary. State-law pages are intentionally not included yet.
- **Writing and publishing:** write, edit, draft and publish in Admin → Learn. Publishing needs no deploy, because a save refreshes the cached pages.
- **Built-in starter guides:** eight guides ship in `src/lib/learn.ts`, written from the manufacturers' published specs. `npm run db:seed` copies them into the database once and never overwrites admin edits.
- **"Updated" dates:** a guide's date only moves when its title, summary, body, sources or products change.

## Database: Neon Postgres

The store's own Neon project is `switch-store` (AWS us-east-1, database `store`).

**Security model**

- **The browser never talks to the database.** Only server code does, through `src/lib/db.ts`, with parameterized queries only.
- **Two roles:**
  - `store_owner` owns the schema and is used only by `npm run db:migrate` from a developer machine (`DATABASE_URL_UNPOOLED`, never set on Vercel).
  - The site runs as `store_app` (`DATABASE_URL`, pooled). It can't create, alter or drop anything. It can't delete orders or accounts. Order items, order events and the audit log are insert-only. It has no access to the migration ledger. `db/migrations/0002_security.sql` holds these grants, and every `db:migrate` re-applies them.
- **Customer accounts:**
  - Passwords are stored as PBKDF2-SHA256 hashes (310,000 iterations).
  - Sessions are signed, HttpOnly, SameSite=Lax cookies that last 30 days.
  - Each session carries a `session_version`. Changing an account's role bumps it, which signs that account out everywhere.
  - Sign-in timing is the same whether or not an email is registered.
  - Five wrong passwords from one IP block that IP for 15 minutes.
- **Audit log.** Every back-office write, owner sign-in and customer sign-in (successful or failed) lands in `audit_log`, with the IP for sign-ins.
- **Constraints.** CHECK constraints and foreign keys guard every table: formats, non-negative prices and stock, allowed statuses.

**Setup on a new machine** (the project already exists):

1. Copy `.env.example` to `.env.local` and fill in `DATABASE_URL` (store_app, pooled), `DATABASE_URL_UNPOOLED` (store_owner, direct), `SESSION_SECRET`, `NEXT_PUBLIC_ACCOUNTS=1`, `ADMIN_EMAILS`, `NOWPAYMENTS_API_KEY` and `NOWPAYMENTS_IPN_SECRET`.
2. Run `npm run db:migrate`, then `npm run db:seed`. Both are safe to re-run. Seeding runs as store_app.
3. To promote an account: `npm run db:make-admin -- them@example.com`.

Email confirmation and password reset are not built yet (no email provider is connected).

## Cloudinary

The account is whichever one `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` in `.env.local` names. Everything goes in the `storefront/` folder.

- The keys go in `.env.local`. They're never committed.
- The catalog images are already uploaded to `storefront/catalog/…`. Re-run `npm run cloudinary:upload` after changing files in `public/catalog` (a local-only folder).
- Admin uploads go to `storefront/uploads/` (Admin → Media, or the product editor).
- All images go through `src/lib/image-loader.ts`, which serves Cloudinary `f_auto,q_auto` at each requested width.

## Where things live

- `src/app/(store)/`: storefront pages. `src/app/admin/`: admin pages. `src/app/api/`: route handlers.
- `src/lib/data/`: server data layer for catalog, dealers, settings, orders and admin.
- `src/lib/catalog.ts`: built-in catalog and types. It's the seed source and the demo-mode fallback.
- `src/lib/store.ts`: client cart, wishlist, local orders and product snapshots.
- `src/proxy.ts`: locks `/admin` and `/api/admin` (owner session or customer session required); see Back office access.
- `src/lib/db.ts`: the Neon client. `src/lib/auth.ts`: customer accounts and the admin gate. `db/migrations/`: schema and role grants.
- `src/app/globals.css`: the poster design system's tokens. The full design record (DESIGN.md) is kept with the project files outside this repo.

## Placeholders to replace before launch

- **Store name:** set to **Boreline Arms** (borelinearms.com) in `src/config/site.ts` and Admin → Settings. Logo files are in `public/brand/`; the favicon, Apple icon and share card are `src/app/icon.svg`, `favicon.ico`, `apple-icon.png` and `opengraph-image.png`. The brand rules are in DESIGN.md → Brand. Register the domain, then create the `support@borelinearms.com` mailbox.
- **Support phone:** a placeholder. Change it in Admin → Settings and `src/config/site.ts`.
- **Commercial data:** prices, ratings and review counts are placeholders. Edit them in Admin → Products after seeding.
- **Product facts:** names and specs come from the supplied image filenames. The client must verify them.
- **FFL dealers:** the five seeded dealers (TX, AZ, FL, NC, OH) are independent shops whose websites say they take transfers; the owner confirmed with them on December 27, 2026. Manage the list in Admin → FFL dealers. Checkout lists only dealers in the buyer's home state. Buyers can also enter their own dealer at checkout (business name, FFL number, licensed address, phone); with none listed in their state, that's the only option. The dealer must be in the buyer's home state.
- **Before a firearm ships:** open the order in Admin → Orders, look the license up on ATF FFL eZ Check, get a signed copy from the dealer, then press **Mark license verified**. Until then the order can't be marked shipped. Ship only to the premises address on the license.
- **Payments:** crypto only (BTC, ETH) through NOWPayments. Set `NOWPAYMENTS_API_KEY` and `NOWPAYMENTS_IPN_SECRET` in Vercel. Each payment tells NOWPayments to call `/api/webhooks/nowpayments`, built from `NEXT_PUBLIC_SITE_URL`. Check that NOWPayments' terms allow this product category before going live. Ship only orders the admin shows as Paid.
- **Firearm orders:** Admin → Settings → Firearm orders. On: handguns ship to the FFL dealer the buyer picks. Off: handguns are browse-only, the dealer list is hidden and the server refuses firearm orders. Ammunition, triggers and parts sell either way. Firearms always go to an FFL dealer; there is no direct-to-buyer option.
- **Audience (visitor analytics):** Admin → Audience. A visit costs one or two function calls: the first page is sent at once and the rest go in one batch when the tab closes, so visits appear there once the shopper leaves. Robots and the signed-in owner aren't counted, and no IP address is stored. Needs migration `0007_audience.sql`; without it, the store works and nothing is recorded.
- **Returns policy:** the text on the product page is a placeholder.
- **Images:** the original shots are client-supplied retailer photos, mostly low resolution. Confirm usage rights. The Glock Gen6/V, SIG P365, Rare Breed FRT-15L3/C3, Federal HST and Speer Gold Dot images come from the manufacturers' sites. Each has a provenance note next to it in `public/catalog/`. Confirm dealer media rights with each maker.
- **Site URL:** set `NEXT_PUBLIC_SITE_URL` in Vercel. Without it, canonicals and the sitemap point at `http://localhost:3000`.
- **Guide author:** the "Editorial team" profile is a placeholder. Add real writers, and a named reviewer for legal topics, before launch.
