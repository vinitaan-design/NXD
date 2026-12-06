"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import { fail, ok, parseForm } from "./action-result";
import {
  classReminderSchema,
  createClassSchema,
  generateClassesSchema,
  outcomeSchema,
  requestDeclineSchema,
  rescheduleSchema,
  slotCreateSchema,
  slotEndSchema,
} from "./core-schemas";
import { ATTENDANCE_LABEL, rpcErrorMessage } from "./schedule";
import { WEEKDAYS, fmtClock } from "./time";

function refreshSchedule(studentId?: string) {
  revalidatePath("/admin/schedule");
  revalidatePath("/admin");
  if (studentId) revalidatePath(`/admin/students/${studentId}`);
}

export async function addSlot(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(slotCreateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("program_id").eq("id", v.studentId).single();
  const { error } = await supabase.from("student_slots").insert({
    student_id: v.studentId,
    weekday: v.weekday,
    start_time: v.startTime,
    duration_min: v.duration,
    teacher_id: v.teacherId,
    program_id: student?.program_id ?? null,
    meet_url: v.meetUrl,
    valid_from: v.validFrom,
  });
  if (error) return fail("Couldn't save the weekly slot. Try again.");
  refreshSchedule(v.studentId);
  return ok(`Weekly slot added: ${WEEKDAYS[v.weekday]}s at ${fmtClock(v.startTime)}. Use "Make classes" on Scheduling to add them to the calendar.`);
}

/** Ends a weekly slot after a date and removes its scheduled classes after that date. */
export async function endSlot(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(slotEndSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: slot } = await supabase.from("student_slots").select("valid_from").eq("id", v.id).single();
  if (slot && v.validTo < slot.valid_from) {
    return { status: "error", message: "End it on or after the day it started.", fieldErrors: { validTo: "End it on or after the start." } };
  }
  const after = new Date(`${v.validTo}T00:00:00+05:30`);
  after.setUTCDate(after.getUTCDate() + 1);
  const { error: delError } = await supabase
    .from("classes")
    .delete()
    .eq("slot_id", v.id)
    .eq("status", "scheduled")
    .gte("starts_at", after.toISOString());
  if (delError) return fail("Couldn't remove the later classes. Try again.");
  const { error } = await supabase.from("student_slots").update({ valid_to: v.validTo }).eq("id", v.id);
  if (error) return fail("Couldn't end the slot. Try again.");
  refreshSchedule(v.studentId);
  return ok("Weekly slot ended. Classes after that day were removed.");
}

export async function generateClasses(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(generateClassesSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_generate_classes", { p_from: parsed.data.from, p_to: parsed.data.to });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't make the classes. Try again."));
  const row = data[0];
  refreshSchedule();
  if (!row) return ok("No weekly slots in those dates.");
  const extra = row.skipped ? ` ${row.skipped} already existed or clashed with another class.` : "";
  return ok(`${row.created} class${row.created === 1 ? "" : "es"} added to the calendar.${extra}`);
}

export async function createClass(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(createClassSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_create_class", {
    p_student_id: v.studentId,
    p_kind: v.kind,
    p_starts_at: v.startsAt,
    p_duration_min: v.duration,
    p_teacher_id: v.teacherId ?? undefined,
    p_meet_url: v.meetUrl ?? undefined,
  });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't schedule the class. Try again."));
  refreshSchedule(v.studentId);
  return ok("Class scheduled.");
}

export async function rescheduleClass(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(rescheduleSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reschedule_class", {
    p_class_id: v.classId,
    p_starts_at: v.startsAt,
    p_duration_min: v.duration ?? undefined,
    p_meet_url: v.meetUrl ?? undefined,
    p_request_id: v.requestId ?? undefined,
  });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't move the class. Try again."));
  refreshSchedule();
  return ok("Class moved. Send the student a reminder with the new time.");
}

export async function setClassOutcome(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(outcomeSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_class_outcome", {
    p_class_id: v.classId,
    p_outcome: v.outcome,
    p_reason: v.reason ?? undefined,
  });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't save. Try again."));
  refreshSchedule();
  revalidatePath("/admin/students");
  return ok(v.outcome === "scheduled" ? "Back to scheduled." : `Marked: ${ATTENDANCE_LABEL[v.outcome].toLowerCase()}.`);
}

export async function declineRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(requestDeclineSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("reschedule_requests")
    .update({ status: "denied", decided_by: viewer.userId, decided_at: new Date().toISOString() })
    .eq("id", parsed.data.requestId)
    .eq("status", "pending")
    .select("id");
  if (error || !data.length) return fail("That request was already answered. Refresh the page.");
  refreshSchedule();
  return ok("Kept the original time. Let the student know on WhatsApp.");
}

/** Notes that a class reminder went out on WhatsApp (the link opens in a new tab). */
export async function logClassReminder(classId: string, studentId: string): Promise<void> {
  const viewer = await requireAdmin();
  const parsed = classReminderSchema.safeParse({ classId, studentId });
  if (!parsed.success) return;
  const supabase = await createClient();
  await supabase
    .from("class_reminders")
    .insert({ class_id: parsed.data.classId, student_id: parsed.data.studentId, channel: "whatsapp_manual", sent_by: viewer.userId });
  revalidatePath("/admin/schedule");
}
