import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoStudents } from "@/components/portal/no-students";
import { pickStudent, StudentSwitch } from "@/components/portal/student-switch";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtShortDay, fmtTime } from "@/lib/admin/time";
import { difficultyLabel, instrumentLabel } from "@/lib/admin/sheet-music";
import { getStudentLessons } from "@/lib/portal/library";
import { getFamily, getFamilyClasses } from "@/lib/portal/queries";

export const metadata: Metadata = { title: "Lessons" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function ClassHistory({ studentId, now }: { studentId: string; now: string }) {
  const from = new Date(new Date(now).getTime() - 120 * 86400_000).toISOString();
  const result = await getFamilyClasses(from, now, 200);
  if (!result.ok) return <ErrorState title="Class history didn't load">Refresh the page to try again.</ErrorState>;
  const past = result.data
    .filter((c) => c.students.some((s) => s.id === studentId))
    .reverse()
    .slice(0, 10);
  return (
    <Card className="stack">
      <h3>Recent classes</h3>
      {past.length ? (
        <div className="list">
          {past.map((c) => {
            const att = c.students.find((s) => s.id === studentId)?.attendance;
            return (
              <div key={c.id} className="li">
                <div className="grow">
                  <b>{fmtShortDay(c.startsAt)}</b> <span className="muted small">{fmtTime(c.startsAt)}</span>
                  <div className="small">
                    {c.title}
                    {c.teacherName ? ` · ${c.teacherName}` : ""}
                  </div>
                </div>
                <Chip tone={att === "attended" ? "good" : att === "no_show" ? "bad" : "neutral"}>
                  {att === "attended" ? "Attended" : att === "no_show" ? "Missed" : att?.startsWith("cancelled") ? "Cancelled" : "Done"}
                </Chip>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="muted small">No classes in the last four months.</p>
      )}
    </Card>
  );
}

async function LessonsBody({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params, family] = await Promise.all([requireStudent(), searchParams, getFamily()]);
  const now = new Date().toISOString();
  if (!family.ok) return <ErrorState title="Lessons didn't load">Refresh the page to try again.</ErrorState>;
  const student = pickStudent(family.data.students, params.s);
  if (!student) return <NoStudents />;
  const lessons = await getStudentLessons(student.id);
  if (!lessons.ok) return <ErrorState title="Lessons didn't load">Refresh the page to try again.</ErrorState>;

  const q = (one(params.q) ?? "").trim().slice(0, 60);
  const instruments = [...new Set(lessons.data.map((l) => l.instrument))];
  const iParam = one(params.i);
  const instrument = iParam && instruments.includes(iParam) ? iParam : null;
  const needle = q.toLowerCase();
  const shown = lessons.data.filter(
    (l) =>
      (!instrument || l.instrument === instrument) &&
      (!needle || [l.title, l.composer ?? "", l.code, ...l.tags].some((t) => t.toLowerCase().includes(needle))),
  );
  const complete = lessons.data.filter((l) => l.done).length;
  const base = `/portal/lessons?s=${student.id}`;
  const filtered = Boolean(q || instrument);

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Lessons</h2>
          <p className="muted small">
            {student.name} · {complete} of {lessons.data.length} complete
          </p>
        </div>
        <StudentSwitch students={family.data.students} selected={student.id} basePath="/portal/lessons" />
      </div>
      {lessons.data.length > 8 || instruments.length > 1 ? (
        <form className="filters" action="/portal/lessons" role="search">
          <input type="hidden" name="s" value={student.id} />
          <div className="field">
            <label htmlFor="lesson-q">Search lessons and songs</label>
            <input id="lesson-q" name="q" type="search" defaultValue={q} />
          </div>
          {instruments.length > 1 ? (
            <div className="field">
              <label htmlFor="lesson-i">Instrument</label>
              <select id="lesson-i" name="i" defaultValue={instrument ?? ""}>
                <option value="">All</option>
                {instruments.map((i) => (
                  <option key={i} value={i}>
                    {instrumentLabel(i)}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <button type="submit" className="btn">
            Search
          </button>
          {filtered ? (
            <Link href={base} className="btn btn-ghost">
              Clear
            </Link>
          ) : null}
        </form>
      ) : null}
      {shown.length ? (
        <Card>
          <div className="list">
            {shown.map((l) => (
              <div key={l.id} className="li">
                <div className="grow">
                  <b>{l.title}</b>
                  {l.composer ? <span className="muted small"> · {l.composer}</span> : null}
                  <div className="row small" style={{ gap: 4, flexWrap: "wrap", marginTop: 4 }}>
                    <Chip>{instrumentLabel(l.instrument)}</Chip>
                    {l.difficulty ? <Chip>{difficultyLabel(l.difficulty)}</Chip> : null}
                    {l.source === "student" ? <Chip tone="brand">From your teacher</Chip> : null}
                    {l.tags.map((t) => (
                      <Chip key={t}>{t}</Chip>
                    ))}
                  </div>
                </div>
                <div className="actions">
                  {l.done ? <Chip tone="good">Complete</Chip> : null}
                  <LinkButton href={`/portal/lessons/${l.id}?s=${student.id}`} size="sm">
                    Open<span className="sr-only">: {l.title}</span>
                  </LinkButton>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : filtered ? (
        <EmptyState title="No lessons match">
          <p>Try another word, or clear the search.</p>
          <LinkButton href={base}>Clear search</LinkButton>
        </EmptyState>
      ) : (
        <EmptyState title="No lessons yet">
          <p>Your teacher adds lessons, songs and sheet music here. They&rsquo;ll show up as soon as they&rsquo;re shared with you.</p>
        </EmptyState>
      )}
      {viewer.tier === "paid" ? (
        <Suspense fallback={<Card aria-busy="true" />}>
          <ClassHistory studentId={student.id} now={now} />
        </Suspense>
      ) : null}
    </>
  );
}

export default function LessonsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <LessonsBody searchParams={searchParams} />
    </Suspense>
  );
}
