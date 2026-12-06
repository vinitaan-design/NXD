import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { trackFor, type Track } from "./rules";

export type StudentStatus = "lead" | "trial" | "active" | "paused" | "payment_pending" | "recheck" | "inactive";

export interface FamilyStudent {
  id: string;
  name: string;
  status: StudentStatus;
  programId: number | null;
  programName: string | null;
  instrument: string | null;
  track: Track;
  grade: string | null;
  level: string | null;
  goals: string | null;
  ageBand: string | null;
  guardianName: string | null;
  contactPhone: string | null;
  consentShowcase: boolean;
  consentRecording: boolean;
  createdAt: string;
}

export interface Family {
  householdId: string | null;
  name: string | null;
  students: FamilyStudent[];
}

/** Statuses that come with live classes (the student is on a paid plan or trial). */
export const LIVE_STATUSES: readonly StudentStatus[] = ["active", "payment_pending", "trial"];

/** The signed-in family and its students, read once per request. RLS limits rows to the caller's own. */
export const getFamily = cache(async (): Promise<{ ok: true; data: Family } | { ok: false }> => {
  const supabase = await createClient();
  const [household, students] = await Promise.all([
    supabase.from("households").select("id, name").maybeSingle(),
    supabase
      .from("students")
      .select(
        "id, full_name, status, program_id, grade, level, goals, age_band, guardian_name, contact_phone, consent_showcase, consent_recording, created_at, programs(name, instrument)",
      )
      .order("created_at", { ascending: true })
      .limit(20),
  ]);
  if (household.error || students.error) return { ok: false };
  return {
    ok: true,
    data: {
      householdId: household.data?.id ?? null,
      name: household.data?.name ?? null,
      students: students.data.map((s) => ({
        id: s.id,
        name: s.full_name,
        status: s.status,
        programId: s.program_id,
        programName: s.programs?.name ?? null,
        instrument: s.programs?.instrument ?? null,
        track: trackFor(s.programs?.instrument),
        grade: s.grade,
        level: s.level,
        goals: s.goals,
        ageBand: s.age_band,
        guardianName: s.guardian_name,
        contactPhone: s.contact_phone,
        consentShowcase: s.consent_showcase,
        consentRecording: s.consent_recording,
        createdAt: s.created_at,
      })),
    },
  };
});

export interface PortalClass {
  id: string;
  kind: "batch" | "one_on_one" | "trial";
  title: string;
  startsAt: string;
  durationMin: number;
  status: "scheduled" | "completed" | "cancelled_by_nxd" | "cancelled_by_student";
  meetUrl: string | null;
  teacherName: string | null;
  programName: string | null;
  /** Students in the family booked into this class, with their attendance. */
  students: { id: string; name: string; attendance: string }[];
  pendingRequest: { id: string; requestedSlot: string } | null;
  /** True for group classes shown to free accounts without a link. */
  locked: boolean;
}

/** The family's classes in [from, to), with booked students and open reschedule requests. */
export async function getFamilyClasses(from: string, to: string, limit = 200): Promise<{ ok: true; data: PortalClass[] } | { ok: false }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("classes")
    .select(
      "id, kind, title, starts_at, duration_min, status, meet_url, teachers(name), programs(name), enrollments(student_id, status, students(full_name)), reschedule_requests(id, status, requested_slot)",
    )
    .gte("starts_at", from)
    .lt("starts_at", to)
    .order("starts_at", { ascending: true })
    .limit(limit);
  if (error) return { ok: false };
  return {
    ok: true,
    data: data.map((c) => {
      const pending = c.reschedule_requests.find((r) => r.status === "pending");
      return {
        id: c.id,
        kind: c.kind,
        title: c.title ?? (c.programs?.name ? `${c.programs.name} class` : "Class"),
        startsAt: c.starts_at,
        durationMin: c.duration_min,
        status: c.status,
        meetUrl: c.meet_url,
        teacherName: c.teachers?.name ?? null,
        programName: c.programs?.name ?? null,
        students: c.enrollments.map((e) => ({ id: e.student_id, name: e.students?.full_name ?? "", attendance: e.status })),
        pendingRequest: pending ? { id: pending.id, requestedSlot: pending.requested_slot } : null,
        locked: false,
      };
    }),
  };
}

/** Group classes on the school timetable, without Meet links (for free accounts). */
export async function getTimetable(from: string, to: string): Promise<{ ok: true; data: PortalClass[] } | { ok: false }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("school_timetable", { p_from: from, p_to: to });
  if (error) return { ok: false };
  return {
    ok: true,
    data: data.map((c) => ({
      id: c.id,
      kind: "batch",
      title: c.title,
      startsAt: c.starts_at,
      durationMin: c.duration_min,
      status: "scheduled",
      meetUrl: null,
      teacherName: c.teacher_name,
      programName: c.program_name,
      students: [],
      pendingRequest: null,
      locked: true,
    })),
  };
}

export interface PaymentDetails {
  upiId: string | null;
  payeeName: string | null;
  note: string | null;
}

export async function getPaymentDetails(): Promise<PaymentDetails> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("payment_instructions");
  const v = data && typeof data === "object" && !Array.isArray(data) ? data : {};
  const str = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : null);
  return { upiId: str(v.upi_id), payeeName: str(v.payee_name), note: str(v.note) };
}

export interface PortalInvoice {
  id: string;
  number: string | null;
  month: string | null;
  createdAt: string;
  dueOn: string | null;
  amount: number;
  discount: number;
  paid: number;
  balance: number;
  status: "draft" | "open" | "paid" | "partially_paid" | "void" | "uncollectible";
  studentName: string | null;
  programName: string | null;
  reportedPaidAt: string | null;
  notes: string | null;
}

function toInvoice(i: {
  id: string;
  number: string | null;
  month: string | null;
  created_at: string;
  due_on: string | null;
  amount_inr: number;
  discount_inr: number;
  status: PortalInvoice["status"];
  reported_paid_at: string | null;
  notes: string | null;
  students: { full_name: string } | null;
  programs: { name: string } | null;
  payment_allocations: { amount_inr: number }[];
}): PortalInvoice {
  const paid = i.payment_allocations.reduce((s, a) => s + a.amount_inr, 0);
  return {
    id: i.id,
    number: i.number,
    month: i.month,
    createdAt: i.created_at,
    dueOn: i.due_on,
    amount: i.amount_inr,
    discount: i.discount_inr,
    paid,
    balance: i.status === "paid" || i.status === "void" ? 0 : Math.max(0, Math.round((i.amount_inr - i.discount_inr - paid) * 100) / 100),
    status: i.status,
    studentName: i.students?.full_name ?? null,
    programName: i.programs?.name ?? null,
    reportedPaidAt: i.reported_paid_at,
    notes: i.notes,
  };
}

const INVOICE_COLUMNS =
  "id, number, month, created_at, due_on, amount_inr, discount_inr, status, reported_paid_at, notes, students(full_name), programs(name), payment_allocations(amount_inr)";

/** The family's invoices, newest first (drafts are hidden). */
export async function getInvoices(limit = 48): Promise<{ ok: true; data: PortalInvoice[] } | { ok: false }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("invoices")
    .select(INVOICE_COLUMNS)
    .neq("status", "draft")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) return { ok: false };
  return { ok: true, data: data.map(toInvoice) };
}

export async function getInvoice(id: string): Promise<PortalInvoice | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("invoices").select(INVOICE_COLUMNS).eq("id", id).neq("status", "draft").maybeSingle();
  return data ? toInvoice(data) : null;
}
