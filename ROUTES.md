# Route map

How the storefront, the admin backend, the API and the database connect.

The API runs in two modes:

- **Demo mode** (no `DATABASE_URL`): reads come from the built-in catalog in `src/lib/catalog.ts`, and writes return `503 database_not_configured`.
- **Live mode:** everything reads from and writes to Neon Postgres as the least-privilege `store_app` role.

Images are served from Cloudinary (the account set in `.env.local`, folder `storefront/`) through the loader in `src/lib/image-loader.ts`.

---

## 1. Storefront pages — `src/app/(store)/`

| Route | File | Reads (server) | Calls (browser) |
| --- | --- | --- | --- |
| `/` | `page.tsx` + `components/home-sections.tsx` | `getProduct`, `getProducts`, `getCategories`, `getTrending` | — |
| `/welcome` | `welcome/welcome-view.tsx` | — | `POST /api/auth/sign-in`, `POST /api/auth/sign-up` (then `?next=`) |
| `/categories` | `categories/page.tsx` | built-in tile list | — |
| `/shop/[category]` (`all`, `handguns`, `ammunition`, `triggers`, `parts`) | `shop/[category]/page.tsx` → `listing.tsx` | `getCategories`, `getCategory`, `getProducts` | filtering/sorting runs client-side; search arrives as `?q=`, type chip as `?type=` |
| `/shop/9mm-self-defense-ammo` | `shop/9mm-self-defense-ammo/page.tsx` | `getProducts("ammunition")` filtered by `selfDefense9mm.matches` (`src/lib/collections.ts`) | curated landing page for the "9mm self defense ammo" search; any 9mm hollow point added in the admin appears automatically, FMJ never does |
| `/product/[slug]` | `product/[slug]/page.tsx`, `product-buy.tsx` | `getProduct`, `getCategory`, `getRelated` | `POST/DELETE /api/wishlist` (signed in, via the heart) |
| `/cart` | `cart/cart-view.tsx` | — | local store only |
| `/checkout` | `checkout/checkout-view.tsx` | — | `GET /api/ffl-dealers` (static, sorted locally; only while firearm orders are on). With a firearm: pick a listed dealer or enter your own (name, FFL number, licensed address, phone) in your home state. `POST /api/orders` → redirects to the pay page; BTC or ETH only; pre-fills from this device's last checkout |
| `/orders/[id]/pay` | `orders/[id]/pay/page.tsx` → `pay-view.tsx` | — | `GET /api/orders/:id/payment?t=` every 20 s while the payment is open; shows the exact coin amount and one-time address |
| `/orders` | `orders/orders-view.tsx` | — | `GET /api/orders` (signed in) |
| `/orders/[id]` | `orders/[id]/track-view.tsx` | — | `GET /api/orders/:id` (signed in), `GET /api/orders/:id/payment` (guests, with the pay token); "Buy again" may call `GET /api/products?slugs=` |
| `/favorites` | `favorites/favorites-view.tsx` | — | `GET /api/products?slugs=` for unseen favorites |
| `/profile` | `profile/profile-view.tsx` | — | `POST /api/auth/sign-out`; links to `/admin` for admins |
| `/returns` | `returns/page.tsx` (policy in `lib/returns.ts`) | `getSettings` | — |
| `/shipping` | `shipping/page.tsx` + `components/notify-signup.tsx` | `getSettings` | `POST /api/subscribe` |
| `/learn` | `learn/page.tsx` | `getActivePillars`, `getArticles` | — |
| `/learn/[pillar]` (`buying-online`, `handguns`, `ammo`, `triggers`, `reference`) | `learn/[pillar]/page.tsx` | `getPillar`, `getArticles`, `getCategory` | — |
| `/learn/[pillar]/[slug]` | `learn/[pillar]/[slug]/page.tsx` (Markdown via `lib/markdown.ts`) | `getArticle`, `getAuthor`, `getRelatedArticles`, `getProduct` | — |
| `/authors/[slug]` | `authors/[slug]/page.tsx` | `getAuthor`, `getArticles` | — |

**Site-wide metadata routes** (`src/app/`): `robots.ts` → `/robots.txt`, `sitemap.ts` → `/sitemap.xml` and `manifest.ts` → `/manifest.webmanifest`. They are static and refreshed by the `catalog` and `articles` cache tags.

