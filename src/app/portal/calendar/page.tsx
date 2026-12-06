import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClassRow } from "@/components/portal/class-row";
import { Alert } from "@/components/ui/alert";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { addMonths, fmtLongDay, fmtMonth, fmtTime, istDate, monthGrid, monthRange, monthStart, parseMonthParam } from "@/lib/admin/time";
import { getFamilyClasses, getTimetable, type PortalClass } from "@/lib/portal/queries";

export const metadata: Metadata = { title: "Calendar" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function CalendarBody({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params] = await Promise.all([requireStudent(), searchParams]);
  const nowDate = new Date();
  const now = nowDate.toISOString();
  const today = istDate(nowDate);
  const thisMonth = monthStart(nowDate);
  const month = parseMonthParam(one(params.m), thisMonth);
  const dParam = one(params.d);
  const selected = dParam && dParam.startsWith(month.slice(0, 7)) ? dParam : month === thisMonth ? today : month;
  const range = monthRange(month);
  const paid = viewer.tier === "paid";

  const [own, timetable] = await Promise.all([getFamilyClasses(range.from, range.to), paid ? Promise.resolve(null) : getTimetable(range.from, range.to)]);
  if (!own.ok) return <ErrorState title="Your calendar didn't load">Refresh the page to try again.</ErrorState>;
  const ownIds = new Set(own.data.map((c) => c.id));
  const all: PortalClass[] = [...own.data, ...(timetable?.ok ? timetable.data.filter((c) => !ownIds.has(c.id)) : [])].sort(
    (a, b) => a.startsAt.localeCompare(b.startsAt),
  );
  const byDay = new Map<string, PortalClass[]>();
  for (const c of all) {
    const day = istDate(new Date(c.startsAt));
    byDay.set(day, [...(byDay.get(day) ?? []), c]);
  }
  const dayList = byDay.get(selected) ?? [];
  const href = (m: string, d?: string) => `/portal/calendar?m=${m.slice(0, 7)}${d ? `&d=${d}` : ""}`;
  const upcoming = own.data.filter((c) => c.status === "scheduled" && c.startsAt > now).length;

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Calendar</h2>
          <p className="muted small">All times IST · {upcoming} upcoming this month</p>
        </div>
      </div>
      {!paid ? (
        <Alert tone="warn" action={<LinkButton href="/portal/subscription" size="sm">See plans</LinkButton>}>
          Free plan: you can see the school&rsquo;s group classes, but joining live classes and moving classes needs a paid plan.
        </Alert>
      ) : null}
      <Card className="stack">
        <div className="row between">
          <h3>{fmtMonth(month)}</h3>
          <nav className="row" aria-label="Change month" style={{ gap: 6 }}>
            <Link className="btn btn-sm" href={href(addMonths(month, -1))} aria-label="Previous month" scroll={false}>
              ←
            </Link>
            <Link className="btn btn-sm" href={href(thisMonth, today)} scroll={false}>
              Today
            </Link>
            <Link className="btn btn-sm" href={href(addMonths(month, 1))} aria-label="Next month" scroll={false}>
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
                  <span
                    key={c.id}
                    className={`ev${c.locked ? " done" : c.status === "completed" ? " done" : c.status.startsWith("cancelled") ? " off" : ""}`}
                  >
                    {fmtTime(c.startsAt).replace(" ", "")} {(c.programName ?? c.title).split(" ")[0]}
                  </span>
                ))}
                {list.length > 2 ? <span className="muted">+{list.length - 2}</span> : null}
              </Link>
            );
          })}
        </div>
        <div>
          <div className="eyebrow" style={{ margin: "6px 0 4px" }}>
            {fmtLongDay(selected)}
          </div>
          {dayList.length ? (
            <div className="list">
              {dayList.map((c) => (
                <ClassRow key={c.id} c={c} now={now} canReschedule={paid} />
              ))}
            </div>
          ) : (
            <p className="muted small">No classes on this day.</p>
          )}
        </div>
      </Card>
    </>
  );
}

export default function CalendarPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <CalendarBody searchParams={searchParams} />
    </Suspense>
  );
}
