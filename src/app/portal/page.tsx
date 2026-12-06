import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Suspense } from "react";
import { ActionForm, AInput, ASelect } from "@/components/admin/action-form";
import { JoinButton } from "@/components/portal/join-button";
import { NoStudents } from "@/components/portal/no-students";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { firstName } from "@/lib/auth/access";
import { requireStudent } from "@/lib/auth/dal";
import { fmtShortDay, fmtTime, monthRange, monthStart } from "@/lib/admin/time";
import { formatInr } from "@/lib/public/pricing";
import { sendPortalRequest } from "@/lib/portal/actions";
import { getFamily, getFamilyClasses, getInvoices, LIVE_STATUSES, type FamilyStudent } from "@/lib/portal/queries";
import { INVITE_COOKIE, isInviteToken, TRACK_LABEL } from "@/lib/portal/rules";
import { createClient } from "@/lib/supabase/server";
import { SITE } from "@/lib/site";

export const metadata: Metadata = { title: "My portal" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Dues() {
  const invoices = await getInvoices(12);
  if (!invoices.ok) return null;
  const due = invoices.data.filter((i) => i.balance > 0);
  return (
    <>
      {due.map((i) => (
        <Alert
          key={i.id}
          tone="warn"
          action={
            <LinkButton href={`/portal/payments/${i.id}`} size="sm" variant={i.reportedPaidAt ? "default" : "primary"}>
              {i.reportedPaidAt ? "View" : "Pay now"}
            </LinkButton>
          }
        >
          <b>{formatInr(i.balance)} due</b> · {i.studentName ?? "Lessons"}
          {i.reportedPaidAt ? " · you told us it's paid, NXD is checking" : ""}
        </Alert>
      ))}
    </>
  );
}

async function NextClass({ now }: { now: string }) {
  const result = await getFamilyClasses(new Date(new Date(now).getTime() - 2 * 3600_000).toISOString(), new Date(new Date(now).getTime() + 60 * 86400_000).toISOString(), 40);
  if (!result.ok) return <ErrorState title="Your classes didn't load">Refresh the page to try again.</ErrorState>;
  const next = result.data.find((c) => c.status === "scheduled" && new Date(c.startsAt).getTime() + c.durationMin * 60_000 > new Date(now).getTime());
  return (
    <Card className="stack">
      <span className="eyebrow">Next class</span>
      {next ? (
        <>
          <h3>
            {fmtShortDay(next.startsAt)}, {fmtTime(next.startsAt)}
          </h3>
          <p className="muted small">
            {next.title}
            {next.teacherName ? ` with ${next.teacherName}` : ""} · {next.durationMin} min
            {next.students.length ? ` · ${next.students.map((s) => s.name.split(" ")[0]).join(", ")}` : ""}
          </p>
          <div className="row">
            {next.meetUrl ? (
              <JoinButton meetUrl={next.meetUrl} startsAt={next.startsAt} durationMin={next.durationMin} serverNow={now} />
            ) : (
              <span className="muted small">Your Meet link will appear here.</span>
            )}
            <LinkButton href="/portal/calendar" size="sm" variant="ghost">
              Calendar
            </LinkButton>
          </div>
        </>
      ) : (
        <p className="small">No classes booked yet. Once NXD sets your weekly slot, your classes and Meet links appear here.</p>
      )}
    </Card>
  );
}

async function ThisMonth({ now, students }: { now: string; students: FamilyStudent[] }) {
  const range = monthRange(monthStart(new Date(now)));
  const result = await getFamilyClasses(range.from, range.to, 200);
  if (!result.ok) return null;
  const nowMs = new Date(now).getTime();
  return (
    <Card className="stack">
      <span className="eyebrow">This month</span>
      {students.map((s) => {
        const mine = result.data.filter((c) => c.students.some((x) => x.id === s.id));
        const attended = mine.filter((c) => c.students.some((x) => x.id === s.id && x.attendance === "attended")).length;
        const upcoming = mine.filter((c) => c.status === "scheduled" && new Date(c.startsAt).getTime() > nowMs).length;
        const missed = mine.filter((c) => c.students.some((x) => x.id === s.id && x.attendance === "no_show")).length;
        return (
          <div key={s.id} className="row between small">
            <span>{s.name.split(" ")[0]}</span>
            <span className="mono">
              {attended} attended · {upcoming} upcoming{missed ? ` · ${missed} missed` : ""}
            </span>
          </div>
        );
      })}
      <Link href="/portal/progress" className="small">
        See progress
      </Link>
    </Card>
  );
}

async function GettingStarted({ student }: { student: FamilyStudent }) {
  const supabase = await createClient();
  const [lessons, done] = await Promise.all([
    supabase
      .from("lessons")
      .select("id, title, sort_order, modules!inner(sort_order, courses!inner(is_getting_started, programs(instrument)))")
      .eq("modules.courses.is_getting_started", true)
      .order("sort_order"),
    supabase.from("lesson_progress").select("lesson_id").eq("student_id", student.id),
  ]);
  if (lessons.error || done.error) return null;
  const track = lessons.data.filter((l) => (l.modules.courses.programs?.instrument ?? "guitar") === student.track);
  const doneIds = new Set(done.data.map((d) => d.lesson_id));
  const complete = track.filter((l) => doneIds.has(l.id)).length;
  const next = track.filter((l) => !doneIds.has(l.id)).slice(0, 2);
  return (
    <Card className="stack">
      <div className="row between">
        <h3>Getting started · {TRACK_LABEL[student.track]}</h3>
        <span className="mono small">
          {complete}/{track.length}
        </span>
      </div>
      <div className="meter" role="img" aria-label={`${complete} of ${track.length} lessons complete`}>
        <i style={{ width: `${track.length ? (complete / track.length) * 100 : 0}%`, background: "var(--accent)" }} />
      </div>
      {next.length ? (
        next.map((l) => (
          <div key={l.id} className="row between small">
            <span>{l.title}</span>
            <LinkButton href={`/portal/lessons/${l.id}?s=${student.id}`} size="sm">
              Open
            </LinkButton>
          </div>
        ))
      ) : track.length ? (
        <p className="small muted">All done. Nice work!</p>
      ) : (
        <p className="small muted">Lessons for this instrument are on their way.</p>
      )}
    </Card>
  );
}

async function HomeworkDue() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("homework")
    .select("id, title, due_at, students(full_name)")
    .is("submitted_at", null)
    .is("feedback", null)
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(3);
  if (error) return null;
  return (
    <Card className="stack">
      <div className="row between">
        <h3>Homework to do</h3>
        <LinkButton href="/portal/assignments" size="sm" variant="ghost">
          View all
        </LinkButton>
      </div>
      {data.length ? (
        data.map((h) => (
          <div key={h.id} className="row between small">
            <span>
              {h.title}
              <br />
              <span className="muted">
                {h.students?.full_name.split(" ")[0]}
                {h.due_at ? ` · due ${fmtShortDay(h.due_at)}` : ""}
              </span>
            </span>
            <LinkButton href="/portal/assignments" size="sm">
              Hand in
            </LinkButton>
          </div>
        ))
      ) : (
        <p className="small muted">Nothing due right now. Your teacher adds practice work after class.</p>
      )}
    </Card>
  );
}

