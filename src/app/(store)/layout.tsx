import { Suspense } from "react";
import { AgeGate, Splash } from "@/components/boot";
import { DesktopNav, NavLinks, NavLinksFallback } from "@/components/desktop-nav";
import { TabBar, TabBarFallback } from "@/components/tab-bar";
import { SiteFooter } from "@/components/site-footer";
import { SupportChat } from "@/components/support-chat";
import { FirearmsSync } from "@/components/firearms-sync";
import { getSettings } from "@/lib/data/settings";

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
        <SupportChat />
      </Suspense>
      <Suspense fallback={<TabBarFallback />}>
        <TabBar />
      </Suspense>
    </div>
  );
}