Pages with no search value set `robots: noindex`: `/cart`, `/checkout`, `/orders`, `/orders/[id]`, `/orders/[id]/pay`, `/favorites`, `/profile`, `/welcome` and `/admin/*`.

Every page runs `ViewerSync` (`components/boot.tsx`):

**Shared chrome:** `(store)/layout.tsx` contains the splash, the 21+ age gate, the desktop nav, the footer and the phone tab bar.

**Client store** (`src/lib/store.ts`, persisted to localStorage) holds the cart, wishlist, local orders, product snapshots (`known`) and the viewer.

## 2. Admin backend — `src/app/admin/`

The proxy (`src/proxy.ts`) matches `/admin/*` and `/api/admin/*` and makes no network calls. A request passes with a valid owner session (signed cookie from `/admin-login`) or a customer session cookie (`sid`). Otherwise pages redirect to `/admin-login?next=…` and the API returns 401. Every `/api/admin/*` handler re-checks on the server with `adminGate`, which accepts the owner or a customer account with the admin role (checked against the database). The shell (`components/admin/admin-shell.tsx`) reads `GET /api/admin/session`: an expired session goes back to sign-in, and a non-admin sees a 403 page.

| Route | File | API |
| --- | --- | --- |
| `/admin-login` | `admin-login/page.tsx` → `owner-sign-in.tsx` | `POST /api/auth/owner` |
| `/admin` | `page.tsx` | `GET /api/admin/stats` |
| `/admin/orders` | `orders/orders-admin.tsx` | `GET /api/admin/orders?status=&q=` |
| `/admin/orders/[id]` | `orders/[id]/order-detail.tsx` | `GET`, `PATCH /api/admin/orders/:id` |
| `/admin/products` | `products/page.tsx` | `GET /api/admin/products` |
| `/admin/products/new` | `products/new/page.tsx` → `components/admin/product-form.tsx` | `POST /api/admin/products`, `POST /api/admin/media/sign` + Cloudinary upload |
| `/admin/products/[id]` | `products/[id]/edit-product.tsx` → `product-form.tsx` | `GET`, `PATCH`, `DELETE /api/admin/products/:id` |
| `/admin/learn` | `learn/page.tsx` | `GET /api/admin/articles` |
| `/admin/learn/new` | `learn/new/page.tsx` → `components/admin/article-form.tsx` | `POST /api/admin/articles` |
| `/admin/learn/[id]` | `learn/[id]/edit-guide.tsx` → `article-form.tsx` | `GET`, `PATCH`, `DELETE /api/admin/articles/:id` |
| `/admin/customers` | `customers/page.tsx` | `GET /api/admin/customers`, `PATCH /api/admin/customers/:id` |
| `/admin/audience` | `audience/page.tsx` | `GET /api/admin/audience?filter=&q=` (whole screen), `PUT` recording settings, `DELETE` clears old page views |
| `/admin/audience/visitors/[id]` | `audience/visitors/[id]/visitor-view.tsx` | `GET`/`DELETE /api/admin/audience/visitors/:id` |
| `/admin/audience/subscribers` | `audience/subscribers/page.tsx` | `GET /api/admin/audience/subscribers` (`?format=csv` downloads) |
| `/admin/messages` | `messages/page.tsx` | `GET /api/admin/support`, `PATCH /api/admin/support/:id` |
| `/admin/dealers` | `dealers/page.tsx` | `GET`, `POST /api/admin/dealers`, `PATCH`, `DELETE /api/admin/dealers/:id` |
| `/admin/media` | `media/page.tsx` | `GET`, `DELETE /api/admin/media`, `POST /api/admin/media/sign` |
| `/admin/settings` | `settings/page.tsx` | `GET`, `PUT /api/admin/settings` |

## 3. API — `src/app/api/`

### Public