function TrialRequest({ students }: { students: FamilyStudent[] }) {
  const options = students.map((s) => ({ value: s.id, label: s.name }));
  return (
    <Card className="stack">
      <h3>Book a free trial class</h3>
      <p className="muted small">A free 30-minute online class with a teacher. We confirm your time on WhatsApp within a working day.</p>
      <ActionForm action={sendPortalRequest} submitLabel="Request my free trial" pendingLabel="Sending…">
        <input type="hidden" name="kind" value="trial" />
        {options.length > 1 ? (
          <ASelect name="studentId" label="For" options={options} defaultValue={options[0]?.value} />
        ) : (
          <input type="hidden" name="studentId" value={options[0]?.value} />
        )}
        <AInput name="preferredTime" label="Preferred days and times" placeholder="Weekday evenings, Saturday morning" maxLength={120} />
      </ActionForm>
    </Card>
  );
}

async function Overview({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params, family, store] = await Promise.all([requireStudent(), searchParams, getFamily(), cookies()]);
  const now = new Date().toISOString();
  const today = new Date(now).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
  const invite = isInviteToken(store.get(INVITE_COOKIE)?.value);
  const students = family.ok ? family.data.students : [];
  const live = students.filter((s) => LIVE_STATUSES.includes(s.status));
  const paid = viewer.tier === "paid";
  return (
    <>
      <div className="pane-hd">
        <div>
          <div className="eyebrow">{today}</div>
          <h2 style={{ marginTop: 4 }}>Hi {firstName(viewer)}</h2>
        </div>
        <Chip tone={paid ? "brand" : "neutral"}>{paid ? "Paid plan" : "Free plan"}</Chip>
      </div>

      {params.welcome ? <Alert tone="good">Welcome to NXD! Your account is ready.</Alert> : null}
      {params.linked ? <Alert tone="good">Your family is connected. Your students, classes and payments are below.</Alert> : null}
      {params.password === "updated" ? <Alert tone="good">Your password has been changed.</Alert> : null}
      {params.denied === "admin" ? <Alert tone="warn">That area is for school admins only.</Alert> : null}
      {invite && !params.linked ? (
        <Alert tone="brand" action={<LinkButton href="/portal/invite" size="sm" variant="brand">Connect my family</LinkButton>}>
          You opened an invite from NXD. Connect it to see your classes and payments here.
        </Alert>
      ) : null}
      {!family.ok ? <ErrorState title="Your family didn't load">Refresh the page to try again.</ErrorState> : null}
      {family.ok && !students.length ? <NoStudents /> : null}

      <Suspense fallback={null}>
        <Dues />
      </Suspense>

      {!paid ? (
        <Alert tone="brand" action={<LinkButton href="/portal/subscription" variant="brand" size="sm">Compare plans</LinkButton>}>
          You are on the Free plan. Upgrade to join live classes with a teacher.
        </Alert>
      ) : null}

      {students.length ? (
        <div className="grid g2">
          {paid ? (
            <Suspense fallback={<Card aria-busy="true" />}>
              <NextClass now={now} />
            </Suspense>
          ) : (
            <TrialRequest students={students} />
          )}
          {paid && live.length ? (
            <Suspense fallback={<Card aria-busy="true" />}>
              <ThisMonth now={now} students={live} />
            </Suspense>
          ) : (
            <Card className="stack">
              <span className="eyebrow">Practice community</span>
              <p className="small">Join the NXD WhatsApp group for practice prompts, batch news and a place to share progress.</p>
              <div>
                <LinkButton href={SITE.whatsappUrl} external size="sm" variant="brand">
                  Chat on WhatsApp
                </LinkButton>
              </div>
            </Card>
          )}
        </div>
      ) : null}

      {students.length ? (
        <div className="grid g2">
          <Suspense fallback={<Card aria-busy="true" />}>
            <GettingStarted student={students[0]!} />
          </Suspense>
          {paid ? (
            <Suspense fallback={<Card aria-busy="true" />}>
              <HomeworkDue />
            </Suspense>
          ) : (
            <Card className="stack">
              <h3>Your calendar</h3>
              <p className="small muted">See the school&rsquo;s group classes. Joining live classes needs a paid plan.</p>
              <div>
                <LinkButton href="/portal/calendar" size="sm">
                  Open calendar
                </LinkButton>
              </div>
            </Card>
          )}
        </div>
      ) : null}
    </>
  );
}

export default function PortalHome({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton />}>
      <Overview searchParams={searchParams} />
    </Suspense>
  );
}
