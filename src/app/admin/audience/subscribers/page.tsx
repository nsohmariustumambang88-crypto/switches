"use client";

import { Download } from "lucide-react";
import { formatDay } from "@/lib/format";
import type { Subscriber } from "@/lib/data/audience";
import { useAdmin } from "@/components/admin/use-admin";
import { AdminTitle, Loading, Notice } from "@/components/admin/admin-ui";
import { AudienceTabs } from "@/components/admin/audience-tabs";
import { buttonVariants } from "@/components/ui/button";

/** /admin/audience/subscribers — GET /api/admin/audience/subscribers */
export default function SubscribersAdmin() {
  const { data, error, loading } = useAdmin<{ demo: boolean; subscribers: Subscriber[] }>("/api/admin/audience/subscribers");
  return (
    <>
      <AdminTitle
        title="Audience"
        meta="People who left their email on the shipping page."
        actions={
          data?.subscribers.length ? (
            <a href="/api/admin/audience/subscribers?format=csv" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Download /> Export CSV
            </a>
          ) : undefined
        }
      />
      <AudienceTabs tab="subscribers" subscribers={data?.subscribers.length} />
      {error && <Notice tone="error">{error}</Notice>}
      {loading && !data && <Loading />}
      {data && !data.subscribers.length && <Notice>No subscribers yet.</Notice>}
      {!!data?.subscribers.length && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead>
              <tr className="border-b-2 border-ink">
                {["Email", "Country", "Source", "Joined"].map((h) => (
                  <th key={h} scope="col" className="py-2 pr-4 label-caps text-ink-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/12">
              {data.subscribers.map((s) => (
                <tr key={s.email}>
                  <td className="py-3 pr-4 font-semibold">{s.email}</td>
                  <td className="py-3 pr-4">{s.country || "—"}</td>
                  <td className="py-3 pr-4 capitalize">{s.source}</td>
                  <td className="py-3 text-ink-2">{formatDay(s.joined)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
