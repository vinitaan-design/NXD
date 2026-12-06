import type { Metadata } from "next";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { AddAdminForm } from "@/components/admin/add-admin-form";
import { RemoveAdminButton } from "@/components/admin/remove-admin-button";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin access" };

async function AllowList() {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("admin_allowlist")
    .select("email, note, created_at")
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) return <ErrorState title="The admin list didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) {
    return (
      <EmptyState title="No admins yet">
        <p>Add the first email below. Anyone on this list becomes an admin when they sign in.</p>
      </EmptyState>
    );
  }
  const me = viewer.email?.toLowerCase();
  return (
    <Card>
      <div className="list">
        {data.map((row) => (
          <div key={row.email} className="li">
            <div className="grow">
              <b>{row.email}</b>
              <div className="muted small">
                {row.note ? `${row.note} · ` : ""}added {new Date(row.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </div>
            </div>
            {row.email.toLowerCase() === me ? <Chip tone="brand">You</Chip> : <RemoveAdminButton email={row.email} />}
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function AdminAccessPage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Admin access</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Only these emails can open admin. Everyone else who signs up is a student.
          </p>
        </div>
      </div>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <AllowList />
      </Suspense>
      <Card className="stack">
        <h3>Add an admin</h3>
        <AddAdminForm />
      </Card>
    </>
  );
}
