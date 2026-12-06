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
import { getDoneLessons, getTrackLessons } from "@/lib/portal/lessons";
import { getFamily, getFamilyClasses } from "@/lib/portal/queries";
import { isTrack, TRACK_LABEL, TRACKS } from "@/lib/portal/rules";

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
  const tParam = one(params.t);
  const track = isTrack(tParam) ? tParam : student.track;
  const [lessons, done] = await Promise.all([getTrackLessons(track), getDoneLessons(student.id)]);
  if (!lessons.ok) return <ErrorState title="Lessons didn't load">Refresh the page to try again.</ErrorState>;
  const paid = viewer.tier === "paid";
  const complete = lessons.data.filter((l) => done.has(l.id)).length;
  const base = `/portal/lessons?s=${student.id}`;

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Lessons</h2>
          <p className="muted small">
            {student.name} · {complete} of {lessons.data.length} {TRACK_LABEL[track].toLowerCase()} lessons complete
          </p>
        </div>
        <StudentSwitch students={family.data.students} selected={student.id} basePath="/portal/lessons" />
      </div>
      <nav className="seg" aria-label="Instrument">
        {TRACKS.map((t) => (
          <Link key={t} href={`${base}&t=${t}`} aria-current={t === track ? "true" : undefined} scroll={false}>
            {TRACK_LABEL[t]}
          </Link>
        ))}
      </nav>
      {lessons.data.length ? (
        <Card>
          <div className="list">
            {lessons.data.map((l) => {
              const locked = !paid && !l.gettingStarted;
              return (
                <div key={l.id} className="li">
                  <div className="grow">
                    <b>{l.title}</b>
                    <div className="muted small">
                      {l.gettingStarted ? "Getting started" : (l.level ?? l.courseTitle)}
                    </div>
                  </div>
                  <div className="actions">
                    {done.has(l.id) ? <Chip tone="good">Complete</Chip> : null}
                    {locked ? (
                      <Chip>
                        <span aria-hidden="true">🔒</span> Paid plans
                      </Chip>
                    ) : (
                      <LinkButton href={`/portal/lessons/${l.id}?s=${student.id}`} size="sm">
                        Open
                      </LinkButton>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <EmptyState title="Lessons for this instrument are on their way">
          <p>Your teacher is preparing them. Meanwhile, try another instrument&rsquo;s first steps.</p>
        </EmptyState>
      )}
      {paid ? (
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
