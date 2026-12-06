import type { Metadata } from "next";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin" };

const nf = new Intl.NumberFormat("en-IN");
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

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

async function Attention() {
  await requireAdmin();
  const supabase = await createClient();
  const now = new Date();
  const week = new Date(now.getTime() + 7 * 864e5).toISOString();
  const [open, unmarked, requests, upcoming, noSlot] = await Promise.all([
    supabase.from("invoices").select("amount_inr, discount_inr, payment_allocations(amount_inr)").in("status", ["open", "partially_paid"]),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("starts_at", now.toISOString()),
    supabase.from("reschedule_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("status", "scheduled").gte("starts_at", now.toISOString()).lt("starts_at", week),
    supabase.from("students").select("id, student_slots(id)").eq("status", "active"),
  ]);
  if (open.error || unmarked.error || requests.error || upcoming.error) {
    return <ErrorState title="To-dos didn't load">Refresh the page to try again.</ErrorState>;
  }
  const due = open.data.reduce(
    (sum, i) => sum + Math.max(0, i.amount_inr - i.discount_inr - i.payment_allocations.reduce((s, a) => s + a.amount_inr, 0)),
    0,
  );
  const withoutSlot = (noSlot.data ?? []).filter((s) => s.student_slots.length === 0).length;
  const items = [
    { n: open.data.length, text: `invoice${open.data.length === 1 ? "" : "s"} waiting for payment (${inr.format(Math.round(due))})`, href: "/admin/payments" },
    { n: unmarked.count ?? 0, text: "past classes to mark", href: "/admin/schedule" },
    { n: requests.count ?? 0, text: "reschedule requests", href: "/admin/schedule" },
    { n: withoutSlot, text: "active students without a weekly slot", href: "/admin/students" },
  ];
  return (
    <Card className="stack">
      <div className="row between">
        <h3>Needs attention</h3>
        <span className="muted small">{upcoming.count ?? 0} classes in the next 7 days</span>
      </div>
      <div className="list">
        {items.map((item) => (
          <div key={item.text} className="li">
            <span>
              <b className="mono">{nf.format(item.n)}</b> {item.text}
            </span>
            {item.n ? (
              <LinkButton href={item.href} size="sm">
                Open
              </LinkButton>
            ) : (
              <span className="muted small">All clear</span>
            )}
          </div>
        ))}
      </div>
    </Card>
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
        <div className="row" style={{ gap: 8 }}>
          <LinkButton href="/admin/access" variant="default">
            Manage admin access
          </LinkButton>
          <LinkButton href="/admin/schedule" variant="primary">
            Open schedule
          </LinkButton>
        </div>
      </div>
      <Suspense fallback={<PaneSkeleton cards={4} />}>
        <Kpis />
      </Suspense>
      <div className="grid g2">
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <RecentSignups />
        </Suspense>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <Attention />
        </Suspense>
      </div>
    </>
  );
}
