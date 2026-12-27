import Link from "next/link";
import { categories } from "@/lib/catalog";
import { site } from "@/config/site";
import { Lockup } from "@/components/brand";

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-ink/15 md:mt-28">
      <div className="mx-auto grid max-w-[90rem] gap-10 px-4 py-12 md:grid-cols-12 md:px-6 lg:px-10">
        <div className="md:col-span-3">
          <p className="max-w-sm text-sm leading-relaxed text-ink-2">{site.description}</p>
          <p className="mt-6 text-sm font-bold">{site.supportEmail}</p>
          <a href={`tel:${site.supportPhone.replace(/[^+\d]/g, "")}`} className="block text-sm text-ink-2 hover:underline">{site.supportPhone}</a>
        </div>
        <nav aria-label="Shop" className="md:col-span-2">
          <p className="label-caps text-ink-2">Shop</p>
          <ul className="mt-3 space-y-2 text-sm font-semibold">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/shop/${c.id}`} className="hover:underline">
                  {c.name}
                </Link>
              </li>
            ))}
            <li><Link href="/product/glock-19-gen6" className="hover:underline">Glock 19 Gen 6</Link></li>
            <li><Link href="/shop/9mm-self-defense-ammo" className="hover:underline">9mm self-defense ammo</Link></li>
            <li><Link href="/shipping" className="hover:underline">Shipping &amp; delivery</Link></li>
            <li><Link href="/returns" className="hover:underline">Returns &amp; refunds</Link></li>
          </ul>
        </nav>
        <nav aria-label="Guides" className="md:col-span-2">
          <p className="label-caps text-ink-2">Guides</p>
          <ul className="mt-3 space-y-2 text-sm font-semibold">
            <li><Link href="/learn" className="hover:underline">All guides</Link></li>
            <li><Link href="/learn/buying-online/how-buying-a-handgun-online-works" className="hover:underline">How FFL transfers work</Link></li>
            <li><Link href="/learn/handguns/glock-gen6-vs-v-vs-gen5" className="hover:underline">Glock Gen6 vs V vs Gen5</Link></li>
            <li><Link href="/learn/triggers/what-is-a-forced-reset-trigger" className="hover:underline">What is an FRT?</Link></li>
            <li><Link href="/learn/reference/glossary" className="hover:underline">Glossary</Link></li>
          </ul>
        </nav>
        <nav aria-label="Account" className="md:col-span-2">
          <p className="label-caps text-ink-2">Account</p>
          <ul className="mt-3 space-y-2 text-sm font-semibold">
            <li><Link href="/orders" className="hover:underline">Orders</Link></li>
            <li><Link href="/favorites" className="hover:underline">Favorites</Link></li>
            <li><Link href="/profile" className="hover:underline">Profile</Link></li>
            <li><Link href="/welcome" className="hover:underline">Sign in</Link></li>
          </ul>
        </nav>
        <div className="md:col-span-3">
          <Lockup lines={site.lockup} className="text-[5.5rem] md:text-[6rem]" />
          <p className="mt-4 text-right label-caps text-ink-2">{site.slogan}</p>
        </div>
      </div>
      <div className="border-t border-ink/15">
        <p className="mx-auto max-w-[90rem] px-4 py-6 text-xs leading-relaxed text-ink-2 md:px-6 lg:px-10">
          All firearms ship to a federally licensed dealer (FFL) for transfer and background
          check. You must be {site.minimumAge} or older to buy handguns and handgun ammunition.
          Some products cannot ship to certain states. Know your local laws.
          {site.preview && (
            <strong className="mt-2 block font-bold text-ink">
              Preview build: prices, ratings, review counts and shipping terms are placeholder data.
            </strong>
          )}
        </p>
      </div>
    </footer>
  );
}