| Method | Path | Auth | Input | Returns |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | — | — | `{ database: { configured, accounts }, ownerLogin, cloudinary, catalog: { source, products }, payments: { nowpayments } }` (booleans only) |
| GET | `/api/categories` | — | — | `{ categories[] }` with types and counts |
| GET | `/api/products` | — | `category, type, q, brand=a,b, caliber=, min, max, sort, slugs=` | `{ count, products[] }` |
| GET | `/api/products/:slug` | — | — | `{ product, related[] }` · 404 |
| GET | `/api/ffl-dealers` | — | — | `{ sample, paused, dealers[] }`. Static and CDN-cached; the browser sorts by ZIP with `sortDealersByZip`. Empty with `paused: true` while firearm orders are off |
| GET | `/api/settings` | — | — | store name, contacts, shipping rule, preview flag |
| POST | `/api/orders` | optional session | `{ email, items[{slug,qty,rounds?}], billing{name,line1,city,state,zip}, fflDealerId? \| fflDealer?{name,license,address,city,state,zip,phone,email?}, payment:"btc"\|"eth", delivery:"standard"\|"express", attested:true }` | `201 { order, payUrl }` · 400/409 with message · 502 payment couldn't start (order cancelled, stock released) · 503 payments or database not configured |
| POST | `/api/subscribe` | — | `{ email, country?, source?, website (honeypot) }` | `201 { ok }` · 400 · 503 demo |
| POST | `/api/track` | — | `{ views: [{ path, ago, referrer }] }` | always `204`; sets the `bl_vid` cookie and writes after replying |
| POST | `/api/support` | — | `{ name, email, phone?, contactBy: email\|call\|text, message, source?, cart?, website (honeypot) }` | `201 { ok }` · 400 · 429 · 503 demo |
| GET | `/api/orders` | session | — | `{ orders[] }` (own) |
| GET | `/api/orders/:id` | session (owner or admin) | — | `{ order }` · 404 |
| GET | `/api/orders/:id/payment` | pay token `?t=`, or session (owner or admin) | — | `{ payment }`: status, coin, amount, address. Re-reads NOWPayments at most every 20 s while open · 404 |
| POST | `/api/webhooks/nowpayments` | `x-nowpayments-sig` (HMAC-SHA512 of the key-sorted body, `NOWPAYMENTS_IPN_SECRET`) | NOWPayments IPN | `200` handled, or ignored for the other store's order ids · 401 bad signature |
| GET | `/api/auth/me` | — | — | `{ configured, viewer \| null }` |
| POST | `/api/auth/sign-in` | — | `{ email, password }` | `{ viewer }` · 401 |
| POST | `/api/auth/sign-up` | — | `{ fullName, email, password, ageConfirmed:true }` | `201 { needsConfirmation, viewer }` |
| POST | `/api/auth/sign-out` | — | — | `{ ok }` |
| POST / DELETE | `/api/auth/owner` | — | POST: `{ email, password }` | POST: `{ ok }` + owner session cookie · 401 · 429 after 5 failures · DELETE: signs out |
| GET | `/api/wishlist` | session | — | `{ slugs[] }` |
| POST / DELETE | `/api/wishlist` | session | `{ slug }` | `{ ok }` |

`POST /api/orders` re-checks everything on the server:

- prices and round-count packs from the database
- stock, reserved atomically with `decrement_stock`
- an FFL dealer for any firearm: an active listed dealer (`fflDealerId`) or a buyer-entered one (`fflDealer`, with a well-formed license number of a type that can take a transfer). Either way it must be in the buyer's home state (`billing.state`). The dealer is snapshotted on the order
- firearm orders switched on (Admin → Settings → Firearm orders), else 409
- the age attestation

Then it opens a NOWPayments payment for the server's USD total and returns a signed pay link. A payment update only counts if its payment id matches and the amount is within $0.01. `paid` is final. `expired` or `failed` cancels an unshipped order and releases its stock. Ship only orders marked Paid.

A firearm order can't move to shipped (or later) until the owner has checked the dealer's license (ATF FFL eZ Check plus a signed copy) and marked it verified on the order page (`PATCH … { fflVerified: true }` sets `orders.ffl_verified_at`); until then the API returns 409.

### Admin

Admin routes need an admin session. In demo mode, GET returns sample data and writes return 503.

