import type { Metadata } from "next";
import Link from "next/link";
import { getProducts } from "@/lib/data/catalog";
import { getGuidesForCategory } from "@/lib/data/articles";
import { selfDefense9mm as page } from "@/lib/collections";
import { breadcrumbLd, itemListLd, shareCard } from "@/lib/seo";
import { PageBar } from "@/components/page-bar";
import { PageTitle } from "@/components/page-title";
import { ProductGrid } from "@/components/product-lists";
import { RelatedGuides } from "@/components/learn/learn-teaser";
import { JsonLd } from "@/components/json-ld";

export const metadata: Metadata = {
  title: page.metaTitle,
  description: page.metaDescription,
  alternates: { canonical: page.path },
  openGraph: { images: shareCard, url: page.path, title: page.metaTitle, description: page.metaDescription },
};

const link = "font-bold text-ink underline underline-offset-2";

/** Curated 9mm defensive-ammo page: the "9mm self defense ammo" search lands here. */
export default async function SelfDefense9mmPage() {
  const [ammo, guides] = await Promise.all([getProducts("ammunition"), getGuidesForCategory("ammunition", 3)]);
  const products = ammo.filter(page.matches);

  return (
    <>
      <PageBar title="" back="/shop/ammunition" />
      <div className="mx-auto max-w-[90rem] px-4 md:px-6 lg:px-10">
        <PageTitle
          title={page.name}
          meta={
            <>
              {products.length} {products.length === 1 ? "product" : "products"} · {page.blurb} ·{" "}
              <Link href="/shop/ammunition" className="font-semibold text-ink hover:underline">
                All ammunition
              </Link>
            </>
          }
        />
        {products.length > 0 ? (
          <ProductGrid products={products} />
        ) : (
          <p className="py-10 text-ink-2">
            No 9mm defensive loads are in stock right now.{" "}
            <Link href="/shop/ammunition" className={link}>
              Browse all ammunition
            </Link>
          </p>
        )}
      </div>

      <section aria-labelledby="about-sd" className="mx-auto mt-20 max-w-[90rem] px-4 md:mt-28 md:px-6 lg:px-10">
        <div className="grid gap-6 border-t-[3px] border-ink pt-5 md:grid-cols-12 md:gap-10">
          <h2 id="about-sd" className="text-[1.5rem] leading-none font-black tracking-[-0.03em] md:col-span-4 md:text-[2.25rem]">
            Choosing 9mm self-defense ammo
          </h2>
          <div className="space-y-4 text-[0.9375rem] leading-relaxed text-ink-2 md:col-span-7 md:col-start-6">
            <p>
              Self-defense ammunition uses a hollow-point bullet that opens up when it hits, so it slows down in the
              target instead of passing through. Full metal jacket (FMJ) range ammo keeps its shape, which is why it is
              cheaper and better kept for practice. Every load on this page is a 9mm hollow point or a similar
              defensive design.
            </p>
            <p>
              124-grain loads such as Federal HST and Speer Gold Dot are common police duty choices and a sensible
              place to start. Lighter 115-grain loads such as Hornady Critical Defense recoil a little less. Loads
              marked +P run at higher pressure, so check your pistol&apos;s manual before you use them.
            </p>
            <p>
              Before you carry a load, fire a box or two through your pistol to confirm it feeds and ejects reliably.
              Each listing shows the price per round, so bulk packs are easy to compare. Orders ship with an adult
              signature on delivery, you must be 21 or older to buy handgun ammunition, and some states and cities
              restrict hollow points, so check the law where you live.
            </p>
            <p>
              <Link href="/learn/ammo/hst-vs-gold-dot-9mm" className={link}>
                Compare Federal HST vs Speer Gold Dot
              </Link>{" "}
              or{" "}
              <Link href="/shop/ammunition" className={link}>
                shop all ammunition
              </Link>
              .
            </p>
          </div>
        </div>
      </section>

      <RelatedGuides articles={guides} title="Ammo guides" className="mt-16 md:mt-24" />

      <JsonLd
        data={[
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Ammunition", path: "/shop/ammunition" },
            { name: page.name, path: page.path },
          ]),
          itemListLd(products, page.name),
        ]}
      />
    </>
  );
}
