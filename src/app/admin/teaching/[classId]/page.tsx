import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ActionForm, AInput, ASelect, ATextArea } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { saveClassNote } from "@/lib/admin/teaching-actions";
import { ratingLabel } from "@/lib/admin/teaching";
import { ATTENDANCE_LABEL } from "@/lib/admin/schedule";
import { fmtDate, fmtShortDay, fmtTime, istDate } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Class notes" };

type Params = Promise<{ classId: string }>;

/** Library lessons to pick from, newest codes last, archived ones left out. */
async function lessonOptions(): Promise<{ value: string; label: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("sheet_music").select("id, code, title").is("archived_at", null).order("code").limit(1000);
  return (data ?? []).map((l) => ({ value: l.id, label: `${l.code} · ${l.title}` }));
}

async function ClassNotes({ params }: { params: Params }) {
  await requireAdmin();
  const { classId } = await params;
  if (!z.uuid().safeParse(classId).success) notFound();
  const supabase = await createClient();
  const [cls, logs, homework, lessons] = await Promise.all([
    supabase
      .from("classes")
      .select("id, starts_at, duration_min, kind, title, programs(name), enrollments(status, students(id, full_name))")
      .eq("id", classId)
      .maybeSingle(),
    supabase.from("lesson_logs").select("student_id, covered_notes, feedback, sheet_music_id").eq("class_id", classId),
    supabase
      .from("homework")
      .select("student_id, title, details, due_at, submitted_at, student_note, reviewed_at, rating, feedback")
      .eq("class_id", classId),
    lessonOptions(),
  ]);
  if (cls.error || logs.error || homework.error) return <ErrorState title="This class didn't load">Refresh the page to try again.</ErrorState>;
  if (!cls.data) notFound();
  const c = cls.data;
  const students = c.enrollments
    .filter((e) => e.students && e.status !== "cancelled_by_nxd" && e.status !== "cancelled_by_student")
    .sort((a, b) => (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? ""));

  return (
    <>
      <div className="pane-hd">
        <div>
          <div className="eyebrow">
            <Link href="/admin/teaching">Teaching</Link>
          </div>
          <h2 style={{ marginTop: 4 }}>Class notes</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            {fmtShortDay(c.starts_at)}, {fmtTime(c.starts_at)} · {c.duration_min} min
            {c.programs ? ` · ${c.programs.name}` : ""}
            {c.kind === "batch" ? ` · group class${c.title ? `: ${c.title}` : ""}` : ""}
          </p>
        </div>
      </div>
      {!students.length ? (
        <Card>
          <p className="muted">No students were in this class, so there is nothing to write.</p>
        </Card>
      ) : null}
      {students.map((e) => {
        const student = e.students!;
        const log = logs.data.find((l) => l.student_id === student.id);
        const hw = homework.data.find((h) => h.student_id === student.id);
        const locked = Boolean(hw && (hw.submitted_at || hw.reviewed_at));
        return (
          <Card key={student.id} className="stack">
            <div className="row between">
              <h3>
                <Link href={`/admin/students/${student.id}`}>{student.full_name}</Link>
              </h3>
              <div className="row" style={{ gap: 6 }}>
                <Chip tone={e.status === "attended" ? "good" : e.status === "scheduled" ? "warn" : "neutral"}>
                  {e.status === "scheduled" ? "Not marked yet" : ATTENDANCE_LABEL[e.status]}
                </Chip>
                {log ? <Chip tone="good">Notes saved</Chip> : null}
              </div>
            </div>
            <ActionForm action={saveClassNote} submitLabel={log ? "Save changes" : "Save notes"}>
              <input type="hidden" name="classId" value={c.id} />
              <input type="hidden" name="studentId" value={student.id} />
              <ATextArea
                name="covered"
                label="What did you cover?"
                rows={3}
                maxLength={4000}
                defaultValue={log?.covered_notes ?? ""}
                placeholder="G and D chords, strumming pattern 1, first verse of the song"
              />
              <ATextArea
                name="feedback"
                label="Feedback for the student"
                hint="The student and their family read this in the portal."
                rows={3}
                maxLength={4000}
                defaultValue={log?.feedback ?? ""}
                placeholder="Lovely clean chord changes today. Keep your wrist relaxed."
              />
              <ASelect
                name="lessonId"
                label="Lesson from the library (optional)"
                hint="The student gets this lesson in their portal if they don't have it yet."
                options={lessons}
                placeholder="No lesson"
                defaultValue={log?.sheet_music_id ?? ""}
              />
              {locked && hw ? (
                <div className="stack" style={{ gap: 4 }}>
                  <b className="small">Practice for next time</b>
                  <p className="small">
                    {hw.title}
                    {hw.submitted_at ? <span className="muted"> · handed in {fmtDate(hw.submitted_at)}</span> : null}
                  </p>
                  {hw.student_note ? <p className="small muted">Student: {hw.student_note}</p> : null}
                  {hw.reviewed_at ? (
                    <p className="small">
                      Your review: {[ratingLabel(hw.rating), hw.feedback].filter(Boolean).join(" · ")}
                    </p>
                  ) : (
                    <p className="small">
                      <Link href="/admin/teaching#review">Review it on Teaching</Link>
                    </p>
                  )}
                </div>
              ) : (
                <details className="disclose" open={Boolean(hw)}>
                  <summary>Practice for next time</summary>
                  <div className="stack">
                    <AInput name="practiceTitle" label="Practice task" maxLength={200} defaultValue={hw?.title ?? ""} placeholder="Switch G to D 20 times a day" />
                    <ATextArea name="practiceDetails" label="Details (optional)" rows={2} maxLength={4000} defaultValue={hw?.details ?? ""} />
                    <AInput
                      name="practiceDue"
                      label="Due date (optional)"
                      hint="Leave empty to make it due at the next class."
                      type="date"
                      defaultValue={hw?.due_at ? istDate(new Date(hw.due_at)) : ""}
                    />
                  </div>
                </details>
              )}
            </ActionForm>
          </Card>
        );
      })}
    </>
  );
}

export default function ClassNotesPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={1} />}>
      <ClassNotes params={params} />
    </Suspense>
  );
}
