import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { AClashOverride, ActionForm, AInput, ASelect } from "@/components/admin/action-form";
import { CalendarCard } from "@/components/admin/calendar-card";
import { CLASS_ROW_SELECT, ClassRow, classWho, type ClassRowData } from "@/components/admin/class-row";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { createClass, declineRequest, generateClasses, rescheduleClass } from "@/lib/admin/schedule-actions";
import { SESSION_LENGTHS } from "@/lib/admin/core-schemas";
import { lateCancelHours, teacherOptions } from "@/lib/admin/queries";
import { readCalendarMode } from "@/lib/google/config";
import {
  addDays,
  addMonths,
  fmtLongDay,
  fmtMonth,
  fmtShortDay,
  fmtTime,
  isDateString,
  istDate,
  monthEnd,
  monthGrid,
  monthRange,
  monthStart,
  parseMonthParam,
  toIstInput,
} from "@/lib/admin/time";

export const metadata: Metadata = { title: "Scheduling" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function NeedsAttention() {
  await requireAdmin();
  const supabase = await createClient();
  const nowIso = new Date().toISOString();
  const [unmarked, requests] = await Promise.all([
    supabase
      .from("classes")
      .select(CLASS_ROW_SELECT)
      .eq("status", "scheduled")
      .lt("starts_at", nowIso)
      .order("starts_at", { ascending: false })
      .limit(30)
      .returns<ClassRowData[]>(),
    supabase
      .from("reschedule_requests")
      .select("id, requested_slot, reason, created_at, students(full_name), classes(id, starts_at, duration_min, status)")
      .eq("status", "pending")
      .order("created_at"),
  ]);
  if (unmarked.error || requests.error) return <ErrorState title="This didn't load">Refresh the page to try again.</ErrorState>;
  const now = new Date();
  return (
    <>
      {unmarked.data.length ? (
        <Card className="stack">
          <h3>Needs marking</h3>
          <p className="muted small">These classes have started but aren&rsquo;t marked yet. Mark them so session counts stay right.</p>
          <div className="list">
            {unmarked.data.map((c) => (
              <ClassRow key={c.id} c={c} showDate now={now} />
            ))}
          </div>
        </Card>
      ) : null}
      {requests.data.length ? (
        <Card className="stack">
          <h3>Reschedule requests</h3>
          <div className="list">
            {requests.data.map((r) => (
              <div key={r.id} className="li">
                <div className="grow">
                  <b>{r.students?.full_name ?? "Student"}</b>
                  <div className="small">
                    {r.classes ? `${fmtShortDay(r.classes.starts_at)}, ${fmtTime(r.classes.starts_at)}` : "Class"} → asks for{" "}
                    <b>
                      {fmtShortDay(r.requested_slot)}, {fmtTime(r.requested_slot)}
                    </b>
                  </div>
                  {r.reason ? <div className="muted small">&ldquo;{r.reason}&rdquo;</div> : null}
                </div>
                <div className="actions">
                  {r.classes && r.classes.status === "scheduled" ? (
                    <ActionForm action={rescheduleClass} submitLabel="Accept new time" size="sm" inline pendingLabel="Moving…">
                      <input type="hidden" name="classId" value={r.classes.id} />
                      <input type="hidden" name="requestId" value={r.id} />
                      <input type="hidden" name="startsAt" value={toIstInput(r.requested_slot)} />
                      <AClashOverride />
                    </ActionForm>
                  ) : null}
                  <ActionForm action={declineRequest} submitLabel="Keep time" variant="default" size="sm" inline pendingLabel="Saving…">
                    <input type="hidden" name="requestId" value={r.id} />
                  </ActionForm>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}

async function Calendar({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const today = istDate(new Date());
  const thisMonth = monthStart(today);
  const month = parseMonthParam(one(sp.month), thisMonth);
  const dayParam = one(sp.day);
  const selected = dayParam && isDateString(dayParam) && dayParam.startsWith(month.slice(0, 7)) ? dayParam : month === thisMonth ? today : month;
  const { from, to } = monthRange(month);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("classes")
    .select(CLASS_ROW_SELECT)
    .gte("starts_at", from)
    .lt("starts_at", to)
    .order("starts_at")
    .limit(1000)
    .returns<ClassRowData[]>();
  if (error) return <ErrorState title="The calendar didn't load">Refresh the page to try again.</ErrorState>;

  const byDay = new Map<string, ClassRowData[]>();
  for (const c of data) {
    const day = istDate(new Date(c.starts_at));
    byDay.set(day, [...(byDay.get(day) ?? []), c]);
  }
  const href = (m: string, d?: string) => `/admin/schedule?month=${m.slice(0, 7)}${d ? `&day=${d}` : ""}#day`;
  const dayList = byDay.get(selected) ?? [];
  const now = new Date();
  const counts = data.reduce(
    (acc, c) => {
      acc[c.status] = (acc[c.status] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <Card className="stack">
      <div className="row between">
        <div>
          <h3>{fmtMonth(month)}</h3>
          <p className="muted small">
            {data.length} classes · {counts.scheduled ?? 0} scheduled · {counts.completed ?? 0} done ·{" "}
            {(counts.cancelled_by_nxd ?? 0) + (counts.cancelled_by_student ?? 0)} cancelled · all times IST
          </p>
        </div>
        <nav className="row" aria-label="Change month" style={{ gap: 6 }}>
          <Link className="btn btn-sm" href={href(addMonths(month, -1))} aria-label="Previous month">
            ←
          </Link>
          <Link className="btn btn-sm" href={href(thisMonth, today)}>
            Today
          </Link>
          <Link className="btn btn-sm" href={href(addMonths(month, 1))} aria-label="Next month">
            →
          </Link>
        </nav>
      </div>
      <div className="cal">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="dow" aria-hidden="true">
            {d}
          </div>
        ))}
        {monthGrid(month).map((day, i) => {
          if (!day) return <div key={`b${i}`} className="day blank" aria-hidden="true" />;
          const list = byDay.get(day) ?? [];
          return (
            <Link
              key={day}
              href={href(month, day)}
              className={`day${day === today ? " today" : ""}`}
              aria-current={day === selected ? "date" : undefined}
              aria-label={`${fmtLongDay(day)}, ${list.length} class${list.length === 1 ? "" : "es"}`}
              scroll={false}
            >
              <span className="n">{Number(day.slice(8))}</span>
              {list.length ? <span className="cnt">{list.length}</span> : null}
              {list.slice(0, 2).map((c) => (
                <span key={c.id} className={`ev${c.status === "completed" ? " done" : c.status.startsWith("cancelled") ? " off" : ""}`}>
                  {fmtTime(c.starts_at).replace(" ", "")} {classWho(c).split(" ")[0]}
                </span>
              ))}
              {list.length > 2 ? <span className="muted">+{list.length - 2}</span> : null}
            </Link>
          );
        })}
      </div>
      <div id="day">
        <div className="eyebrow" style={{ margin: "6px 0 4px" }}>
          {fmtLongDay(selected)}
        </div>
        {dayList.length ? (
          <div className="list">
            {dayList.map((c) => (
              <ClassRow key={c.id} c={c} now={now} />
            ))}
          </div>
        ) : (
          <p className="muted small">No classes on this day.</p>
        )}
      </div>
    </Card>
  );
}

async function OneOffClass() {
  await requireAdmin();
  const supabase = await createClient();
  const [students, teachers] = await Promise.all([
    supabase.from("students").select("id, full_name, programs(name)").in("status", ["trial", "active", "payment_pending", "lead", "paused"]).order("full_name"),
    teacherOptions(),
  ]);
  const options = (students.data ?? []).map((s) => ({ value: s.id, label: `${s.full_name}${s.programs ? ` · ${s.programs.name}` : ""}` }));
  return (
    <ActionForm action={createClass} submitLabel="Schedule class" resetOnSuccess>
      <div className="fgrid">
        <ASelect name="studentId" label="Student" options={options} placeholder="Choose a student" required />
        <ASelect
          name="kind"
          label="Class type"
          options={[
            { value: "one_on_one", label: "1-on-1 (extra or make-up)" },
            { value: "trial", label: "Free trial" },
          ]}
          defaultValue="one_on_one"
        />
        <AInput name="startsAt" label="Date and time (IST)" type="datetime-local" required />
        <ASelect name="duration" label="Class length" options={SESSION_LENGTHS.map((n) => ({ value: String(n), label: `${n} min` }))} defaultValue="30" />
        <ASelect name="teacherId" label="Teacher" options={teachers} placeholder="Choose later" />
      </div>
      <AInput
        name="meetUrl"
        label="Google Meet link"
        type="url"
        placeholder="https://meet.google.com/abc-defg-hij"
        hint="Leave empty to get a new Meet link from Google Calendar (when it's connected)."
      />
      <AClashOverride />
    </ActionForm>
  );
}

async function Rules() {
  const hours = await lateCancelHours();
  return (
    <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
      <li>Attended and no-show classes use a session.</li>
      <li>A student cancelling less than {hours} hours before class uses the session; earlier cancels don&rsquo;t.</li>
      <li>A class NXD cancels is credited and doesn&rsquo;t use a session.</li>
      <li>Unused sessions expire at the end of the month.</li>
    </ul>
  );
}

async function CalendarSection({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  return <CalendarCard result={one(sp.calendar)} />;
}

async function GenerateForm() {
  await requireAdmin();
  const today = istDate(new Date());
  const until = [monthEnd(addMonths(monthStart(today), 1)), addDays(today, 62)].sort()[0] ?? addDays(today, 30);
  return (
    <ActionForm action={generateClasses} submitLabel="Make classes" pendingLabel="Making classes…" inline variant="brand">
      <AInput name="from" label="From" type="date" defaultValue={today} min={today} required />
      <AInput name="to" label="To" type="date" defaultValue={until} min={today} required />
    </ActionForm>
  );
}

export default function SchedulePage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Scheduling &amp; classes</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            1-on-1 students have a fixed weekly slot. Make the classes here, move single classes and mark attendance.
          </p>
        </div>
      </div>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <NeedsAttention />
      </Suspense>
      <Suspense fallback={<PaneSkeleton cards={1} />}>
        <CalendarSection searchParams={searchParams} />
      </Suspense>
      <Card className="stack">
        <h3>Make classes from weekly slots</h3>
        <p className="muted small">
          Adds a class for every weekly slot in these dates, with the student&rsquo;s Meet link.{" "}
          {readCalendarMode() === "sync"
            ? "It also puts them on Google Calendar when it\u2019s connected."
            : "Google Calendar is read-only: NXD checks it for clashes but doesn\u2019t add classes to it."}{" "}
          Weeks that already have a class are skipped,
          so it&rsquo;s safe to run again. Set slots on each student&rsquo;s page.
        </p>
        <Suspense fallback={<p className="muted small">Loading…</p>}>
          <GenerateForm />
        </Suspense>
      </Card>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <Calendar searchParams={searchParams} />
      </Suspense>
      <div className="grid g2">
        <Card className="stack">
          <details className="disclose">
            <summary>Schedule a one-off class</summary>
            <Suspense fallback={<p className="muted small">Loading…</p>}>
              <OneOffClass />
            </Suspense>
          </details>
        </Card>
        <Card className="stack">
          <h3>Session rules</h3>
          <Suspense fallback={<p className="muted small">Loading…</p>}>
            <Rules />
          </Suspense>
        </Card>
      </div>
    </>
  );
}
