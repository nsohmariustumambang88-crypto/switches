"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { MessageSquare, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { site } from "@/config/site";

/*
 * Live chat through Chatwoot, set up the same way as the MrsAnabolics store.
 *
 * The button is ours (`hideMessageBubble`). Chatwoot's script loads only when the
 * button or the card's Reply is pressed, or on page load for a browser that has
 * chatted before, so replies reach a returning visitor.
 *
 * The message card rises above the button, with a "1" on the button:
 * - 25 seconds into the visit, or halfway down a product page; on the payment
 *   page after two minutes, and only while the order is unpaid;
 * - once a visit; closed with X it stays away three days; never for a browser
 *   that has chatted;
 * - never over a dialog, sheet or the splash, nor while a field has focus.
 * It never opens the chat by itself and speaks as the store, not as a person.
 */
const BASE_URL = "https://app.chatwoot.com";
// Public inbox id: Chatwoot sends it to every visitor's browser.
const WEBSITE_TOKEN = "hNPeywWP51N5qCfsmSzHADDE";

const CARD_AFTER_MS = 25_000;
const PAY_CARD_AFTER_MS = 120_000;
/** After a dialog or sheet closes, the card waits this long. */
const AFTER_OVERLAY_MS = 10_000;
const QUIET_MS = 3 * 24 * 60 * 60 * 1000;
const VISIT_START_KEY = "chat-visit-start"; // session: the 25 seconds carry across pages
const CARD_SHOWN_KEY = "chat-card-shown"; // session
const CARD_CLOSED_KEY = "chat-card-closed"; // local: when X was last pressed (ms)

const CARD_TEXT = "Questions about a product, an order, payment or delivery? Message us.";
const PAYING_TEXT = "Need help paying with Bitcoin or Ethereum? We’ll walk you through it.";

declare global {
  interface Window {
    chatwootSettings?: Record<string, unknown>;
    chatwootSDK?: { run: (o: { websiteToken: string; baseUrl: string }) => void };
    $chatwoot?: { hasLoaded: boolean; isOpen: boolean; toggle: (state?: "open" | "close") => void };
  }
}

type Store = "localStorage" | "sessionStorage";
function read(store: Store, key: string) {
  try {
    return window[store].getItem(key);
  } catch {
    return null;
  }
}
function write(store: Store, key: string, value: string) {
  try {
    window[store].setItem(key, value);
  } catch {}
}

const hasChatted = () => /(?:^|;\s*)cw_conversation=/.test(document.cookie);

function cardAllowed() {
  if (hasChatted() || window.$chatwoot?.isOpen || read("sessionStorage", CARD_SHOWN_KEY)) return false;
  const closedAt = Number(read("localStorage", CARD_CLOSED_KEY));
  return !(closedAt && Date.now() - closedAt < QUIET_MS);
}

/** The splash, age gate, menu or a filter sheet is open, or the visitor is typing. */
function somethingInTheWay() {
  if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return true;
  const splash = document.querySelector("[data-splash-root]");
  if (splash && getComputedStyle(splash).display !== "none") return true;
  const el = document.activeElement;
  return el instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);
}

const isPayPage = (p: string) => /^\/orders\/[^/]+\/pay/.test(p);

/** Phone offset: clear the tab bar, the listing's Filter/Sort pair, or a page's own action bar. */
function phoneOffset(pathname: string) {
  if (pathname.startsWith("/shop/")) return "bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+4.5rem)]";
  if (["/product/", "/cart", "/checkout"].some((p) => pathname.startsWith(p)))
    return "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]";
  if (pathname.startsWith("/welcome")) return "bottom-[calc(0.75rem+env(safe-area-inset-bottom))]";
  return "bottom-[calc(var(--tabbar-h)+env(safe-area-inset-bottom)+0.75rem)]";
}

