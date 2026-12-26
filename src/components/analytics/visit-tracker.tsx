"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { BOT_UA } from "@/lib/analytics/bots";

/*
 * Page views for Admin → Audience, shaped to use as few Vercel function calls as
 * possible. The first page of a tab session goes at once (its reply sets the
 * visitor cookie). Every page after that waits and goes in one batch when the tab
 * is hidden or closed, or once ten are waiting: a ten-page visit costs two calls.
 * Robots send nothing.
 *
 * Views carry how long ago they happened, so a wrong phone clock doesn't matter.
 * Only the first page of a page load carries document.referrer.
 */
type View = { path: string; at: number; referrer: string | null };

const SEEN_KEY = "bl-seen"; // this tab already has the visitor cookie
const BATCH = 10;
let queue: View[] = [];
let firstInFlight = false;

const payload = (views: View[]) =>
  JSON.stringify({ views: views.map((v) => ({ path: v.path, ago: Date.now() - v.at, referrer: v.referrer })) });

function flush() {
  if (!queue.length) return;
  const data = payload(queue);
  queue = [];
  if (!navigator.sendBeacon?.("/api/track", data)) {
    void fetch("/api/track", { method: "POST", body: data, keepalive: true }).catch(() => {});
  }
}

function seen() {
  try {
    return sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function VisitTracker() {
  const pathname = usePathname();
  const last = useRef("");
  const firstOfPageLoad = useRef(true);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  useEffect(() => {
    if (!pathname || last.current === pathname || navigator.webdriver || BOT_UA.test(navigator.userAgent)) return;
    // In a timer, so React's development double-run doesn't count or swallow a view.
    const timer = window.setTimeout(() => {
      last.current = pathname;
      const view: View = { path: pathname, at: Date.now(), referrer: firstOfPageLoad.current ? document.referrer || null : null };
      firstOfPageLoad.current = false;
      if (seen() || firstInFlight) {
        queue.push(view);
        if (queue.length >= BATCH) flush();
        return;
      }
      firstInFlight = true;
      void fetch("/api/track", { method: "POST", body: payload([view]), keepalive: true })
        .then((r) => {
          if (r.ok) sessionStorage.setItem(SEEN_KEY, "1");
        })
        .catch(() => {})
        .finally(() => {
          firstInFlight = false;
        });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return null;
}
