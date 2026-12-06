import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin" };

const nf = new Intl.NumberFormat("en-IN");

async function Kpis() {
  await requireAdmin();
  const supabase = await createClient();
  const [students, active, families, linked, review] = await Promise.all([
    supabase.from("students").select("id", { count: "exact", head: true }),
    supabase.from("students").select("id", { count: "exact", head: true }).in("status", ["active", "payment_pending"]),
    supabase.from("households").select("id", { count: "exact", head: true }),
    supabase.from("households").select("id", { count: "exact", head: true }).not("account_id", "is", null),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("needs_review", true),
  ]);
  if ([students, active, families, linked, review].some((r) => r.error)) {
    return <ErrorState title="School numbers didn't load">Refresh the page to try again.</ErrorState>;
  }
  const kpis = [
    { value: students.count ?? 0, label: `students · ${nf.format(active.count ?? 0)} active` },
    { value: families.count ?? 0, label: "families" },
    { value: linked.count ?? 0, label: "families with a portal login" },
    { value: review.count ?? 0, label: "students flagged for review" },
  ];
  return (
    <div className="grid g4">
      {kpis.map((k) => (
        <Card key={k.label} className="kpi">
          <b>{nf.format(k.value)}</b>
          <span>{k.label}</span>
        </Card>
      ))}
    </div>
  );
}

async function RecentSignups() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, created_at")
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) return <ErrorState title="Recent sign-ups didn't load" />;
  return (
    <Card className="stack">
      <h3>Recent sign-ups</h3>
      {data.length ? (
        <div className="list">
          {data.map((p) => (
            <div key={p.id} className="li">
              <div className="grow">
                <b className="small">{p.full_name ?? p.email ?? "New account"}</b>
                <div className="muted small">{p.email}</div>
              </div>
              <span className="muted small">
                {new Date(p.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                {p.role === "admin" ? " · admin" : ""}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">No one has signed up yet. New accounts show here.</p>
      )}
    </Card>
  );
}

export default function AdminHome() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <div className="eyebrow">Music Lessons by NXD</div>
          <h2 style={{ marginTop: 4 }}>School overview</h2>
        </div>
        <LinkButton href="/admin/access" variant="default">
          Manage admin access
        </LinkButton>
      </div>
      <Suspense fallback={<PaneSkeleton cards={4} />}>
        <Kpis />
      </Suspense>
      <div className="grid g2">
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <RecentSignups />
        </Suspense>
        <Card className="stack">
          <h3>Coming next</h3>
          <p className="muted small">
            Students and families, payments, plans and pricing, and the class schedule arrive in phase 3, so you can run the
            school from here.
          </p>
        </Card>
      </div>
    </>
  );
}
