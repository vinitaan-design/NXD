import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NoStudents } from "@/components/portal/no-students";
import { PaidGate } from "@/components/portal/paid-gate";
import { pickStudent, StudentSwitch } from "@/components/portal/student-switch";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { addMonths, fmtDate, fmtMonth, istDate, monthStart } from "@/lib/admin/time";
import { getStudentLessons } from "@/lib/portal/library";
import { getFamily } from "@/lib/portal/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Progress" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function Progress({ searchParams }: { searchParams: SearchParams }) {
  const [viewer, params, family] = await Promise.all([requireStudent(), searchParams, getFamily()]);
  if (viewer.tier === "free") return <PaidGate section="progress" />;
  if (!family.ok) return <ErrorState title="Progress didn't load">Refresh the page to try again.</ErrorState>;
  const student = pickStudent(family.data.students, params.s);
  if (!student) return <NoStudents />;
  const now = new Date();
  const thisMonth = monthStart(now);
  const firstMonth = addMonths(thisMonth, -5);

  const supabase = await createClient();
  const [enrolments, lessons, homework, notes, exams] = await Promise.all([
    supabase.from("enrollments").select("status, late_cancel, classes!inner(starts_at)").eq("student_id", student.id).limit(2000),
    getStudentLessons(student.id),
    supabase.from("homework").select("id, submitted_at").eq("student_id", student.id),
    supabase
      .from("lesson_logs")
      .select("id, covered_notes, feedback, sheet_music(id, title), classes!inner(starts_at)")
      .eq("student_id", student.id)
      .order("created_at", { ascending: false })
      .limit(8),
    supabase.from("exam_entries").select("id, board, subject, grade, session_month, result, score").eq("student_id", student.id).order("session_month", { ascending: false }),
  ]);
  if (enrolments.error) return <ErrorState title="Progress didn't load">Refresh the page to try again.</ErrorState>;

  const attendedAll = enrolments.data.filter((e) => e.status === "attended");
  const months = Array.from({ length: 6 }, (_, i) => addMonths(firstMonth, i));
  const perMonth = months.map((m) => {
    const inMonth = enrolments.data.filter((e) => monthStart(istDate(new Date(e.classes.starts_at))) === m);
    return {
      month: m,
      attended: inMonth.filter((e) => e.status === "attended").length,
      missed: inMonth.filter((e) => e.status === "no_show").length,
    };
  });
  const top = Math.max(4, ...perMonth.map((p) => p.attended + p.missed));
  const lessonCount = lessons.ok ? lessons.data.length : 0;
  const lessonsDone = lessons.ok ? lessons.data.filter((l) => l.done).length : 0;
  const handedIn = (homework.data ?? []).filter((h) => h.submitted_at).length;
  const firstClass = enrolments.data.map((e) => e.classes.starts_at).sort()[0];

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Progress</h2>
          <p className="muted small">
            {student.name}
            {student.programName ? ` · ${student.programName}` : ""}
            {student.grade && student.grade !== "NA" ? ` · ${student.grade}` : ""}
            {student.level ? ` · ${student.level}` : ""}
            {firstClass ? ` · learning with NXD since ${fmtDate(firstClass)}` : ""}
          </p>
        </div>
        <StudentSwitch students={family.data.students} selected={student.id} basePath="/portal/progress" />
      </div>
      <div className="grid g4">
        <Card className="kpi">
          <b>{attendedAll.length}</b>
          <span>classes attended</span>
        </Card>
        <Card className="kpi">
          <b>{perMonth[perMonth.length - 1]?.attended ?? 0}</b>
          <span>attended in {fmtMonth(thisMonth).split(" ")[0]}</span>
        </Card>
        <Card className="kpi">
          <b>
            {lessonsDone}/{lessonCount}
          </b>
          <span>lessons complete</span>
        </Card>
        <Card className="kpi">
          <b>{handedIn}</b>
          <span>homework handed in</span>
        </Card>
      </div>
      <Card className="stack">
        <h3>Classes, last six months</h3>
        <div className="list">
          {perMonth.map((p) => (
            <div key={p.month} className="li">
              <span style={{ width: 90 }} className="small">
                {fmtMonth(p.month).replace(/ \d{4}$/, "")}
              </span>
              <div className="grow">
                <div className="meter" role="img" aria-label={`${p.attended} attended, ${p.missed} missed`}>
                  <i style={{ width: `${(p.attended / top) * 100}%` }} />
                </div>
              </div>
              <span className="mono small" style={{ minWidth: 110, textAlign: "right" }}>
                {p.attended} attended{p.missed ? ` · ${p.missed} missed` : ""}
              </span>
            </div>
          ))}
        </div>
      </Card>
      <Card className="stack">
        <h3>Notes from your teacher</h3>
        {notes.data?.length ? (
          <div className="list">
            {[...notes.data].sort((a, b) => b.classes.starts_at.localeCompare(a.classes.starts_at)).map((n) => (
              <div key={n.id} className="li">
                <div className="grow">
                  <b className="small">{fmtDate(n.classes.starts_at)}</b>
                  {n.sheet_music ? (
                    <p className="small">
                      Lesson: <Link href={`/portal/lessons/${n.sheet_music.id}`}>{n.sheet_music.title}</Link>
                    </p>
                  ) : null}
                  {n.covered_notes ? (
                    <p className="small" style={{ whiteSpace: "pre-wrap" }}>
                      {n.covered_notes}
                    </p>
                  ) : null}
                  {n.feedback ? (
                    <p className="small" style={{ whiteSpace: "pre-wrap", color: "var(--good)" }}>
                      Feedback: {n.feedback}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">After each class your teacher writes what you covered and how it went. It shows up here.</p>
        )}
      </Card>
      {exams.data?.length ? (
        <Card className="stack">
          <h3>Grade exams</h3>
          <div className="list">
            {exams.data.map((x) => (
              <div key={x.id} className="li">
                <div className="grow">
                  <b>
                    {x.board} {x.subject} {x.grade}
                  </b>
                  <div className="muted small">{x.session_month ? fmtMonth(x.session_month) : ""}</div>
                </div>
                {x.result ? <Chip tone="good">{x.result}{x.score !== null ? ` · ${x.score}` : ""}</Chip> : <Chip>In progress</Chip>}
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}

export default function ProgressPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton />}>
      <Progress searchParams={searchParams} />
    </Suspense>
  );
}
