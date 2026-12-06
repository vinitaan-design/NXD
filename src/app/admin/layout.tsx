import { Suspense } from "react";
import { SiteHeader } from "@/components/layout/site-header";
import { AppRail } from "@/components/layout/app-rail";
import { ShellSkeleton } from "@/components/layout/shell-skeleton";
import { requireAdmin } from "@/lib/auth/dal";
import { ADMIN_NAV } from "@/lib/navigation";

async function AdminFrame({ children }: { children: React.ReactNode }) {
  const viewer = await requireAdmin();
  return (
    <>
      <AppRail label="Admin sections" title="School admin" subtitle={viewer.email ?? "Music Lessons by NXD"} items={ADMIN_NAV} />
      <div className="pane">{children}</div>
    </>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader showNav={false} />
      <main id="main" className="wrap shell">
        <Suspense fallback={<ShellSkeleton />}>
          <AdminFrame>{children}</AdminFrame>
        </Suspense>
      </main>
    </>
  );
}
