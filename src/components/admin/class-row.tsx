import { Chip, type Tone } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { AClashOverride, ActionForm, AInput, ASelect } from "./action-form";
import { WaReminder } from "./wa-reminder";
import { rescheduleClass, setClassOutcome } from "@/lib/admin/schedule-actions";
import { SESSION_LENGTHS } from "@/lib/admin/core-schemas";
import { ATTENDANCE_LABEL, OUTCOME_HELP, classReminderText, type AttendanceStatus } from "@/lib/admin/schedule";
import { fmtShortDay, fmtTime, toIstInput } from "@/lib/admin/time";
import { whatsappLink } from "@/lib/whatsapp";

export interface ClassRowData {
  id: string;
  starts_at: string;
  duration_min: number;
  status: "scheduled" | "completed" | "cancelled_by_nxd" | "cancelled_by_student";
  kind: "batch" | "one_on_one" | "trial";
  meet_url: string | null;
  title: string | null;
  rescheduled_from: string | null;
  teachers: { name: string } | null;
  programs: { name: string } | null;
  lesson_logs: { student_id: string }[];
  enrollments: {
    status: AttendanceStatus;
    late_cancel: boolean;
    students: { id: string; full_name: string; guardian_name: string | null; contact_phone: string | null } | null;
  }[];
}

const TONE: Record<AttendanceStatus, Tone> = {
  scheduled: "brand",
  attended: "good",
  no_show: "bad",
  cancelled_by_nxd: "neutral",
  cancelled_by_student: "warn",
};

/** Who the class is for, as shown in lists. */
export function classWho(c: Pick<ClassRowData, "enrollments" | "title">): string {
  const names = c.enrollments.map((e) => e.students?.full_name).filter((n): n is string => Boolean(n));
  return names.length ? names.join(", ") : (c.title ?? "Class");
}

const OUTCOMES = ["attended", "no_show", "cancelled_by_student", "cancelled_by_nxd"] as const;

/**
 * One class with the admin actions that fit its state: reminder and move for
 * upcoming classes, attendance for started ones, undo for marked ones.
 */
export function ClassRow({ c, showDate = false, now }: { c: ClassRowData; showDate?: boolean; now: Date }) {
  const enrollment = c.enrollments[0];
  const student = enrollment?.students ?? null;
  const started = new Date(c.starts_at) <= now;
  const scheduled = c.status === "scheduled";
  const outcome = enrollment?.status ?? (scheduled ? "scheduled" : null);
  const outcomes = OUTCOMES.filter((o) => started || o.startsWith("cancelled"));

  return (
    <div className="li">
      <div className="grow">
        <b>
          {showDate ? `${fmtShortDay(c.starts_at)}, ` : ""}
          {fmtTime(c.starts_at)}
        </b>{" "}
        <span className="muted small">
          · {c.duration_min} min{c.kind === "trial" ? " · trial" : ""}
        </span>
        <div className="small">
          {classWho(c)}
          {c.programs ? <span className="muted"> · {c.programs.name}</span> : null}
          {c.teachers ? <span className="muted"> · {c.teachers.name}</span> : null}
        </div>
        {c.rescheduled_from ? <div className="muted small">Moved from {fmtShortDay(c.rescheduled_from)}, {fmtTime(c.rescheduled_from)}</div> : null}
        {scheduled && !c.meet_url ? <div className="small" style={{ color: "var(--warn)" }}>No Meet link</div> : null}
      </div>
      <div className="actions">
        {outcome && (outcome !== "scheduled" || started) ? (
          <Chip tone={TONE[outcome]}>
            {outcome === "scheduled" ? "Needs marking" : ATTENDANCE_LABEL[outcome]}
            {enrollment?.late_cancel ? " (late, uses a session)" : ""}
          </Chip>
        ) : null}
        {started && c.enrollments.some((e) => e.status === "attended") ? (
          <LinkButton href={`/admin/teaching/${c.id}`} size="sm" variant={c.lesson_logs.length ? "ghost" : "default"}>
            {c.lesson_logs.length ? "Edit notes" : "Write notes"}
            <span className="sr-only"> for {classWho(c)}</span>
          </LinkButton>
        ) : null}
        {scheduled && !started && student ? (
          <WaReminder
            href={whatsappLink(
              student.contact_phone,
              classReminderText({
                studentName: student.full_name,
                guardianName: student.guardian_name,
                programName: c.programs?.name ?? null,
                startsAt: c.starts_at,
                meetUrl: c.meet_url,
              }),
            )}
            target={{ kind: "class", classId: c.id, studentId: student.id }}
            to={student.guardian_name ?? student.full_name}
          />
        ) : null}
        {scheduled && c.meet_url && !started ? (
          <a className="btn btn-sm btn-ghost" href={c.meet_url} target="_blank" rel="noopener noreferrer">
            Meet<span className="sr-only"> link for {classWho(c)} (opens in a new tab)</span>
          </a>
        ) : null}
        {scheduled && !started ? (
          <details>
            <summary className="btn btn-sm">Move</summary>
            <div className="popover">
              <ActionForm action={rescheduleClass} submitLabel="Move class" size="sm" pendingLabel="Moving…">
                <input type="hidden" name="classId" value={c.id} />
                <AInput name="startsAt" label="New date and time (IST)" type="datetime-local" defaultValue={toIstInput(c.starts_at)} required />
                <ASelect
                  name="duration"
                  label="Length"
                  options={SESSION_LENGTHS.map((n) => ({ value: String(n), label: `${n} min` }))}
                  defaultValue={String(c.duration_min)}
                />
                <AInput name="meetUrl" label="Meet link (optional)" type="url" placeholder="Keep the current link" />
                <AClashOverride />
                <p className="muted small">Only this class moves. The weekly slot stays the same.</p>
              </ActionForm>
            </div>
          </details>
        ) : null}
        {scheduled ? (
          <details>
            <summary className="btn btn-sm">{started ? "Mark" : "Cancel"}</summary>
            <div className="popover">
              <ActionForm action={setClassOutcome} submitLabel="Save" size="sm" pendingLabel="Saving…">
                <input type="hidden" name="classId" value={c.id} />
                <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0, gap: 4 }}>
                  <legend className="small" style={{ fontWeight: 600, marginBottom: 4 }}>
                    What happened?
                  </legend>
                  {outcomes.map((o, i) => (
                    <label key={o} className="check" style={{ alignItems: "flex-start" }}>
                      <input type="radio" name="outcome" value={o} defaultChecked={i === 0} style={{ marginTop: 3 }} />
                      <span>
                        {ATTENDANCE_LABEL[o]}
                        <span className="muted small" style={{ display: "block" }}>
                          {OUTCOME_HELP[o]}
                        </span>
                      </span>
                    </label>
                  ))}
                </fieldset>
                <AInput name="reason" label="Reason (for cancels, optional)" />
              </ActionForm>
            </div>
          </details>
        ) : (
          <ActionForm action={setClassOutcome} submitLabel="Undo" variant="ghost" size="sm" inline pendingLabel="Undoing…">
            <input type="hidden" name="classId" value={c.id} />
            <input type="hidden" name="outcome" value="scheduled" />
          </ActionForm>
        )}
      </div>
    </div>
  );
}

export const CLASS_ROW_SELECT =
  "id, starts_at, duration_min, status, kind, meet_url, title, rescheduled_from, teachers(name), programs(name), lesson_logs(student_id), enrollments(status, late_cancel, students(id, full_name, guardian_name, contact_phone))";
