"use client";

import { toast } from "sonner";
import { formatDayTime } from "@/lib/format";
import type { SupportMessage } from "@/lib/data/support";
import { adminRequest, useAdmin } from "@/components/admin/use-admin";
import { AdminTitle, Loading, Notice } from "@/components/admin/admin-ui";
import { Button } from "@/components/ui/button";

const reach = { email: "Email", call: "Call", text: "Text" } as const;

/** /admin/messages — GET /api/admin/support, PATCH /api/admin/support/:id */
export default function MessagesAdmin() {
  const { data, error, loading, reload } = useAdmin<{ demo: boolean; messages: SupportMessage[] }>("/api/admin/support");
  const open = data?.messages.filter((m) => !m.handledAt).length ?? 0;

  const mark = async (m: SupportMessage, handled: boolean) => {
    try {
      await adminRequest(`/api/admin/support/${m.id}`, "PATCH", { handled });
      toast.success(handled ? `Marked ${m.name}’s message handled` : `Reopened ${m.name}’s message`);
      reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <>
      <AdminTitle title="Messages" meta={data && !data.demo ? `${open} open · ${data.messages.length} total` : undefined} />
      {error && <Notice tone="error">{error}</Notice>}
      {loading && !data && <Loading />}
      {data?.demo && <Notice>Messages from the checkout “Talk to support” form appear here once the database is connected.</Notice>}
      {data && !data.demo && data.messages.length === 0 && (
        <Notice>No messages yet. Buyers can write to you from the checkout screen.</Notice>
      )}
      {data && !data.demo && data.messages.length > 0 && (
        <ul className="divide-y divide-ink/12 border-t-2 border-ink">
          {data.messages.map((m) => (
            <li key={m.id} className={m.handledAt ? "py-5 opacity-60" : "py-5"}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {m.name}
                    {!m.handledAt && (
                      <span className="ml-2 inline-flex h-5 items-center rounded-[3px] bg-ink px-1.5 align-middle text-[0.625rem] font-bold text-primary-foreground uppercase">
                        Open
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-ink-2">
                    <a href={`mailto:${m.email}`} className="underline underline-offset-2">{m.email}</a>
                    {m.phone && (
                      <>
                        {" · "}
                        <a href={`tel:${m.phone.replace(/[^\d+]/g, "")}`} className="underline underline-offset-2">{m.phone}</a>
                      </>
                    )}
                    {" · "}Prefers <strong className="text-ink">{reach[m.contactBy]}</strong>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-ink-2">{formatDayTime(m.createdAt)}</span>
                  <Button type="button" size="sm" variant={m.handledAt ? "outline" : "default"} onClick={() => mark(m, !m.handledAt)}>
                    {m.handledAt ? "Reopen" : "Mark handled"}
                  </Button>
                </div>
              </div>
              <p className="mt-3 max-w-prose text-sm leading-relaxed whitespace-pre-line">{m.message}</p>
              {m.cart.length > 0 && (
                <p className="mt-2 text-xs text-ink-2">
                  <span className="label-caps">In cart</span> {m.cart.join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
