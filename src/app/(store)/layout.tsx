import { Suspense } from "react";
import { AgeGate, Splash } from "@/components/boot";
import { DesktopNav, NavLinks, NavLinksFallback } from "@/components/desktop-nav";
import { TabBar, TabBarFallback } from "@/components/tab-bar";
import { SiteFooter } from "@/components/site-footer";
import { SupportChat } from "@/components/support-chat";
import { VisitTracker } from "@/components/analytics/visit-tracker";
import { FirearmsSync } from "@/components/firearms-sync";
import { getSettings } from "@/lib/data/settings";

/** The visit tracker, mounted only while recording is on (Admin → Audience). Cached settings: no request. */
async function Tracking() {
  const { analytics } = await getSettings();
  return analytics.enabled ? <VisitTracker /> : null;
}

/** The firearm-orders switch, read from the cached settings (refreshed when the admin saves). */
async function FirearmsSetting() {
  const { firearms } = await getSettings();
  return <FirearmsSync online={firearms.online} />;
}

/** Storefront chrome: splash, age gate, nav, footer and the phone tab bar. */
export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="pb-tabbar">
      <Splash />
      <AgeGate />
      <DesktopNav
        links={
          <Suspense fallback={<NavLinksFallback />}>
            <NavLinks />
          </Suspense>
        }
      />
      <main id="main">{children}</main>
      <SiteFooter />
      <Suspense fallback={null}>
        <FirearmsSetting />
      </Suspense>
      <Suspense fallback={null}>
        <Tracking />
      </Suspense>
      <Suspense fallback={null}>
        <SupportChat />
      </Suspense>
      <Suspense fallback={<TabBarFallback />}>
        <TabBar />
      </Suspense>
    </div>
  );
}
