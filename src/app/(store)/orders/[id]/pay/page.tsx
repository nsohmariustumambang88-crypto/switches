import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackSkeleton } from "@/components/skeletons";
import { PayView } from "./pay-view";

export async function generateMetadata({ params }: PageProps<"/orders/[id]/pay">): Promise<Metadata> {
  const { id } = await params;
  return { title: `Pay for order #${id}`, robots: { index: false, follow: false } };
}

/** The crypto payment page: amount, one-time address and live status for one order. */
export default function PayPage({ params }: PageProps<"/orders/[id]/pay">) {
  return (
    <Suspense fallback={<TrackSkeleton />}>
      {params.then(({ id }) => (
        <PayView id={id.toUpperCase()} />
      ))}
    </Suspense>
  );
}
