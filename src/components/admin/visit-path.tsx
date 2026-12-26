import Link from "next/link";
import { ArrowUpRight, Package } from "lucide-react";
import { formatDay, formatTime, money } from "@/lib/format";
import type { Visit } from "@/lib/data/audience";
import { Shot } from "@/components/admin/admin-ui";

const length = (v: Visit) => {
  const m = Math.round((Date.parse(v.end) - Date.parse(v.start)) / 60_000);
  return m < 1 ? "under a minute" : `${m} min`;
};

/** A visitor's path, visit by visit, with any order sitting where it was placed. */
export function VisitPath({ visits, numbered = false }: { visits: Visit[]; numbered?: boolean }) {
  if (!visits.length) return <p className="text-sm text-ink-2">No page views stored. Older ones may have been cleared.</p>;
  return (
    <ol className="space-y-4">
      {visits.map((visit, i) => (
        <li key={visit.start} className="rounded-lg bg-surface">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink/12 px-4 py-3 text-sm">
            {numbered && <strong>Visit {visits.length - i}</strong>}
            <span className="text-ink-2">{formatDay(visit.start)}, {formatTime(visit.start)}</span>
            <span className="rounded-[3px] border border-ink px-1.5 py-0.5 text-xs font-bold">
              {visit.source === "direct" ? "Direct" : `From ${visit.source}`}
            </span>
            <span className="ml-auto text-xs text-ink-2 tabular-nums">
              {visit.views} page{visit.views === 1 ? "" : "s"} · {length(visit)}
            </span>
          </div>
          <ol className="px-4 py-2">
            {visit.steps.map((step, j) => (
              <li key={`${step.at}-${j}`} className="flex items-center gap-3 py-1.5 text-sm">
                <span className="w-16 shrink-0 text-right text-xs text-ink-2 tabular-nums">{formatTime(step.at)}</span>
                {step.type === "order" ? (
                  <Link href={`/admin/orders/${step.id}`} className="inline-flex items-center gap-2 rounded-lg bg-ink px-3 py-1.5 font-bold text-primary-foreground hover:bg-ink-2">
                    <Package className="size-4" /> Placed order #{step.id} · {money(step.total)}
                  </Link>
                ) : (
                  <>
                    {step.page.image && <Shot image={step.page.image} size={32} />}
                    <span className="min-w-0 flex-1 truncate font-semibold">{step.page.label}</span>
                    {!step.page.path.startsWith("/orders/") && (
                      <a href={step.page.path} target="_blank" rel="noreferrer" aria-label={`Open ${step.page.label}`} className="shrink-0 text-ink-2 hover:text-ink">
                        <ArrowUpRight className="size-4" />
                      </a>
                    )}
                  </>
                )}
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}
