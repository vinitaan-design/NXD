import { Suspense } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import { AppRail } from "@/components/layout/app-rail";
import { ShellSkeleton } from "@/components/layout/shell-skeleton";
import { firstName } from "@/lib/auth/access";
import { requireStudent } from "@/lib/auth/dal";
import { PORTAL_NAV } from "@/lib/navigation";

async function PortalFrame({ children }: { children: React.ReactNode }) {
  const viewer = await requireStudent();
  const locked = viewer.tier === "free" ? PORTAL_NAV.filter((i) => i.paidOnly).map((i) => i.key) : [];
  return (
    <>
      <AppRail
        label="Portal sections"
        title={firstName(viewer)}
        subtitle={viewer.tier === "paid" ? "Paid plan" : "Free plan"}
        items={PORTAL_NAV}
        lockedKeys={locked}
      />
      <div className="pane">{children}</div>
    </>
  );
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader showNav={false} />
      <main id="main" className="wrap shell">
        <Suspense fallback={<ShellSkeleton />}>
          <PortalFrame>{children}</PortalFrame>
        </Suspense>
      </main>
    </>
  );
}
