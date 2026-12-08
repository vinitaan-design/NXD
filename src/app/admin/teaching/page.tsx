import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { ActionForm, ASelect, ATextArea } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { reviewHomework } from "@/lib/admin/teaching-actions";
import { RATINGS } from "@/lib/admin/teaching";
import { fmtDate, fmtShortDay, fmtTime } from "@/lib/admin/time";

export const metadata: Metadata = { title: "Teaching" };

/** Classes this recent that have no notes yet are listed as "to write". */
const NOTE_WINDOW_DAYS = 14;

async function NotesToWrite() {
  await requireAdmin();
  const supabase = await createClient();
  const now = new Date();
  const since = new Date(now.getTime() - NOTE_WINDOW_DAYS * 86_400_000).toISOString();
  const { data, error } = await supabase
    .from("classes")
    .select("id, starts_at, kind, title, enrollments(status, students(id, full_name)), lesson_logs(student_id)")
    .gte("starts_at", since)
    .lt("starts_at", now.toISOString())
    .neq("status", "cancelled_by_nxd")
    .neq("status", "cancelled_by_student")
    .order("starts_at", { ascending: false })
    .limit(200);
  if (error) return <ErrorState title="Classes didn't load">Refresh the page to try again.</ErrorState>;
  const rows = data
    .map((c) => {
      const written = new Set(c.lesson_logs.map((l) => l.student_id));
      const missing = c.enrollments
        .filter((e) => e.students && (e.status === "attended" || e.status === "scheduled") && !written.has(e.students.id))
        .map((e) => e.students!.full_name);
      return { ...c, missing };
    })
    .filter((c) => c.missing.length > 0);

  if (!rows.length) {
    return (
      <Card>
        <p className="muted small">All caught up. Every class from the last {NOTE_WINDOW_DAYS} days has notes.</p>
      </Card>
    );
  }
  return (
    <Card className="stack">
      <p className="muted small">
        Classes from the last {NOTE_WINDOW_DAYS} days without notes, newest first. Students read your notes in their portal.
      </p>
      <div className="list">
        {rows.map((c) => (
          <div key={c.id} className="li">
            <div className="grow">
              <b>
                {fmtShortDay(c.starts_at)}, {fmtTime(c.starts_at)}
              </b>
              <div className="small">
                {c.missing.join(", ")}
                {c.kind === "batch" ? <span className="muted"> · group class{c.title ? `: ${c.title}` : ""}</span> : null}
              </div>
            </div>
            <LinkButton href={`/admin/teaching/${c.id}`} size="sm" variant="primary">
              Write notes
            </LinkButton>
          </div>
        ))}
      </div>
    </Card>
  );
}

async function ToReview() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("homework")
    .select("id, title, details, student_note, submitted_at, class_id, students(id, full_name), sheet_music(title)")
    .not("submitted_at", "is", null)
    .is("reviewed_at", null)
    .order("submitted_at")
    .limit(50);
  if (error) return <ErrorState title="Practice didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) {
    return (
      <Card>
        <p className="muted small">Nothing to review. When a student hands in a practice task it shows up here.</p>
      </Card>
    );
  }
  return (
    <Card className="stack">
      <div className="list">
        {data.map((h) => (
          <div key={h.id} className="li" style={{ alignItems: "flex-start" }}>
            <div className="grow">
              <b>{h.title}</b>
              <div className="muted small">
                {h.students ? <Link href={`/admin/students/${h.students.id}`}>{h.students.full_name}</Link> : "Student"}
                {h.sheet_music ? ` · ${h.sheet_music.title}` : ""}
                {h.submitted_at ? ` · handed in ${fmtDate(h.submitted_at)}` : ""}
              </div>
              {h.student_note ? (
                <p className="small" style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>
                  Student: {h.student_note}
                </p>
              ) : null}
            </div>
            <div style={{ minWidth: 260, flex: 1 }}>
              <ActionForm action={reviewHomework} submitLabel="Save review" pendingLabel="Saving…">
                <input type="hidden" name="id" value={h.id} />
                <ASelect name="rating" label="How did it go?" options={RATINGS} placeholder="Choose" />
                <ATextArea name="feedback" label="Comment for the student" rows={2} maxLength={4000} />
              </ActionForm>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

async function OpenPractice() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("homework")
    .select("id, title, due_at, class_id, students(id, full_name)")
    .is("submitted_at", null)
    .is("reviewed_at", null)
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(30);
  if (error) return <ErrorState title="Practice didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) return <p className="muted small">No open practice tasks.</p>;
  const now = new Date().toISOString();
  return (
    <Card>
      <div className="list">
        {data.map((h) => (
          <div key={h.id} className="li">
            <div className="grow">
              <b className="small">{h.title}</b>
              <div className="muted small">
                {h.students ? <Link href={`/admin/students/${h.students.id}`}>{h.students.full_name}</Link> : "Student"}
                {h.due_at ? ` · due ${fmtDate(h.due_at)}` : ""}
              </div>
            </div>
            {h.due_at && h.due_at < now ? <Chip tone="warn">Overdue</Chip> : <Chip>Not handed in</Chip>}
            {h.class_id ? (
              <LinkButton href={`/admin/teaching/${h.class_id}`} size="sm" variant="ghost">
                Edit
              </LinkButton>
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  );
}

async function RecentNotes() {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lesson_logs")
    .select("id, class_id, covered_notes, feedback, updated_at, students(id, full_name), classes(starts_at), sheet_music(title)")
    .order("updated_at", { ascending: false })
    .limit(15);
  if (error) return <ErrorState title="Notes didn't load">Refresh the page to try again.</ErrorState>;
  if (!data.length) {
    return (
      <EmptyState title="No class notes yet">
        <p>Pick a class above and write what you covered. Students see your notes and feedback in their portal.</p>
      </EmptyState>
    );
  }
  return (
    <Card>
      <div className="list">
        {data.map((n) => (
          <div key={n.id} className="li">
            <div className="grow">
              <b className="small">
                {n.students?.full_name ?? "Student"}
                {n.classes ? <span className="muted"> · {fmtShortDay(n.classes.starts_at)}</span> : null}
              </b>
              <p className="small" style={{ whiteSpace: "pre-wrap" }}>
                {[n.sheet_music?.title, n.covered_notes].filter(Boolean).join(": ")}
              </p>
              {n.feedback ? <p className="small muted">Feedback: {n.feedback}</p> : null}
            </div>
            <LinkButton href={`/admin/teaching/${n.class_id}`} size="sm" variant="ghost">
              Edit
            </LinkButton>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function TeachingPage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Teaching</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            After each class: write what you covered, give feedback and set practice. Review practice when students hand it in.
          </p>
        </div>
      </div>
      <h3>Write class notes</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <NotesToWrite />
      </Suspense>
      <h3 id="review" style={{ marginTop: 12 }}>
        Practice to review
      </h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <ToReview />
      </Suspense>
      <h3 style={{ marginTop: 12 }}>Practice not handed in yet</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <OpenPractice />
      </Suspense>
      <h3 style={{ marginTop: 12 }}>Recent notes</h3>
      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <RecentNotes />
      </Suspense>
    </>
  );
}
