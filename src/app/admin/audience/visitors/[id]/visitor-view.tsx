"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { formatDayTime } from "@/lib/format";
import type { VisitorDetail } from "@/lib/data/audience";
import { adminRequest, useAdmin } from "@/components/admin/use-admin";
import { AdminTitle, Loading, Notice, Section } from "@/components/admin/admin-ui";
import { VisitPath } from "@/components/admin/visit-path";
import { Button } from "@/components/ui/button";

/** /admin/audience/visitors/:id — GET + DELETE /api/admin/audience/visitors/:id */
export function VisitorView({ id }: { id: string }) {
  const router = useRouter();
  const url = `/api/admin/audience/visitors/${encodeURIComponent(id)}`;
  const { data, error, loading } = useAdmin<{ visitor: VisitorDetail }>(url);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (loading || !data) return <Loading />;
  const v = data.visitor;

  const forget = async () => {
    if (!window.confirm(`Forget visitor ${v.code}? Their browsing path is deleted. Any orders stay, without the link to this browser.`)) return;
    try {
      await adminRequest(url, "DELETE");
      toast.success("Visitor forgotten");
      router.push("/admin/audience");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const facts = [
    ["First seen", formatDayTime(v.firstSeen)],
    ["Last seen", formatDayTime(v.lastSeen)],
    ["Came from", v.source === "direct" ? "Direct / unknown" : v.source],
    ["Landed on", v.landing?.label ?? "—"],
    ["Pages opened", v.views.toLocaleString("en-US")],
    ["Visits", `${v.visits.length}${v.capped ? "+" : ""}`],
    ["Location", v.place || "—"],
    ["Device", v.device],
  ];

  return (
    <>
      <Link href="/admin/audience" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold hover:underline">
        <ArrowLeft className="size-4" /> Audience
      </Link>
      <AdminTitle title={v.code} meta={`${v.email ?? "Anonymous"}${v.buyer ? " · Buyer" : ""}`} />
      <div className="grid gap-10 lg:grid-cols-12">
        <Section title="Path, newest visit first (UTC)" className="min-w-0 lg:col-span-8">
          <VisitPath visits={v.visits} numbered />
          {v.capped && <p className="mt-3 text-xs text-ink-2">Showing the 500 most recent page views.</p>}
        </Section>
        <Section title="Summary" className="lg:col-span-4">
          <dl className="divide-y divide-ink/12 text-sm">
            {facts.map(([k, value]) => (
              <div key={k} className="flex justify-between gap-4 py-2.5">
                <dt className="text-ink-2">{k}</dt>
                <dd className="text-right font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs leading-relaxed text-ink-2">
            {v.email
              ? "Linked because this person typed that email at checkout or in the sign-up form. Their orders show it in full."
              : "The cookie is random. A visitor gets an email here only by typing one at checkout or in the sign-up form."}
          </p>
          <Button type="button" variant="outline" className="mt-4" onClick={forget}>Forget this visitor</Button>
        </Section>
      </div>
    </>
  );
}
