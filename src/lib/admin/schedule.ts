/**
 * Pure scheduling helpers: outcome labels, session-use counting, reminder
 * text and friendly messages for errors raised by the admin functions.
 */

import { formatInr } from "@/lib/public/pricing";
import { fmtMonth, fmtShortDay, fmtTime } from "./time";

export type AttendanceStatus = "scheduled" | "attended" | "no_show" | "cancelled_by_nxd" | "cancelled_by_student";
export type ClassStatus = "scheduled" | "completed" | "cancelled_by_nxd" | "cancelled_by_student";
export type Outcome = AttendanceStatus;

export const ATTENDANCE_LABEL: Record<AttendanceStatus, string> = {
  scheduled: "Scheduled",
  attended: "Attended",
  no_show: "No-show",
  cancelled_by_nxd: "Cancelled by NXD",
  cancelled_by_student: "Cancelled by student",
};

export const OUTCOME_HELP: Record<Exclude<Outcome, "scheduled">, string> = {
  attended: "Uses a session.",
  no_show: "Uses a session.",
  cancelled_by_student: "Uses a session if cancelled less than the notice period before class.",
  cancelled_by_nxd: "Credited: doesn't use a session.",
};

export interface EnrollmentOutcome {
  status: AttendanceStatus;
  lateCancel: boolean;
}

/** Sessions used under the school rules: attended, no-show and late student cancels. */
export function sessionsUsed(rows: readonly EnrollmentOutcome[]): number {
  return rows.filter((r) => r.status === "attended" || r.status === "no_show" || (r.status === "cancelled_by_student" && r.lateCancel))
    .length;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

export interface ClassReminderInput {
  studentName: string;
  guardianName: string | null;
  programName: string | null;
  startsAt: string;
  meetUrl: string | null;
}

export function classReminderText(c: ClassReminderInput): string {
  const greet = firstName(c.guardianName ?? c.studentName);
  const what = c.programName ? `${c.programName} class` : "class";
  const whose = c.guardianName ? `${firstName(c.studentName)}'s ${what}` : `your ${what}`;
  const join = c.meetUrl ? ` Join here: ${c.meetUrl}` : "";
  return `Hi ${greet}, a reminder of ${whose} on ${fmtShortDay(c.startsAt)} at ${fmtTime(c.startsAt)} IST.${join} See you there! - Music Lessons by NXD`;
}

export interface PaymentInstructions {
  upiId: string | null;
  payeeName: string | null;
  note: string | null;
}

export interface InvoiceReminderInput {
  studentName: string;
  guardianName: string | null;
  month: string | null;
  balance: number;
  number: string | null;
  pay: PaymentInstructions;
}

export function invoiceReminderText(i: InvoiceReminderInput): string {
  const greet = firstName(i.guardianName ?? i.studentName);
  const period = i.month ? ` for ${fmtMonth(i.month)}` : "";
  const ref = i.number ? ` (invoice ${i.number})` : "";
  const upi = i.pay.upiId ? ` Pay by UPI to ${i.pay.upiId}${i.pay.payeeName ? ` (${i.pay.payeeName})` : ""}.` : "";
  const note = i.pay.note ? ` ${i.pay.note}.` : "";
  return `Hi ${greet}, ${firstName(i.studentName)}'s NXD lesson fee${period} is ${formatInr(i.balance)}${ref}.${upi}${note} Thank you! - Music Lessons by NXD`.replace(
    /\.\./g,
    ".",
  );
}

/** Errors raised by the admin_* database functions, in plain language. */
const RPC_MESSAGES: Record<string, string> = {
  forbidden: "Only admins can do this. Sign in again.",
  not_found: "That class no longer exists. Refresh the page.",
  invalid_range: "Choose a date range of up to two months.",
  invalid_amount: "Enter an amount above ₹0.",
  invalid_allocations: "Split the payment across at least one student, with amounts above ₹0.",
  allocations_exceed_amount: "The split adds up to more than the payment.",
  student_not_in_family: "Every student in the split must belong to this family.",
  invoice_mismatch: "That invoice belongs to a different student.",
  invoice_not_open: "That invoice is already paid or void. Refresh the page.",
  class_in_past: "Pick a time in the future.",
  class_in_future: "You can mark attendance once the class has started.",
  class_not_scheduled: "Only scheduled classes can be moved. Undo the outcome first.",
  invalid_duration: "Class length must be 15 to 180 minutes.",
  invalid_meet_url: "Paste the full Meet link, starting with https://",
  invalid_kind: "Choose a 1-on-1 or trial class.",
  invalid_outcome: "Choose what happened.",
  teacher_busy: "That teacher already has a class at that time.",
  request_not_pending: "That reschedule request was already answered.",
};

export function rpcErrorMessage(message: string | undefined, fallback: string): string {
  return (message && RPC_MESSAGES[message]) ?? fallback;
}

export function inr(amount: number | null | undefined): string {
  return amount === null || amount === undefined ? "—" : formatInr(amount);
}
