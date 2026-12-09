import { z } from "zod";
import { firstName, inr } from "./schedule";
import { fmtDate, fmtMonth, isDateString } from "./time";

const trimmed = (max: number) => z.string().trim().max(max, { message: `Use ${max} characters or fewer.` });
const optionalText = (max: number) => trimmed(max).transform((v) => (v === "" ? null : v));
const uuid = z.uuid({ message: "Something went wrong. Refresh and try again." });
const optionalUuid = z.union([z.literal("").transform(() => null), uuid]);
const optionalDate = z.union([
  z.literal("").transform(() => null),
  z.string().trim().refine(isDateString, { message: "Pick a date." }),
]);

/** One student's notes for one class, as the admin fills them in. */
export const classNoteSchema = z
  .object({
    classId: uuid,
    studentId: uuid,
    covered: optionalText(4000),
    feedback: optionalText(4000),
    lessonId: optionalUuid,
    practiceTitle: optionalText(200),
    practiceDetails: optionalText(4000),
    practiceDue: optionalDate,
  })
  .superRefine((v, ctx) => {
    if (!v.covered && !v.feedback && !v.lessonId && !v.practiceTitle) {
      ctx.addIssue({ code: "custom", path: ["covered"], message: "Write what you covered, some feedback or a practice task." });
    }
    if (!v.practiceTitle && (v.practiceDetails || v.practiceDue)) {
      ctx.addIssue({ code: "custom", path: ["practiceTitle"], message: "Give the practice task a short name." });
    }
  });
export type ClassNoteInput = z.output<typeof classNoteSchema>;

export const RATINGS = [
  { value: "5", label: "Excellent" },
  { value: "4", label: "Very good" },
  { value: "3", label: "Good" },
  { value: "2", label: "Needs more practice" },
  { value: "1", label: "Let's go over it again" },
] as const;

export function ratingLabel(rating: number | null | undefined): string | null {
  return RATINGS.find((r) => r.value === String(rating))?.label ?? null;
}

export const reviewSchema = z
  .object({
    id: uuid,
    rating: z.union([z.literal("").transform(() => null), z.enum(["1", "2", "3", "4", "5"]).transform(Number)]),
    feedback: optionalText(4000),
  })
  .refine((v) => v.rating !== null || v.feedback !== null, { path: ["feedback"], message: "Pick how it went or write a comment." });

/** Turns database errors from admin_save_class_note into plain words. */
export function noteErrorMessage(message: string): string {
  if (message.includes("not_in_class")) return "This student isn't booked into this class. Refresh the page.";
  if (message.includes("unknown_lesson")) return "That lesson was archived or deleted. Pick another one.";
  if (message.includes("empty_note")) return "Write what you covered, some feedback or a practice task.";
  if (message.includes("too_long")) return "One of the boxes is too long. Shorten it and try again.";
  return "Couldn't save. Check your connection and try again.";
}

export interface ReportClass {
  startsAt: string;
  attendance: string;
  covered: string | null;
  feedback: string | null;
  lessonTitle: string | null;
}

export interface MonthReport {
  studentName: string;
  month: string;
  classes: readonly ReportClass[];
  practice: readonly { title: string; done: boolean }[];
  paidInr: number;
}

/** A short monthly report for parents, ready to send on WhatsApp. */
export function monthReportText(r: MonthReport): string {
  const name = firstName(r.studentName);
  const attended = r.classes.filter((c) => c.attendance === "Attended").length;
  const lines = [`Hi! Here is ${name}'s music report for ${fmtMonth(r.month)} from NXD.`, "", `Classes attended: ${attended} of ${r.classes.length}`];
  const notes = r.classes.filter((c) => c.covered || c.feedback || c.lessonTitle);
  if (notes.length) {
    lines.push("", "What we worked on:");
    for (const c of notes) {
      const what = [c.lessonTitle, c.covered].filter(Boolean).join(": ");
      lines.push(`• ${fmtDate(c.startsAt)}${what ? ` – ${what}` : ""}`);
      if (c.feedback) lines.push(`  Teacher: ${c.feedback}`);
    }
  }
  if (r.practice.length) {
    const done = r.practice.filter((p) => p.done).length;
    lines.push("", `Practice tasks handed in: ${done} of ${r.practice.length}`);
  }
  if (r.paidInr > 0) lines.push("", `Paid this month: ${inr(r.paidInr)}`);
  lines.push("", "Thank you!");
  return lines.join("\n");
}

/** Classes from this many days back are checked for missing notes. */
export const NOTE_WINDOW_DAYS = 14;

export interface NoteCheckClass {
  enrollments: { status: string; students: { id: string; full_name: string } | null }[];
  lesson_logs: { student_id: string }[];
}

/** Names of students in a past class who attended (or aren't marked yet) and have no note. */
export function studentsMissingNotes(c: NoteCheckClass): string[] {
  const written = new Set(c.lesson_logs.map((l) => l.student_id));
  return c.enrollments
    .filter((e) => e.students && (e.status === "attended" || e.status === "scheduled") && !written.has(e.students.id))
    .map((e) => e.students!.full_name);
}