export function SupportChat() {
  const pathname = usePathname();
  const [loading, setLoading] = useState(false);
  const [unread, setUnread] = useState(false);
  const [cardOpen, setCardOpen] = useState(false);
  const wantOpen = useRef(false);

  const failed = useCallback(() => {
    if (wantOpen.current) toast.error("Chat didn’t load", { description: "Check your connection or ad blocker and try again." });
    wantOpen.current = false;
    setLoading(false);
  }, []);

  const load = useCallback(() => {
    if (window.$chatwoot || document.getElementById("chatwoot-sdk")) return;
    window.chatwootSettings = {
      hideMessageBubble: true,
      position: "right",
      locale: "en",
      type: "standard",
      darkMode: "light",
    };
    const script = document.createElement("script");
    script.id = "chatwoot-sdk";
    script.src = `${BASE_URL}/packs/js/sdk.js`;
    script.async = true;
    script.onload = () => window.chatwootSDK?.run({ websiteToken: WEBSITE_TOKEN, baseUrl: BASE_URL });
    script.onerror = () => {
      script.remove(); // so the next press tries again
      failed();
    };
    document.body.appendChild(script);
  }, [failed]);

  useEffect(() => {
    const onReady = () => {
      setLoading(false);
      if (wantOpen.current) window.$chatwoot?.toggle("open");
      wantOpen.current = false;
    };
    // A reply while the window is closed: a badge on the button until it is opened.
    const onMessage = () => {
      if (!window.$chatwoot?.isOpen) setUnread(true);
    };
    const onOpened = () => {
      setUnread(false);
      setCardOpen(false);
    };
    window.addEventListener("chatwoot:ready", onReady);
    window.addEventListener("chatwoot:error", failed);
    window.addEventListener("chatwoot:on-message", onMessage);
    window.addEventListener("chatwoot:opened", onOpened);
    if (hasChatted()) load();
    return () => {
      window.removeEventListener("chatwoot:ready", onReady);
      window.removeEventListener("chatwoot:error", failed);
      window.removeEventListener("chatwoot:on-message", onMessage);
      window.removeEventListener("chatwoot:opened", onOpened);
      // Leaving the storefront (e.g. into /admin): don't leave the window behind.
      if (window.$chatwoot?.isOpen) window.$chatwoot.toggle("close");
    };
  }, [failed, load]);

  // When the message card shows. The count runs from the start of the visit, across pages.
  useEffect(() => {
    if (!cardAllowed()) return;
    const payPage = isPayPage(pathname);
    const visitStart = Number(read("sessionStorage", VISIT_START_KEY)) || Date.now();
    write("sessionStorage", VISIT_START_KEY, String(visitStart));
    const due = payPage ? Date.now() + PAY_CARD_AFTER_MS : visitStart + CARD_AFTER_MS;

    let timer: number | undefined;
    let done = false;
    let blockedAt = 0;
    const later = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(tryShow, Math.max(0, ms));
    };
    const tryShow = () => {
      if (done) return;
      if (!cardAllowed() || (payPage && !document.querySelector("[data-payment-open]"))) {
        done = true;
        return;
      }
      const now = Date.now();
      if (somethingInTheWay()) {
        blockedAt = now;
        later(3000);
        return;
      }
      if (blockedAt && now - blockedAt < AFTER_OVERLAY_MS) {
        later(blockedAt + AFTER_OVERLAY_MS - now);
        return;
      }
      done = true;
      write("sessionStorage", CARD_SHOWN_KEY, "1");
      setCardOpen(true);
    };
    later(due - Date.now());

    // A product page read halfway down is interest too.
    const onScroll = () => {
      if (window.scrollY + window.innerHeight < document.documentElement.scrollHeight * 0.5) return;
      window.removeEventListener("scroll", onScroll);
      tryShow();
    };
    if (pathname.startsWith("/product/")) window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [pathname]);

  const press = () => {
    setUnread(false);
    setCardOpen(false);
    if (window.$chatwoot?.hasLoaded) {
      window.$chatwoot.toggle();
      return;
    }
    wantOpen.current = true;
    setLoading(true);
    load();
  };

  const closeCard = () => {
    setCardOpen(false);
    write("localStorage", CARD_CLOSED_KEY, String(Date.now()));
  };

  const message = pathname.startsWith("/checkout") || isPayPage(pathname) ? PAYING_TEXT : CARD_TEXT;

  return (
    <div className={cn("fixed right-3 z-30 md:right-6 md:bottom-6", phoneOffset(pathname))}>
      <div aria-live="polite">
        {cardOpen && (
          <div
            data-chat-card
            className="absolute right-0 bottom-full mb-3 w-[min(20rem,calc(100vw-1.5rem))] animate-in duration-300 fade-in-0 slide-in-from-bottom-2"
            onKeyDown={(e) => {
              if (e.key === "Escape") closeCard();
            }}
          >
            <div className="relative rounded-lg border border-line bg-surface-2 p-4 shadow-[0_18px_44px_-20px_rgba(0,0,0,0.5)]">
              <div className="flex items-start gap-3">
                <Image src="/brand/boreline-mark.svg" alt="" width={36} height={36} unoptimized className="mt-0.5 h-auto w-9 shrink-0" />
                {/* The text opens the chat too; Reply is the keyboard's way in, so this one is not. */}
                <button type="button" tabIndex={-1} onClick={press} className="min-w-0 flex-1 cursor-pointer text-left">
                  <span className="block text-sm font-extrabold">{site.name}</span>
                  <span className="mt-1 block text-sm leading-snug text-ink-2">{message}</span>
                </button>
                <button
                  type="button"
                  onClick={closeCard}
                  aria-label="Close message"
                  className="-mt-2 -mr-2 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-ink-2 transition-colors hover:text-ink"
                >
                  <X className="size-4" strokeWidth={1.75} />
                </button>
              </div>
              <button
                type="button"
                onClick={press}
                className="mt-3 flex h-10 w-full cursor-pointer items-center justify-center rounded-lg bg-ink text-sm font-bold text-primary-foreground transition-colors hover:bg-ink-2"
              >
                Reply
              </button>
              {/* The tail, pointing at the button's centre. */}
              <span
                aria-hidden="true"
                className="absolute right-[15px] -bottom-[7px] size-3 rotate-45 border-r border-b border-line bg-surface-2 md:right-[21px]"
              />
            </div>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={press}
        aria-label="Chat with us"
        title="Chat with us"
        aria-busy={loading}
        className="relative flex size-11 cursor-pointer items-center justify-center rounded-full bg-ink text-primary-foreground shadow-lg transition-colors hover:bg-ink-2 md:size-14"
      >
        <MessageSquare className={cn("size-5 md:size-6", loading && "opacity-60")} strokeWidth={1.5} />
        {(unread || cardOpen) && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-ground bg-danger px-1 text-[0.6875rem] leading-none font-bold text-white">
            1<span className="sr-only"> new message</span>
          </span>
        )}
      </button>
    </div>
  );
}
