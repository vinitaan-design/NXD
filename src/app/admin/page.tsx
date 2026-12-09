import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireAdmin } from "@/lib/auth/dal";
import { setupSummary, SETUP_GAP_LABEL } from "@/lib/admin/setup";
import { NOTE_WINDOW_DAYS, studentsMissingNotes } from "@/lib/admin/teaching";
import { istDate } from "@/lib/admin/time";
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

const ENQUIRY_SOURCES = ["website_trial", "website_contact", "portal_trial", "portal_plan"] as const;
const SETUP_STATUSES = ["active", "payment_pending"] as const;
const CURRENT_SUBSCRIPTION = ["trialing", "active", "past_due", "paused"];

interface TodoItem {
  n: number;
  text: string;
  href: string;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

async function Attention() {
  await requireAdmin();
  const supabase = await createClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const week = new Date(now.getTime() + 7 * 864e5).toISOString();
  const noteSince = new Date(now.getTime() - NOTE_WINDOW_DAYS * 864e5).toISOString();
  const [open, unmarked, requests, upcoming, enquiries, reviews, practice, recent] = await Promise.all([
    supabase.from("invoices").select("amount_inr, discount_inr, reported_paid_at, payment_allocations(amount_inr)").in("status", ["open", "partially_paid"]),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("status", "scheduled").lt("starts_at", nowIso),
    supabase.from("reschedule_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("classes").select("id", { count: "exact", head: true }).eq("status", "scheduled").gte("starts_at", nowIso).lt("starts_at", week),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new").in("source", [...ENQUIRY_SOURCES]),
    supabase.from("testimonials").select("id", { count: "exact", head: true }).eq("is_published", false),
    supabase.from("homework").select("id", { count: "exact", head: true }).not("submitted_at", "is", null).is("reviewed_at", null),
    supabase
      .from("classes")
      .select("id, enrollments(status, students(id, full_name)), lesson_logs(student_id)")
      .gte("starts_at", noteSince)
      .lt("starts_at", nowIso)
      .neq("status", "cancelled_by_nxd")
      .neq("status", "cancelled_by_student")
      .limit(200),
  ]);
  if ([open, unmarked, requests, upcoming, enquiries, reviews, practice, recent].some((r) => r.error)) {
    return <ErrorState title="To-dos didn't load">Refresh the page to try again.</ErrorState>;
  }
  const unpaid = (open.data ?? []).map((i) => ({
    reported: i.reported_paid_at !== null,
    balance: Math.max(0, i.amount_inr - i.discount_inr - i.payment_allocations.reduce((s, a) => s + a.amount_inr, 0)),
  }));
  const reported = unpaid.filter((i) => i.reported).length;
  const waiting = unpaid.filter((i) => !i.reported);
  const due = waiting.reduce((sum, i) => sum + i.balance, 0);
  const notes = (recent.data ?? []).filter((c) => studentsMissingNotes(c).length > 0).length;
  const counts = {
    enquiries: enquiries.count ?? 0,
    unmarked: unmarked.count ?? 0,
    notes,
    practice: practice.count ?? 0,
    requests: requests.count ?? 0,
    reported,
    waiting: waiting.length,
    reviews: reviews.count ?? 0,
  };
  const items: TodoItem[] = [
    { n: counts.enquiries, text: `new trial ${plural(counts.enquiries, "request or message", "requests and messages")} to answer`, href: "/admin/feedback" },
    { n: counts.unmarked, text: `past ${plural(counts.unmarked, "class", "classes")} to mark`, href: "/admin/schedule" },
    { n: counts.notes, text: `${plural(counts.notes, "class needs", "classes need")} notes for students`, href: "/admin/teaching" },
    { n: counts.practice, text: `practice ${plural(counts.practice, "task", "tasks")} handed in to review`, href: "/admin/teaching#review" },
    { n: counts.requests, text: `reschedule ${plural(counts.requests, "request", "requests")}`, href: "/admin/schedule" },
    { n: counts.reported, text: `${plural(counts.reported, "family says they've", "families say they've")} paid: check and record it`, href: "/admin/payments" },
    { n: counts.waiting, text: `${plural(counts.waiting, "invoice", "invoices")} waiting for payment (${inr.format(Math.round(due))})`, href: "/admin/payments" },
    { n: counts.reviews, text: `${plural(counts.reviews, "review isn't", "reviews aren't")} on the website yet`, href: "/admin/feedback" },
  ];
  const todo = items.filter((i) => i.n > 0);
  return (
    <Card className="stack">
      <div className="row between">
        <h3>Needs attention</h3>
        <span className="muted small">{nf.format(upcoming.count ?? 0)} classes in the next 7 days</span>
      </div>
      {todo.length ? (
        <div className="list">
          {todo.map((item) => (
            <div key={item.text} className="li">
              <span>
                <b className="mono">{nf.format(item.n)}</b> {item.text}
              </span>
              <LinkButton href={item.href} size="sm">
                Open<span className="sr-only">: {item.text}</span>
              </LinkButton>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">All clear. Nothing needs you right now.</p>
      )}
    </Card>
  );
}

const SETUP_LIST_LIMIT = 12;

async function StudentSetup() {
  await requireAdmin();
  const supabase = await createClient();
  const today = istDate(new Date());
  const { data, error } = await supabase
    .from("students")
    .select("id, full_name, grade, needs_review, account_id, households(account_id), subscriptions(status, plans(type)), student_slots(valid_to)")
    .in("status", [...SETUP_STATUSES])
    .order("full_name");
  if (error) return <ErrorState title="Student setup didn't load">Refresh the page to try again.</ErrorState>;
  const summary = setupSummary(
    data.map((s) => ({
      id: s.id,
      name: s.full_name,
      planType: s.subscriptions.find((x) => CURRENT_SUBSCRIPTION.includes(x.status))?.plans?.type ?? null,
      hasSlot: s.student_slots.some((sl) => !sl.valid_to || sl.valid_to >= today),
      grade: s.grade,
      hasLogin: Boolean(s.account_id ?? s.households?.account_id),
      needsReview: s.needs_review,
    })),
  );
  const shown = summary.todo.slice(0, SETUP_LIST_LIMIT);
  const pct = summary.total ? Math.round((summary.ready / summary.total) * 100) : 100;
  return (
    <Card className="stack" id="setup">
      <div className="row between">
        <h3>Student setup</h3>
        <span className="small">
          <b className="mono">
            {nf.format(summary.ready)} of {nf.format(summary.total)}
          </b>{" "}
          active students ready
        </span>
      </div>
      <div className="meter" role="img" aria-label={`${summary.ready} of ${summary.total} active students set up`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      {summary.todo.length ? (
        <>
          <p className="muted small">
            Families only see classes and bills once a student has a plan, a weekly slot (1-on-1), a grade and a portal login. Open a student to fill in
            what&rsquo;s missing.
          </p>
          <div className="list">
            {shown.map((s) => (
              <div key={s.id} className="li">
                <div className="grow">
                  <b className="small">{s.name}</b>
                  <div className="row" style={{ gap: 4, marginTop: 4, flexWrap: "wrap" }}>
                    <span className="sr-only">Missing:</span>
                    {s.gaps.map((g) => (
                      <Chip key={g} tone="warn">
                        {SETUP_GAP_LABEL[g]}
                      </Chip>
                    ))}
                  </div>
                </div>
                <LinkButton href={`/admin/students/${s.id}`} size="sm">
                  Set up<span className="sr-only"> {s.name}</span>
                </LinkButton>
              </div>
            ))}
          </div>
          {summary.todo.length > shown.length ? (
            <p className="small">
              And {nf.format(summary.todo.length - shown.length)} more. <Link href="/admin/students">See all students</Link>
            </p>
          ) : null}
        </>
      ) : (
        <p className="muted small">Every active student is set up. New students show here until they&rsquo;re ready.</p>
      )}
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
        <LinkButton href="/admin/schedule" variant="primary">
          Open schedule
        </LinkButton>
      </div>
      <Suspense fallback={<PaneSkeleton cards={4} />}>
        <Kpis />
      </Suspense>
      <div className="grid g2">
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <Attention />
        </Suspense>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <StudentSetup />
        </Suspense>
      </div>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <RecentSignups />
      </Suspense>
    </>
  );
}
