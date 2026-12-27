import type { Metadata } from "next";
import Link from "next/link";
import { getSettings } from "@/lib/data/settings";
import { RETURN_DAYS } from "@/lib/returns";
import { PageBar } from "@/components/page-bar";
import { PageTitle } from "@/components/page-title";
import { JsonLd } from "@/components/json-ld";
import { breadcrumbLd, shareCard } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Returns & Refunds",
  description: `Return unused triggers, parts and accessories free within ${RETURN_DAYS} days. Handguns and ammunition are final sale unless wrong, damaged or defective.`,
  alternates: { canonical: "/returns" },
  openGraph: { images: shareCard, url: "/returns" },
};

const rule = "border-t-[3px] border-ink pt-4";
const h2 = "text-[1.5rem] leading-none font-black tracking-[-0.03em] md:text-[2rem]";
const copy = "mt-5 max-w-2xl space-y-3 text-[0.9375rem] leading-relaxed text-ink-2";

/** /returns — what can come back, how, and how refunds are paid. */
export default async function ReturnsPage() {
  const { store } = await getSettings();
  const mail = (
    <a href={`mailto:${store.supportEmail}`} className="font-semibold text-ink underline underline-offset-2">
      {store.supportEmail}
    </a>
  );
  return (
    <>
      <PageBar title="Returns" />
      <div className="mx-auto max-w-[90rem] px-4 md:px-6 lg:px-10">
        <PageTitle
          title="Returns"
          meta={<span className="block max-w-xl">{RETURN_DAYS} days on unused parts, and we pay the return shipping. Handguns and ammunition are final sale.</span>}
        />

        <div className="max-w-4xl space-y-14">
          <section aria-labelledby="what" className={rule}>
            <h2 id="what" className={h2}>What you can return</h2>
            <dl className="mt-6 max-w-2xl divide-y divide-ink/15 text-[0.9375rem] leading-relaxed">
              {[
                ["Triggers, parts and accessories", `Return within ${RETURN_DAYS} days of delivery, unused and in the original packaging`],
                ["Handguns and other firearms", "Final sale"],
                ["Ammunition", "Final sale"],
              ].map(([item, terms]) => (
                <div key={item} className="grid gap-x-6 py-3 sm:grid-cols-2">
                  <dt className="font-bold">{item}</dt>
                  <dd className="text-ink-2">{terms}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="wrong" className={rule}>
            <h2 id="wrong" className={h2}>Wrong, damaged or defective</h2>
            <div className={copy}>
              <p>
                This covers every item, including handguns and ammunition. Email {mail} with your order number and
                photos, and we&apos;ll replace the item or refund it. You don&apos;t pay any shipping.
              </p>
              <p>
                <strong className="text-ink">Handguns:</strong> inspect yours at the dealer before you complete the
                transfer. If something is wrong, don&apos;t accept it. Ask the dealer to hold it and contact us.
              </p>
            </div>
          </section>

          <section aria-labelledby="how" className={rule}>
            <h2 id="how" className={h2}>How to return an item</h2>
            <ol className={`${copy} list-decimal pl-5`}>
              <li>Email {mail} within {RETURN_DAYS} days of delivery with your order number and the item.</li>
              <li>We&apos;ll send you a prepaid label and the return address. Please wait for these before you ship anything.</li>
              <li>Pack the item in its original packaging and send it back with the label.</li>
            </ol>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-ink-2">
              Never mail a firearm or ammunition back yourself. Contact us first and we&apos;ll arrange it.
            </p>
          </section>

          <section aria-labelledby="refunds" className={rule}>
            <h2 id="refunds" className={h2}>Refunds</h2>
            <div className={copy}>
              <p>
                Once we&apos;ve received and checked the return, we refund the U.S. dollar price you paid for the item. There is
                no restocking fee.
              </p>
              <p>
                Refunds go out in the coin you paid with, Bitcoin or Ethereum, at the exchange rate on the day we send
                it. The amount of coin can be more or less than you sent; the dollar value is the same. We&apos;ll ask
                you by email for a wallet address. We never ask for your recovery phrase or private keys.
              </p>
            </div>
          </section>

          <p className="text-sm text-ink-2">
            See also{" "}
            <Link href="/shipping" className="font-semibold text-ink underline underline-offset-2">Shipping &amp; delivery</Link>.
          </p>
        </div>
      </div>
      <JsonLd
        data={[
          breadcrumbLd([
            { name: "Home", path: "/" },
            { name: "Returns & refunds", path: "/returns" },
          ]),
        ]}
      />
    </>
  );
}
