import { cacheLife, cacheTag } from "next/cache";
import { db, hasDatabase } from "@/lib/db";
import { starterDealers, sortDealersByZip, type Dealer } from "@/lib/catalog";

export const DEALERS_TAG = "dealers";

export type DealerRow = {
  id: string;
  name: string;
  license_no: string | null;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string | null;
  email: string | null;
  transfer_fee: number | string | null;
  active: boolean;
};

export function rowToDealer(r: DealerRow): Dealer {
  return {
    id: r.id,
    name: r.name,
    licenseNo: r.license_no,
    address: r.address,
    city: r.city,
    state: r.state,
    zip: r.zip,
    phone: r.phone,
    email: r.email,
    transferFee: r.transfer_fee === null ? null : Number(r.transfer_fee),
    active: r.active,
  };
}

/** Active dealers, cached. If the read fails the list is empty and buyers enter their own dealer. */
export async function getDealers(): Promise<Dealer[]> {
  "use cache";
  cacheTag(DEALERS_TAG);
  cacheLife("max"); // invalidated on admin writes via revalidateTag
  if (!hasDatabase) return starterDealers;
  try {
    const rows = await db()<DealerRow[]>`select * from ffl_dealers where active order by name`;
    return rows.map(rowToDealer);
  } catch (e) {
    console.error("[dealers] database read failed; serving an empty list.", e);
    cacheLife("minutes"); // retry soon, don't keep the empty list
    return [];
  }
}

/** Dealers ordered by ZIP proximity (shared leading digits) — replace with a geo lookup later. */
export async function findDealers(zip?: string) {
  return sortDealersByZip(await getDealers(), zip);
}
