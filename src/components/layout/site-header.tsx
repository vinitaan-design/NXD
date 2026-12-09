import { Suspense } from "react";
import { Logo } from "./logo";
import { SiteNav } from "./site-nav";
import { HeaderAuth, HeaderAuthFallback, MenuLogin } from "./header-auth";

export function SiteHeader({ showNav = true }: { showNav?: boolean }) {
  return (
    <header className="hdr">
      <div className="wrap hdr-in" style={{ position: "relative" }}>
        <Logo />
        {showNav ? (
          <SiteNav>
            <Suspense fallback={null}>
              <MenuLogin />
            </Suspense>
          </SiteNav>
        ) : null}
        <div className="hdr-actions">
          <Suspense fallback={<HeaderAuthFallback />}>
            <HeaderAuth />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
