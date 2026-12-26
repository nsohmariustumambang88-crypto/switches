/**
 * FFL (Federal Firearms License) helpers shared by checkout, the order API and
 * the admin. A firearm always ships to a licensed dealer in the buyer's home
 * state; the buyer may pick one from the store's list or enter their own.
 */

/** ATF's public license lookup (first 3 and last 5 characters of the number). */
export const FFL_EZ_CHECK_URL = "https://fflezcheck.atf.gov/FFLEzCheck/";

/** License types that can receive a firearm for transfer to a buyer
 *  (01 dealer, 02 pawnbroker, 07/08/09/10/11 manufacturers, importers and DD dealers). */
const TRANSFER_TYPES = new Set(["01", "02", "07", "08", "09", "10", "11"]);

/**
 * Normalizes an FFL number to ATF's printed form, 1-23-456-01-2A-12345
 * (region, district, county, license type, expiry, sequence), or null when it
 * isn't a well-formed license of a type that can take a transfer.
 * A format check only: the owner still confirms it with ATF FFL eZ Check.
 */
export function normalizeFflLicense(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^0-9A-Z]/g, "");
  const m = /^(\d)(\d{2})(\d{3})(\d{2})(\d[A-Z])(\d{5})$/.exec(s);
  if (!m || !TRANSFER_TYPES.has(m[4])) return null;
  return m.slice(1).join("-");
}

/** A dealer the buyer enters at checkout. */
export type OwnDealer = {
  name: string;
  license: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  email: string;
};

export const emptyOwnDealer: OwnDealer = { name: "", license: "", address: "", city: "", state: "", zip: "", phone: "", email: "" };

export const sameStateMessage = (home: string) =>
  `Handguns must go to a dealer in your home state${home ? ` (${home})` : ""}. Choose a dealer there.`;

/** Checkout-side checks for a buyer-entered dealer; the server repeats them. */
export function ownDealerErrors(d: OwnDealer, homeState: string): string[] {
  const errs: string[] = [];
  if (d.name.trim().length < 2) errs.push("Enter your FFL dealer’s business name.");
  if (!normalizeFflLicense(d.license)) {
    errs.push("Enter the dealer’s full FFL number, like 1-23-456-01-2A-12345. The dealer can read it off their license.");
  }
  if (!d.address.trim() || !d.city.trim() || !d.state) errs.push("Enter the dealer’s full street address.");
  if (!/^\d{5}(-\d{4})?$/.test(d.zip.trim())) errs.push("Enter the dealer’s 5-digit ZIP code.");
  if (d.phone.replace(/\D/g, "").length < 10) errs.push("Enter the dealer’s phone number, so we can get a copy of their license.");
  if (d.email.trim() && !/^\S+@\S+\.\S+$/.test(d.email.trim())) errs.push("Check the dealer’s email address, or leave it empty.");
  if (d.state && homeState && d.state !== homeState) errs.push(sameStateMessage(homeState));
  return errs;
}
