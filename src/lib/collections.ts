/**
 * Curated landing pages: a rule over the live catalog plus their own search
 * copy. The rule runs on whatever the database holds, so a 9mm hollow point
 * added from the admin appears on the page without code changes.
 */
import type { Product } from "@/lib/catalog";

const DEFENSIVE = /hollow|\bjhp\b|\bgdhp\b|\bhp\b|\bhst\b|gold dot|\bftx\b|\bxtp\b|\bpdx|fragment/i;
const RANGE = /\bfmj\b|round nose|lead shot|target/i;

export const selfDefense9mm = {
  path: "/shop/9mm-self-defense-ammo",
  name: "9mm Self-Defense Ammo",
  metaTitle: "9mm Self-Defense Ammo: Hollow Point Carry Ammo",
  metaDescription:
    "Shop 9mm self-defense ammo: Federal HST, Speer Gold Dot, Hornady Critical Defense and more hollow points for carry and home defense, priced per round.",
  blurb: "Hollow points for carry and home defense",
  /** 9mm ammunition with a defensive bullet (hollow point or similar), never FMJ range loads. */
  matches(p: Product) {
    if (p.category !== "ammunition" || !/^9\s?mm/i.test(p.caliber ?? "")) return false;
    const bullet = p.specs.find(([k]) => /bullet type|load/i.test(k))?.[1] ?? "";
    const text = `${p.name} ${bullet}`;
    return DEFENSIVE.test(text) && !RANGE.test(text);
  },
};
