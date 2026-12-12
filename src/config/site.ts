/**
 * Store identity: Boreline Arms (borelinearms.com). Every page reads from
 * this file. The brand rules live in DESIGN.md → Brand; logo files are in
 * public/brand and src/app (icon.svg, favicon.ico, apple-icon, opengraph-image).
 * Contact details below are still placeholders.
 */
export const site = {
  /** Full name: home title, schema.org, manifest, body copy. */
  name: "Boreline Arms",
  /** Short name: the page-title suffix (keeps titles within 60 characters) and the installed-app label. */
  shortName: "Boreline",
  /** The typographic wordmark: nav, splash, welcome and back office. */
  wordmark: "BORELINE",
  /** Stacked poster lockup (last line renders grey). */
  lockup: ["BORE", "LINE", "ARMS"],
  tagline: "Licensed firearms, ammunition & parts",
  /** Brand line: a sign-off, never a headline. */
  slogan: "Straight down the line.",
  description:
    "Buy Glock and SIG Sauer handguns shipped to your local FFL, 9mm and rifle ammunition, Rare Breed forced reset triggers and parts from a licensed dealer.",
  /**
   * Public origin used for canonical URLs, the sitemap and structured data.
   * Set NEXT_PUBLIC_SITE_URL to the live domain (e.g. https://www.example.com).
   */
  url: (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, ""),
  /**
   * Only the production deployment may be indexed. Vercel preview builds
   * (VERCEL_ENV=preview) get robots "disallow all" and noindex, so test URLs
   * never compete with the real domain. Local builds count as production.
   */
  indexable: !process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production",
  supportEmail: "support@borelinearms.com", // create this mailbox once the domain is registered
  supportPhone: "(000) 000-0000", // PLACEHOLDER
  minimumAge: 21,
  /**
   * Preview build: prices, ratings, review counts and the shipping rule are
   * placeholders. Set to false once real catalog data is connected.
   */
  preview: true,
} as const;

/**
 * Image source for next/image. Catalog paths ("catalog/…") become "/catalog/…",
 * which the custom loader (src/lib/image-loader.ts) maps to Cloudinary
 * "storefront/catalog/…" when NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME is set, or serves
 * from /public otherwise. Anything else is a Cloudinary public id or a full URL.
 */
export function img(path: string) {
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith("catalog/") || path.startsWith("/catalog/")) return "/" + path.replace(/^\//, "");
  return path;
}
