import Link from "next/link";
import { cn } from "@/lib/utils";

export function AudienceTabs({ tab, subscribers }: { tab: "visitors" | "subscribers"; subscribers?: number }) {
  const tabs = [
    { id: "visitors", href: "/admin/audience", label: "Visitors" },
    { id: "subscribers", href: "/admin/audience/subscribers", label: `Subscribers${subscribers == null ? "" : ` (${subscribers})`}` },
  ];
  return (
    <nav aria-label="Audience" className="mb-8 flex gap-2">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={tab === t.id ? "page" : undefined}
          className={cn("inline-flex h-10 items-center rounded-lg px-4 text-sm font-bold", tab === t.id ? "bg-ink text-primary-foreground" : "bg-surface hover:bg-surface-2")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
