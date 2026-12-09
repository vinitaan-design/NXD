import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ActionForm, AInput, ASelect, ATextArea } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createStudent, saveStudentLevels } from "@/lib/admin/students-actions";
import { STUDENT_STATUSES, STUDENT_STATUS_LABEL, STUDENT_STATUS_TONE as STATUS_TONE, type StudentStatus } from "@/lib/admin/core-schemas";
import { ilikeTerm, programOptions } from "@/lib/admin/queries";
import { inr } from "@/lib/admin/schedule";
import { addMonths, fmtMonth, monthStart, parseMonthParam } from "@/lib/admin/time";
import { toOptions } from "@/lib/students/levels";
import { getStudentLevels } from "@/lib/students/queries";

export const metadata: Metadata = { title: "Students" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const VIEWS = {
  current: { label: "Current", statuses: ["trial", "active", "payment_pending", "paused"] },
  leads: { label: "Leads", statuses: ["lead", "recheck"] },
  past: { label: "Past", statuses: ["inactive"] },
  all: { label: "All", statuses: [...STUDENT_STATUSES] },
} as const satisfies Record<string, { label: string; statuses: readonly StudentStatus[] }>;
type View = keyof typeof VIEWS;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

function hrefWith(params: { view: View; month: string; q: string }, patch: Partial<{ view: View; month: string; q: string }>): string {
  const next = { ...params, ...patch };
  const sp = new URLSearchParams();
  if (next.view !== "current") sp.set("view", next.view);
  sp.set("month", next.month.slice(0, 7));
  if (next.q) sp.set("q", next.q);
  return `/admin/students?${sp.toString()}`;
}

async function StudentTable({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const thisMonth = monthStart(new Date());
  const month = parseMonthParam(one(sp.month), thisMonth);
  const rawView = one(sp.view);
  const view: View = rawView && rawView in VIEWS ? (rawView as View) : "current";
  const q = (one(sp.q) ?? "").trim().slice(0, 60);
  const params = { view, month, q };

  const supabase = await createClient();
  let query = supabase
    .from("students")
    .select(
      "id, full_name, guardian_name, contact_phone, status, needs_review, level, program:programs(name), household:households(id, name), subscriptions(status, custom_price_inr, plans(name))",
    )
    .in("status", [...VIEWS[view].statuses])
    .order("full_name")
    .limit(400);
  if (q) {
    const term = ilikeTerm(q);
    query = query.or(`full_name.ilike.${term},guardian_name.ilike.${term},contact_phone.ilike.${term},contact_email.ilike.${term}`);
  }
  const [students, summary] = await Promise.all([query, supabase.rpc("admin_month_summary", { p_month: month })]);
  if (students.error || summary.error) return <ErrorState title="Students didn't load">Refresh the page to try again.</ErrorState>;
  const byStudent = new Map(summary.data.map((r) => [r.student_id, r]));
  const months = [-2, -1, 0].map((n) => addMonths(thisMonth, n));

  return (
    <>
      <div className="row between">
        <nav className="seg" aria-label="Which students">
          {(Object.keys(VIEWS) as View[]).map((k) => (
            <Link key={k} href={hrefWith(params, { view: k })} aria-current={k === view ? "true" : undefined}>
              {VIEWS[k].label}
            </Link>
          ))}
        </nav>
        <nav className="seg" aria-label="Month">
          {months.map((m) => (
            <Link key={m} href={hrefWith(params, { month: m })} aria-current={m === month ? "true" : undefined}>
              {fmtMonth(m).split(" ")[0]?.slice(0, 3)}
            </Link>
          ))}
        </nav>
      </div>
      <form className="filters" action="/admin/students" role="search">
        {view !== "current" ? <input type="hidden" name="view" value={view} /> : null}
        <input type="hidden" name="month" value={month.slice(0, 7)} />
        <div className="field">
          <label htmlFor="student-q">Search name, parent, phone or email</label>
          <input id="student-q" name="q" defaultValue={q} type="search" />
        </div>
        <button type="submit" className="btn">
          Search
        </button>
        {q ? (
          <Link href={hrefWith(params, { q: "" })} className="btn btn-ghost">
            Clear
          </Link>
        ) : null}
      </form>
      {students.data.length === 0 ? (
        <EmptyState title={q ? `No students match "${q}"` : "No students here yet"}>
          <p>{q ? "Check the spelling, or search in All." : "Add a student below, or switch to All."}</p>
        </EmptyState>
      ) : (
        <div className="tbl">
          <table>
            <caption className="sr-only">
              Students, with classes and payments for {fmtMonth(month)}
            </caption>
            <thead>
              <tr>
                <th scope="col">Student</th>
                <th scope="col">Family</th>
                <th scope="col">Subscription plan</th>
                <th scope="col" className="num">
                  Included
                </th>
                <th scope="col" className="num">
                  Attended
                </th>
                <th scope="col" className="num">
                  Missed
                </th>
                <th scope="col" className="num">
                  Upcoming
                </th>
                <th scope="col">{fmtMonth(month).split(" ")[0]} payment</th>
              </tr>
            </thead>
            <tbody>
              {students.data.map((s) => {
                const m = byStudent.get(s.id);
                const current = s.subscriptions.find((sub) => ["trialing", "active", "past_due", "paused"].includes(sub.status));
                const missed = (m?.missed ?? 0) + (m?.late_cancelled ?? 0);
                return (
                  <tr key={s.id}>
                    <th scope="row">
                      <Link className="rowlink" href={`/admin/students/${s.id}`}>
                        {s.full_name}
                      </Link>
                      <div className="row small" style={{ gap: 6 }}>
                        <Chip tone={STATUS_TONE[s.status]}>{STUDENT_STATUS_LABEL[s.status]}</Chip>
                        {s.program ? <span className="muted">{s.program.name}</span> : null}
                        {s.needs_review ? <Chip tone="warn">Check details</Chip> : null}
                      </div>
                    </th>
                    <td>
                      {s.household ? (
                        <Link href={`/admin/students/family/${s.household.id}`}>{s.household.name}</Link>
                      ) : (
                        <span className="muted small">No family</span>
                      )}
                    </td>
                    <td>
                      {current?.plans ? (
                        <Chip tone="brand">{current.plans.name}</Chip>
                      ) : (
                        <span className="muted small">No subscription plan</span>
                      )}
                    </td>
                    <td className="num">{m?.included ?? "—"}</td>
                    <td className="num">{m?.attended ?? 0}</td>
                    <td className="num">{missed ? <span style={{ color: "var(--bad)" }}>{missed}</span> : 0}</td>
                    <td className="num">{m?.upcoming ?? 0}</td>
                    <td className="nowrap">
                      {m?.paid_inr ? <span className="mono small">{inr(m.paid_inr)} paid</span> : null}{" "}
                      {m?.open_invoices ? <Chip tone="warn">Invoice open</Chip> : null}
                      {!m?.paid_inr && !m?.open_invoices ? <span className="muted small">—</span> : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">
        {students.data.length} student{students.data.length === 1 ? "" : "s"} · Missed counts no-shows and cancels less than the notice
        period before class.
      </p>
    </>
  );
}

async function AddStudent() {
  await requireAdmin();
  const supabase = await createClient();
  const [programs, families, choices] = await Promise.all([
    programOptions(),
    supabase.from("households").select("id, name").order("name"),
    getStudentLevels(),
  ]);
  const familyOptions = [{ value: "new", label: "New family" }, ...(families.data ?? []).map((f) => ({ value: f.id, label: f.name }))];
  return (
    <ActionForm action={createStudent} submitLabel="Add student" pendingLabel="Adding…">
      <div className="fgrid">
        <AInput name="fullName" label="Student name" required autoComplete="off" />
        <AInput name="guardianName" label="Parent or guardian (if a child)" autoComplete="off" />
        <AInput name="contactPhone" label="WhatsApp number" type="tel" placeholder="+91 98765 43210" />
        <AInput name="contactEmail" label="Email" type="email" />
        <ASelect name="programId" label="Instrument" placeholder="Choose later" options={programs} />
        <ASelect name="grade" label="Exam grade" placeholder="Not set" options={toOptions(choices.grades)} />
        <ASelect name="level" label="Level" placeholder="Not set" options={toOptions(choices.levels)} />
        <ASelect
          name="status"
          label="Status"
          defaultValue="active"
          options={STUDENT_STATUSES.map((s) => ({ value: s, label: STUDENT_STATUS_LABEL[s] }))}
        />
        <ASelect name="householdId" label="Family" defaultValue="new" options={familyOptions} hint="Families pay together and share a portal login." />
        <AInput name="familyName" label="New family name" placeholder="Sharma family" hint="Only for a new family." />
      </div>
    </ActionForm>
  );
}

async function LevelChoices() {
  await requireAdmin();
  const choices = await getStudentLevels();
  return (
    <ActionForm action={saveStudentLevels} submitLabel="Save choices" variant="default">
      <p className="muted small">
        One per line, in the order they should appear. Families pick from these on their profile, and you set them on each student. Renaming a
        choice doesn&apos;t change students who already have the old one.
      </p>
      <div className="fgrid">
        <ATextArea name="grades" label="Exam grades" defaultValue={choices.grades.join("\n")} rows={11} required />
        <ATextArea name="levels" label="Levels" defaultValue={choices.levels.join("\n")} rows={11} required />
      </div>
    </ActionForm>
  );
}

export default function StudentsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Students</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Students and families, with monthly class and payment tracking.
          </p>
        </div>
      </div>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <StudentTable searchParams={searchParams} />
      </Suspense>
      <Card>
        <details className="disclose">
          <summary>Add a student</summary>
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <AddStudent />
          </Suspense>
        </details>
      </Card>
      <Card>
        <details className="disclose">
          <summary>Grade and level choices</summary>
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <LevelChoices />
          </Suspense>
        </details>
      </Card>
    </>
  );
}
