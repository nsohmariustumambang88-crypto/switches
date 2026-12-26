"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { MessageSquareText, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const BASE_URL = "https://app.chatwoot.com";
// Public inbox id: Chatwoot sends it to every visitor's browser.
const WEBSITE_TOKEN = "hNPeywWP51N5qCfsmSzHADDE";

declare global {
  interface Window {
    chatwootSettings?: Record<string, unknown>;
    chatwootSDK?: { run: (o: { websiteToken: string; baseUrl: string }) => void };
    $chatwoot?: { hasLoaded: boolean; isOpen: boolean; toggle: (state?: "open" | "close") => void };
  }
}

/** Loads Chatwoot once. Its own bubble is off; our button opens the panel. */
function loadChatwoot(onError: () => void) {
  if (window.$chatwoot || document.getElementById("chatwoot-sdk")) return;
  window.chatwootSettings = { position: "right", type: "standard", hideMessageBubble: true };
  const script = document.createElement("script");
  script.id = "chatwoot-sdk";
  script.src = `${BASE_URL}/packs/js/sdk.js`;
  script.async = true;
  script.onload = () => window.chatwootSDK?.run({ websiteToken: WEBSITE_TOKEN, baseUrl: BASE_URL });
  script.onerror = () => {
    script.remove(); // so the next press tries again
    onError();
  };
  document.body.appendChild(script);
}

/** Phone offset: clear the tab bar, the listing's Filter/Sort pair, or a page's own action bar. */
function phoneOffset(pathname: string | null) {
  if (pathname?.startsWith("/shop/")) return "bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+4.5rem)]";
  if (pathname && ["/product/", "/cart", "/checkout"].some((p) => pathname.startsWith(p)))
    return "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]";
  if (pathname?.startsWith("/welcome")) return "bottom-[calc(1rem+env(safe-area-inset-bottom))]";
  return "bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.75rem)]";
}

/**
 * Floating "Chat" button for the storefront, backed by Chatwoot. The SDK loads
 * on the first press, or straight away for someone who already has a
 * conversation so replies still reach them. Panel styles are in globals.css.
 */
export function SupportChat() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const wantOpen = useRef(false);

  const failed = useCallback(() => {
    if (wantOpen.current) toast.error("Chat didn’t load", { description: "Check your connection or ad blocker and try again." });
    wantOpen.current = false;
    setLoading(false);
  }, []);

  useEffect(() => {
    const ready = () => {
      setLoading(false);
      if (wantOpen.current) window.$chatwoot?.toggle("open");
      wantOpen.current = false;
    };
    const opened = () => setOpen(true);
    const closed = () => setOpen(false);
    window.addEventListener("chatwoot:ready", ready);
    window.addEventListener("chatwoot:error", failed);
    window.addEventListener("chatwoot:opened", opened);
    window.addEventListener("chatwoot:closed", closed);
    if (document.cookie.includes("cw_conversation=")) loadChatwoot(failed);
    return () => {
      window.removeEventListener("chatwoot:ready", ready);
      window.removeEventListener("chatwoot:error", failed);
      window.removeEventListener("chatwoot:opened", opened);
      window.removeEventListener("chatwoot:closed", closed);
      // Leaving the storefront (e.g. into /admin): don't leave the panel behind.
      if (window.$chatwoot?.isOpen) window.$chatwoot.toggle("close");
    };
  }, [failed]);

  const press = () => {
    if (window.$chatwoot?.hasLoaded) {
      window.$chatwoot.toggle(open ? "close" : "open");
      return;
    }
    wantOpen.current = true;
    setLoading(true);
    loadChatwoot(failed);
  };

  const Icon = open ? X : MessageSquareText;
  return (
    <button
      type="button"
      onClick={press}
      aria-expanded={open}
      aria-busy={loading}
      aria-label={open ? "Close support chat" : "Chat with support"}
      className={cn(
        "fixed right-4 z-30 inline-flex size-12 cursor-pointer items-center justify-center gap-2 rounded-lg bg-ink text-sm font-bold text-primary-foreground",
        "shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)] transition-[background-color,transform] duration-200 ease-out hover:bg-ink-2 active:translate-y-px",
        "md:right-6 md:bottom-6 md:w-auto md:px-5",
        phoneOffset(pathname)
      )}
    >
      <Icon className={cn("size-5", loading && "animate-pulse")} />
      <span className="hidden md:inline">{loading ? "Opening…" : open ? "Close" : "Chat with us"}</span>
    </button>
  );
}