| Method | Path | Input | Returns |
| --- | --- | --- | --- |
| GET | `/api/admin/session` | — | `{ email, via: "owner"|"account", demo }` |
| GET | `/api/admin/stats` | — | `{ stats{ordersToday, revenue30d, byStatus, products, lowStock, customers}, recent[] }` |
| GET / POST | `/api/admin/products` | POST: `productInput` (see `lib/data/admin.ts`) | `{ products[] }` / `201 { product }` |
| GET / PATCH / DELETE | `/api/admin/products/:id` | PATCH: `productInput` (now including `summary`, `metaTitle`, `imageAlt`, `mpn`, `gtin`) | `{ product }` / `{ ok }` |
| GET / POST | `/api/admin/articles` | POST: `articleInput` (see `lib/data/admin-articles.ts`) | `{ articles[], authors[] }` / `201 { article }` |
| GET / PATCH / DELETE | `/api/admin/articles/:id` | PATCH: `articleInput` | `{ article, authors[] }` / `{ ok }` |
| GET | `/api/admin/orders` | `status, q` | `{ orders[] }` |
| GET / PATCH | `/api/admin/orders/:id` | `{ status?, carrier?, tracking?, note?, fflVerified? }` | `{ order }`; a status change logs an `order_events` row. 409 when shipping a firearm order whose FFL license isn't verified |
| GET | `/api/admin/customers` | — | `{ customers[] }` with orders and spend |
| PATCH | `/api/admin/customers/:id` | `{ role }` | `{ ok }` (you can't demote yourself) |
| GET | `/api/admin/audience` | — | `{ audience }` |
| PUT | `/api/admin/audience` | `{ enabled, retentionDays }` | `{ recording }` |
| DELETE | `/api/admin/audience` | — | `{ deleted, retentionDays }` |
| GET, DELETE | `/api/admin/audience/visitors/:id` | — | `{ visitor }` / `{ ok }` |
| GET | `/api/admin/audience/subscribers` | — | `{ subscribers[] }` or CSV |
| GET | `/api/admin/support` | — | `{ messages[] }` open first |
| PATCH | `/api/admin/support/:id` | `{ handled }` | `{ ok }` |
| GET / POST | `/api/admin/dealers` | POST: `dealerInput` | `{ dealers[] }` / `201 { dealer }` |
| PATCH / DELETE | `/api/admin/dealers/:id` | PATCH: `dealerInput` | `{ dealer }` / `{ ok }` |
| GET / PUT | `/api/admin/settings` | PUT: `{ store, shipping, preview }` | `{ settings }` |
| GET / DELETE | `/api/admin/media` | GET: `prefix, cursor` · DELETE: `publicId` | `{ assets[], nextCursor }` / `{ ok }` |
| POST | `/api/admin/media/sign` | — | signed params for a direct browser → Cloudinary upload into `storefront/uploads` |

Catalog, dealer and settings writes call `revalidateTag(…, { expire: 0 })`, so the storefront updates on the next request.

## 4. Server functions — `src/lib/`

| File | Functions | Used by |
| --- | --- | --- |
| `data/catalog.ts` | `getCatalog` (`"use cache"`, `cacheLife("max")`, tag `catalog`), `getCategories`, `getCategory`, `getProducts`, `getProduct`, `getTrending`, `getRelated`, `queryProducts`, `rowToProduct` | store pages, `/api/products*`, `/api/categories`, `/api/health` |
| `data/dealers.ts` | `getDealers` (cached, tag `dealers`), `findDealers(zip)`, `rowToDealer` | `/api/ffl-dealers` |
| `data/settings.ts` | `getSettings` (cached, tag `settings`), `shippingFor`, `defaultSettings` | `/api/settings`, `/api/admin/settings`, `createOrder` |
| `data/orders.ts` | `orderInput`, `createOrder`, `getOrderById`, `listOrdersForUser`, `listOrdersAdmin`, `orderUpdate`, `updateOrderAdmin`, `rowToOrder` | `/api/orders*`, `/api/admin/orders*`, `/api/admin/stats` |
| `data/admin.ts` | `productInput`, `listProductsAdmin`, `getProductAdmin`, `createProduct`, `updateProduct`, `deleteProduct`, `dealerInput`, `listDealersAdmin`, `createDealer`, `updateDealer`, `deleteDealer`, `listCustomers`, `setRole`, `getStats`, `settingsInput`, `saveSettings` | `/api/admin/*` |
| `data/articles.ts` | `getLearn` (`"use cache"`, tag `articles`), `getActivePillars`, `getArticles`, `getArticle`, `getAuthor`, `getRelatedArticles`, `getGuidesForProduct`, `getGuidesForCategory`, `articlePath`, `readingMinutes`, `rowToArticle` | `/learn/*`, `/authors/*`, product and category pages, home, sitemap |
| `data/admin-articles.ts` | `articleInput`, `listArticlesAdmin`, `listAuthorsAdmin`, `getArticleAdmin`, `createArticle`, `updateArticle` (moves `updated_at` only on content changes), `deleteArticle` | `/api/admin/articles*` |
| `learn.ts` | `pillars`, `authors`, `builtinArticles` (seed source and demo fallback) | data layer, admin, `db:seed` |
| `seo.ts` | `absolute`, `imageUrl` (Cloudinary, 1200×630 share cards), `productTitle`, `productDescription`, `productAlt`, `clip`, and the JSON-LD builders `organizationLd`, `websiteLd`, `productLd`, `breadcrumbLd`, `itemListLd`, `ldScript` | pages, layout, sitemap |
| `markdown.ts` | `renderMarkdown` (safe, server-side; HTML is escaped), `markdownText` | guide pages, admin preview |
| `data/demo-admin.ts` | `demoProducts`, `demoAdminOrders`, `demoAdminDealers`, `demoStats` | `/api/admin/*` in demo mode |
| `auth.ts` | `getViewer`, `syncAdminRole` (ADMIN_EMAILS), `adminGate` | auth and admin routes |
| `api.ts` | `ok`, `fail`, `notConnected`, `body(req, zod)`, `admin()`, `adminWrite()` | all route handlers |
| `cloudinary.ts` | `listMedia`, `signUpload`, `deleteMedia`, `hasCloudinary` | `/api/admin/media*`, `/api/health` |
| `db.ts` | `db()` (Neon client, store_app role, pooled), `hasDatabase`, `isUniqueViolation` | data layer, auth, audit |
| `crypto.ts` | `hashPassword`, `verifyPassword`, `signToken`, `verifyToken` (Web Crypto) | auth, owner login |
| `audit.ts` | `audit(actor, action, target, detail, ip)` → `audit_log` | admin writes, sign-ins |
| `rate-limit.ts` | `failureLimiter`, `clientIp`, `isSecure` | sign-in, sign-up, owner login |
| `image-loader.ts` | next/image loader that maps `/catalog/*` to Cloudinary `f_auto,q_auto` URLs | every `<Image>` |
| `store.ts` | `useStore` (cart, wishlist, orders, `known` snapshots, `recentViewed`, `recentSearches`, `savedCheckout`), `lookupProduct`, `useProductLookup`, `linePrice`, `totals`, `cartCount` | client components |

## 5. Database — Neon, `db/migrations/`

`0001_schema.sql` creates the tables; `0002_security.sql` grants the app role. Access for the site's role (`store_app`):

| Table | Purpose | store_app may |
| --- | --- | --- |
| `categories`, `category_types` | departments and types | read, write |
| `products`, `product_packs` | catalog and ammo round-count pricing | read, write |
| `ffl_dealers` | transfer dealers for checkout | read, write |
| `users` | customer accounts (PBKDF2 hash, role, session_version) | read, insert, update — no delete |
| `orders` | orders | read, insert, update — no delete |
| `order_items`, `order_events` | item snapshots, status timeline | read, insert only |
| `wishlists` | saved products per account | read, insert, delete |
| `settings` | store, shipping and preview settings | read, insert, update |
| `authors`, `articles` | `/learn` guides | read, write |
| `subscribers` | email list (international notify-me) | read, insert |
| `support_messages` | checkout “Talk to support” questions | read, insert, update |
| `audit_log` | back-office actions and sign-ins | read, insert only |
| `_migrations` | migration ledger | none |

store_app can't create, alter, drop or truncate anything. Triggers: `touch_product_content` moves `products.updated_at` (the sitemap's lastmod) only on content edits, not on stock decrements. `touch_updated_at` covers dealers and orders.

## 6. Scripts — `package.json`

| Command | What it does |
| --- | --- |
| `npm run dev` / `build` / `start` | Next.js |
| `npm run db:migrate` | applies `db/migrations/*.sql` once each as the owner (`DATABASE_URL_UNPOOLED`), then re-applies the store_app grants |
| `npm run db:seed` | upserts categories, products, packs, starter dealers, settings and the guides, as store_app |
| `npm run db:make-admin -- you@example.com` | promotes an existing account to admin (and signs it out everywhere) |
| `npm run admin:hash` | hashes a new owner password read from stdin |
| `npm run cloudinary:upload` | uploads `public/catalog/**` to `storefront/catalog/` (pass words to upload only matching files) |
| `npm run seo:audit -- <url>` | crawls the sitemap and fails on SEO problems (titles, snippets, canonicals, H1, JSON-LD, alt text, duplicates, broken links, images) |
