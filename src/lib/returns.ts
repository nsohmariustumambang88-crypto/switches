import type { Product } from "@/lib/catalog";

/** Return policy, chosen by the owner on December 27, 2026. The /returns page, product
 *  pages, checkout and Google's structured data all read it from here. */
export const RETURN_DAYS = 14;

/** Firearms and ammunition are final sale; everything else can come back unused. */
export const isFinalSale = (p: Pick<Product, "category" | "ffl">) =>
  !!p.ffl || p.category === "handguns" || p.category === "ammunition";
