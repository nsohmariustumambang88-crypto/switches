"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { formatDayTime } from "@/lib/format";
import type { Audience, VisitorFilter } from "@/lib/data/audience";
import { adminRequest, useAdmin } from "@/components/admin/use-admin";
import { AdminTitle, Field, Figure, Loading, Notice, Section, Select, TextInput } from "@/components/admin/admin-ui";
import { AudienceTabs } from "@/components/admin/audience-tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";

const FILTERS: { id: VisitorFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "today", label: "Today" },
  { id: "returning", label: "Returning" },
  { id: "identified", label: "Identified" },
  { id: "buyers", label: "Buyers" },
];
const n = (v: number) => v.toLocaleString("en-US");

/** /admin/audience — GET, PUT and DELETE /api/admin/audience */
export default function AudienceAdmin() {
  const [filter, setFilter] = useState<VisitorFilter>("all");
  const [q, setQ] = useState("");
  const { data, error, loading, reload } = useAdmin<{ demo: boolean; audience: Audience | null }>(
    `/api/admin/audience?${new URLSearchParams({ filter, q })}`
  );
  const a = data?.audience;

  return (
    <>
      <AdminTitle title="Audience" meta="Who visits the store, where they come from and the path each one takes. Times are UTC." />
      <AudienceTabs tab="visitors" subscribers={a?.subscribers} />
      {error && <Notice tone="error">{error}</Notice>}
      {loading && !data && <Loading />}
      {data?.demo && <Notice>Visits appear here once the database is connected.</Notice>}
      {a && (
        <div className="space-y-10">
          {!a.recording.enabled && <Notice>Recording is off. Nothing new is being saved; what you see is history.</Notice>}

          <div className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
            <Figure label="Visitors today" value={n(a.counts.today)} />
            <Figure label="Last 7 days" value={n(a.counts.week)} />
            <Figure label="Last 30 days" value={n(a.counts.period)} sub={`${n(a.counts.newInPeriod)} new`} />
            <Figure label="Page views" value={n(a.counts.views)} sub="Last 30 days" />
          </div>

          <div className="grid gap-10 lg:grid-cols-3">
            <Section title="Shop funnel, last 30 days" className="lg:col-span-2">
              <Funnel steps={a.funnel} />
            </Section>
            <Section title="Recording">
              <Recording key={`${a.recording.enabled}-${a.recording.retentionDays}`} initial={a.recording} onChange={reload} />
            </Section>
            <Section title="Top pages">
              <Bars rows={a.topPages.map((p) => ({ ...p, sub: `${n(p.people)} ${p.people === 1 ? "person" : "people"}` }))} />
            </Section>
            <Section title="Where they come from"><Bars rows={a.sources} /></Section>
            <Section title="Where they are">
              <Bars rows={a.places} empty="No locations yet. They’re only available on the live site." />
              {a.devices.length > 0 && (
                <p className="mt-5 text-sm text-ink-2 capitalize">{a.devices.map((d) => `${d.label} ${n(d.n)}`).join(" · ")}</p>
              )}
            </Section>
          </div>

          <Section title="Visitors">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto" role="group" aria-label="Filter visitors">
                {FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={filter === f.id}
                    onClick={() => setFilter(f.id)}
                    className={cn("h-9 shrink-0 cursor-pointer rounded-lg px-3 text-sm font-bold", filter === f.id ? "bg-ink text-primary-foreground" : "bg-surface hover:bg-surface-2")}
                  >
                    {f.label} <span className="font-normal tabular-nums">{n(a.tabs[f.id])}</span>
                  </button>
                ))}
              </div>
              {/* Searches on submit, not per keystroke: one function call per search. */}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setQ(String(new FormData(e.currentTarget).get("q") ?? "").trim());
                }}
              >
                <TextInput name="q" type="search" defaultValue={q} aria-label="Search visitors" placeholder="Email, page, source, city" className="h-9 w-56" />
                <Button type="submit" size="sm" className="h-9">Search</Button>
              </form>
            </div>
            <Visitors rows={a.visitors} total={a.tabs.all} />
          </Section>
        </div>
      )}
    </>
  );
}

function Funnel({ steps }: { steps: Audience["funnel"] }) {
  const top = steps[0].n || 1;
  return (
    <ol className="space-y-4">
      {steps.map((s, i) => (
        <li key={s.label} className="text-sm">
          <div className="mb-1.5 flex items-baseline justify-between gap-3">
            <span className="font-semibold">{s.label}</span>
            <span className="tabular-nums">
              <strong className="text-lg">{n(s.n)}</strong>
              {i > 0 && steps[i - 1].n > 0 && <span className="ml-2 text-xs text-ink-2">{Math.round((s.n / steps[i - 1].n) * 100)}% of previous</span>}
            </span>
          </div>
          <Bar share={s.n / top} className="h-5" />
        </li>
      ))}
    </ol>
  );
}

