import { cacheLife, cacheTag } from "next/cache";
import { db, hasDatabase } from "@/lib/db";
import { site } from "@/config/site";
import { DEFAULT_SHIPPING, shippingCost, type Delivery, type ShippingSettings } from "@/lib/delivery";

export const SETTINGS_TAG = "settings";

export type StoreSettings = {
  store: { name: string; tagline: string; supportEmail: string; supportPhone: string };
  shipping: ShippingSettings;
  preview: { enabled: boolean };
  /** Firearm orders (FFL transfer). Off: dealers hidden, firearms browse-only, the server refuses them. */
  firearms: { online: boolean };
  /** Visitor analytics (Admin → Audience): recording on/off, and how long page views are kept. */
  analytics: { enabled: boolean; retentionDays: number };
};

export const defaultSettings: StoreSettings = {
  store: {
    name: site.name,
    tagline: site.tagline,
    supportEmail: site.supportEmail,
    supportPhone: site.supportPhone,
  },
  shipping: DEFAULT_SHIPPING,
  preview: { enabled: site.preview },
  firearms: { online: true },
  analytics: { enabled: true, retentionDays: 90 },
};

export async function getSettings(): Promise<StoreSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("max"); // invalidated on admin writes via revalidateTag
  if (!hasDatabase) return defaultSettings;
  try {
    const rows = await db()<{ key: string; value: object }[]>`select key, value from settings`;
    const merged = { ...defaultSettings } as Record<string, unknown>;
    for (const row of rows) {
      if (row.key in merged) {
        merged[row.key] = { ...(merged[row.key] as object), ...(row.value as object) };
      }
    }
    return merged as StoreSettings;
  } catch (e) {
    console.error("[settings] database read failed; using defaults.", e);
    return defaultSettings;
  }
}

/** Authoritative shipping price (server). */
export function shippingFor(subtotal: number, s: StoreSettings["shipping"], d: Delivery = "standard") {
  return shippingCost(subtotal, s, d);
}
