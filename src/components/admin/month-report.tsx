import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/states";
import { createClient } from "@/lib/supabase/server";
import { ATTENDANCE_LABEL, inr, type AttendanceStatus } from "@/lib/admin/schedule";
import { monthReportText, ratingLabel, type ReportClass } from "@/lib/admin/teaching";
import { addMonths, fmtMonth, fmtShortDay, fmtTime, monthRange, monthStart } from "@/lib/admin/time";
import { whatsappLink } from "@/lib/whatsapp";

const TONE: Record<AttendanceStatus, "good" | "bad" | "warn" | "neutral" | "brand"> = {
  scheduled: "brand",
  attended: "good",
  no_show: "bad",
  cancelled_by_nxd: "neutral",
  cancelled_by_student: "warn",
};

/**
 * One student's month on one card: every class with what was covered and the
 * feedback given, practice set that month, and payments. Admins can send it
 * to the family on WhatsApp.
 */
export async function MonthReport({ studentId, month, basePath }: { studentId: string; month: string; basePath: string }) {
  const supabase = await createClient();
  const { from, to } = monthRange(month);
  const [student, classes, logs, practice, summary] = await Promise.all([
    supabase.from("students").select("full_name, contact_phone").eq("id", studentId).maybeSingle(),
    supabase
      .from("classes")
      .select("id, starts_at, enrollments!inner(student_id, status)")
      .eq("enrollments.student_id", studentId)
      .gte("starts_at", from)
      .lt("starts_at", to)
      .order("starts_at"),
    supabase
      .from("lesson_logs")
      .select("class_id, covered_notes, feedback, sheet_music(title), classes!inner(starts_at)")
      .eq("student_id", studentId)
      .gte("classes.starts_at", from)
      .lt("classes.starts_at", to),
    supabase
      .from("homework")
      .select("id, title, due_at, submitted_at, reviewed_at, rating, feedback, created_at")
      .eq("student_id", studentId)
      .gte("created_at", from)
      .lt("created_at", to)
      .order("created_at"),
    supabase.rpc("admin_month_summary", { p_month: month }),
  ]);
  if (student.error || classes.error || logs.error || practice.error) {
    return <ErrorState title="The monthly report didn't load">Refresh the page to try again.</ErrorState>;
  }
  if (!student.data) return null;
  const paid = summary.data?.find((r) => r.student_id === studentId)?.paid_inr ?? 0;
  const thisMonth = monthStart(new Date());
  const months = [-2, -1, 0].map((n) => addMonths(thisMonth, n));
  const rows: (ReportClass & { id: string; status: AttendanceStatus })[] = classes.data.map((c) => {
    const e = c.enrollments[0];
    const status: AttendanceStatus = e?.status ?? "scheduled";
    const log = logs.data.find((l) => l.class_id === c.id);
    return {
      id: c.id,
      status,
      startsAt: c.starts_at,
      attendance: ATTENDANCE_LABEL[status],
      covered: log?.covered_notes ?? null,
      feedback: log?.feedback ?? null,
      lessonTitle: log?.sheet_music?.title ?? null,
    };
  });
  const past = rows.filter((r) => r.status !== "scheduled");
  const text = monthReportText({
    studentName: student.data.full_name,
    month,
    classes: past,
    practice: practice.data.map((p) => ({ title: p.title, done: Boolean(p.submitted_at) })),
    paidInr: paid,
  });
  const share = whatsappLink(student.data.contact_phone, text);

  return (
    <Card className="stack" id="report">
      <div className="row between">
        <h3>Monthly report</h3>
        <nav className="row small" aria-label="Report month" style={{ gap: 8 }}>
          {months.map((m) => (
            <Link key={m} href={`${basePath}?report=${m.slice(0, 7)}#report`} aria-current={m === month ? "true" : undefined}>
              {fmtMonth(m).split(" ")[0]}
            </Link>
          ))}
        </nav>
      </div>
      <p className="small muted">
        {fmtMonth(month)}: {rows.filter((r) => r.status === "attended").length} attended of {rows.length} classes ·{" "}
        {logs.data.length} with notes · {practice.data.length} practice tasks · {inr(paid)} paid
      </p>
      {rows.length ? (
        <div className="list">
          {rows.map((r) => (
            <div key={r.id} className="li" style={{ alignItems: "flex-start" }}>
              <div className="grow">
                <b className="small">
                  {fmtShortDay(r.startsAt)}, {fmtTime(r.startsAt)}
                </b>
                {r.lessonTitle || r.covered ? (
                  <p className="small" style={{ whiteSpace: "pre-wrap" }}>
                    {[r.lessonTitle, r.covered].filter(Boolean).join(": ")}
                  </p>
                ) : null}
                {r.feedback ? <p className="small muted">Feedback: {r.feedback}</p> : null}
              </div>
              <div className="actions">
                <Chip tone={TONE[r.status]}>{r.status === "scheduled" ? "Upcoming or not marked" : r.attendance}</Chip>
                {r.status === "attended" ? (
                  <LinkButton href={`/admin/teaching/${r.id}`} size="sm" variant="ghost">
                    {r.covered || r.feedback || r.lessonTitle ? "Edit notes" : "Write notes"}
                  </LinkButton>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="muted small">No classes in {fmtMonth(month)}.</p>
      )}
      {practice.data.length ? (
        <div className="stack" style={{ gap: 4 }}>
          <b className="small">Practice set this month</b>
          {practice.data.map((p) => (
            <div key={p.id} className="row between small">
              <span>{p.title}</span>
              <span className="muted">
                {p.reviewed_at
                  ? `Reviewed${p.rating ? `: ${ratingLabel(p.rating)}` : ""}`
                  : p.submitted_at
                    ? "Handed in, waiting for review"
                    : "Not handed in"}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      {share ? (
        <div className="row" style={{ gap: 8 }}>
          <LinkButton href={share} external variant="brand" size="sm">
            Send report on WhatsApp
          </LinkButton>
          <span className="muted small">Opens WhatsApp with the report written out. Check it, then send.</span>
        </div>
      ) : (
        <p className="muted small">Add a phone number to send this report on WhatsApp.</p>
      )}
    </Card>
  );
}