function Bars({ rows, empty = "Nothing in the last 30 days." }: { rows: { label: string; n: number; sub?: string }[]; empty?: string }) {
  if (!rows.length) return <p className="text-sm text-ink-2">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.n));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="truncate font-semibold">{r.label}</span>
            <span className="shrink-0 tabular-nums">
              <strong>{n(r.n)}</strong>
              {r.sub && <span className="ml-1.5 text-xs text-ink-2">{r.sub}</span>}
            </span>
          </div>
          <Bar share={r.n / max} className="h-1.5" />
        </li>
      ))}
    </ul>
  );
}

const Bar = ({ share, className }: { share: number; className: string }) => (
  <span aria-hidden="true" className={cn("block overflow-hidden rounded-[2px] bg-surface", className)}>
    <span className="block h-full bg-ink" style={{ width: `${Math.min(share, 1) * 100}%` }} />
  </span>
);

function Recording({ initial, onChange }: { initial: Audience["recording"]; onChange: () => void }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const dirty = s.enabled !== initial.enabled || s.retentionDays !== initial.retentionDays;

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      toast.success(await work());
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      await adminRequest("/api/admin/audience", "PUT", s);
      return s.enabled ? "Saved. Recording visits." : "Saved. Recording is off.";
    });
  const purge = () => {
    if (!window.confirm(`Delete page views older than ${initial.retentionDays} days? Visitors and their counts stay. This can't be undone.`)) return;
    run(async () => {
      const r = await adminRequest<{ deleted: number }>("/api/admin/audience", "DELETE");
      return r.deleted ? `Deleted ${n(r.deleted)} old page views.` : "No page views are that old yet.";
    });
  };

  return (
    <div className="space-y-4">
      <label className="flex cursor-pointer items-center gap-3 text-[0.9375rem] font-medium">
        <Checkbox checked={s.enabled} onCheckedChange={(c) => setS((x) => ({ ...x, enabled: !!c }))} />
        Record visits
      </label>
      <Field label="Keep page-by-page paths for" htmlFor="aud-days">
        <Select
          id="aud-days"
          value={String(s.retentionDays)}
          onChange={(e) => setS((x) => ({ ...x, retentionDays: Number(e.target.value) }))}
          options={[...new Set([30, 60, 90, 180, 365, initial.retentionDays])].sort((x, y) => x - y).map((d) => ({ value: String(d), label: `${d} days` }))}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={!dirty || busy} onClick={save}>Save</Button>
        <Button type="button" variant="outline" disabled={busy} onClick={purge}>Clear older than {initial.retentionDays} days</Button>
      </div>
      <p className="text-xs leading-relaxed text-ink-2">
        No IP address is stored. A visitor is a random cookie, and your own visits aren’t counted while you’re signed in here.
      </p>
    </div>
  );
}

function Visitors({ rows, total }: { rows: Audience["visitors"]; total: number }) {
  if (!rows.length) {
    return <p className="rounded-lg bg-surface p-6 text-sm text-ink-2">{total ? "No visitors match. Try another filter or search." : "No visits recorded yet."}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[56rem] text-left text-sm">
        <thead>
          <tr className="border-b-2 border-ink">
            {["Visitor", "Landed on", "Last page", "Pages", "Source", "Location", "Last seen"].map((h) => (
              <th key={h} scope="col" className={cn("py-2 pr-4 label-caps text-ink-2", h === "Pages" && "text-right")}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/12">
          {rows.map((v) => (
            <tr key={v.id}>
              <td className="py-3 pr-4">
                <Link href={`/admin/audience/visitors/${v.id}`} prefetch={false} className="font-mono font-semibold underline underline-offset-2">{v.code}</Link>
                {v.buyer && <span className="ml-2 rounded-[3px] bg-ink px-1.5 py-0.5 text-[0.625rem] font-bold text-primary-foreground uppercase">Buyer</span>}
                <span className="block text-xs text-ink-2">{v.email ?? "Anonymous"} · {v.device}</span>
              </td>
              <td className="max-w-48 truncate py-3 pr-4">{v.landing?.label ?? "—"}</td>
              <td className="max-w-48 truncate py-3 pr-4 font-semibold">{v.last?.label ?? "—"}</td>
              <td className="py-3 pr-4 text-right font-semibold tabular-nums">{v.views}</td>
              <td className="py-3 pr-4 text-ink-2">{v.source === "direct" ? "Direct" : v.source}</td>
              <td className="py-3 pr-4 text-ink-2">{v.place || "—"}</td>
              <td className="py-3 whitespace-nowrap text-ink-2">{formatDayTime(v.lastSeen)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 200 && <p className="pt-3 text-xs text-ink-2">Showing the 200 most recent. Search or filter to find others.</p>}
    </div>
  );
}
