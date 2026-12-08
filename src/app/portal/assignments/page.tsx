import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionForm, ATextArea } from "@/components/admin/action-form";
import { PaidGate } from "@/components/portal/paid-gate";
import { Stars } from "@/components/site/stars";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtDate } from "@/lib/admin/time";
import { ratingLabel } from "@/lib/admin/teaching";
import { submitHomework } from "@/lib/portal/actions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Homework" };

async function Homework() {
  const viewer = await requireStudent();
  if (viewer.tier === "free") return <PaidGate section="assignments" />;
  const now = new Date().toISOString();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("homework")
    .select("id, title, details, due_at, submitted_at, student_note, rating, feedback, reviewed_at, created_at, students(full_name), sheet_music(id, title)")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) return <ErrorState title="Homework didn't load">Refresh the page to try again.</ErrorState>;
  const reviewed = (h: (typeof data)[number]) => h.reviewed_at !== null || h.feedback !== null || h.rating !== null;
  const todo = data.filter((h) => !h.submitted_at && !reviewed(h)).sort((a, b) => (a.due_at ?? "9").localeCompare(b.due_at ?? "9"));
  const waiting = data.filter((h) => h.submitted_at && !reviewed(h));
  const done = data.filter(reviewed);

  const header = (h: (typeof data)[number]) => (
    <div className="grow">
      <b>{h.title}</b>
      <div className="muted small">
        {h.students?.full_name.split(" ")[0]}
        {h.sheet_music ? (
          <>
            {" · "}
            <Link href={`/portal/lessons/${h.sheet_music.id}`}>{h.sheet_music.title}</Link>
          </>
        ) : null}
        {h.due_at ? ` · due ${fmtDate(h.due_at)}` : ""}
      </div>
      {h.details ? <p className="small" style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{h.details}</p> : null}
    </div>
  );

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Homework</h2>
          <p className="muted small">Practice your teacher sets after class. When it is done, hand it in with a note on how it went.</p>
        </div>
      </div>
      {!data.length ? (
        <EmptyState title="No homework yet">
          <p>Your teacher adds practice work after each class. It shows up here with a due date.</p>
        </EmptyState>
      ) : null}
      {todo.length ? (
        <Card className="stack">
          <h3>To do</h3>
          <div className="list">
            {todo.map((h) => (
              <div key={h.id} className="li" style={{ alignItems: "flex-start" }}>
                {header(h)}
                <div className="stack" style={{ minWidth: 240, flex: 1 }}>
                  {h.due_at && h.due_at < now ? <Chip tone="warn">Overdue</Chip> : <Chip tone="warn">To do</Chip>}
                  <details className="disclose">
                    <summary>Hand it in</summary>
                    <ActionForm action={submitHomework} submitLabel="Hand in" pendingLabel="Sending…">
                      <input type="hidden" name="id" value={h.id} />
                      <ATextArea name="note" label="Note for your teacher" rows={3} maxLength={2000} required placeholder="How did it go? Where did you get stuck?" />
                    </ActionForm>
                  </details>
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
      {waiting.length ? (
        <Card className="stack">
          <h3>Handed in</h3>
          <div className="list">
            {waiting.map((h) => (
              <div key={h.id} className="li">
                {header(h)}
                <div className="stack" style={{ gap: 4, maxWidth: 360 }}>
                  <Chip tone="brand">Waiting for review</Chip>
                  {h.student_note ? <span className="small">You: {h.student_note}</span> : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
      {done.length ? (
        <Card className="stack">
          <h3>Reviewed</h3>
          <div className="list">
            {done.map((h) => (
              <div key={h.id} className="li">
                {header(h)}
                <div className="stack" style={{ gap: 4, maxWidth: 420 }}>
                  {h.rating ? (
                    <span className="row" style={{ gap: 6 }}>
                      <Stars rating={h.rating} />
                      <span className="small">{ratingLabel(h.rating)}</span>
                    </span>
                  ) : (
                    <Chip tone="good">Reviewed</Chip>
                  )}
                  {h.student_note ? <span className="small muted">You: {h.student_note}</span> : null}
                  {h.feedback ? (
                    <span className="small" style={{ color: "var(--good)" }}>
                      Teacher: {h.feedback}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </>
  );
}

export default function HomeworkPage() {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Homework />
    </Suspense>
  );
}
