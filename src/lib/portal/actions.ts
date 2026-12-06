"use server";

import { pickChoice } from "@/lib/students/levels";
import { getStudentLevels } from "@/lib/students/queries";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import { fail, ok, parseForm } from "@/lib/admin/action-result";
import { INVITE_COOKIE, isInviteToken, portalErrorMessage } from "./rules";
import {
  accountSchema,
  homeworkSchema,
  idSchema,
  lessonToggleSchema,
  portalRequestSchema,
  reportPaidSchema,
  rescheduleSchema,
  studentAddSchema,
  studentEditSchema,
} from "./schemas";

export async function saveStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(studentEditSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("students")
    .select("program_id, grade, level")
    .eq("id", v.studentId)
    .maybeSingle();
  if (readError || !current) return fail("That student isn't in your family. Refresh the page.");
  const choices = await getStudentLevels();
  const { data, error } = await supabase
    .from("students")
    .update({
      full_name: v.fullName,
      guardian_name: v.guardianName,
      contact_phone: v.contactPhone,
      age_band: v.ageBand,
      grade: pickChoice(v.grade, choices.grades, current.grade),
      level: pickChoice(v.level, choices.levels, current.level),
      goals: v.goals,
      consent_showcase: v.consentShowcase,
      consent_recording: v.consentRecording,
      // Only send the instrument when it changed: enrolled students can't change it themselves.
      ...(v.programId !== null && v.programId !== current.program_id ? { program_id: v.programId } : {}),
    })
    .eq("id", v.studentId)
    .select("id");
  if (error) return fail(portalErrorMessage(error.message, "Couldn't save. Try again."));
  if (!data.length) return fail("That student isn't in your family. Refresh the page.");
  revalidatePath("/portal", "layout");
  return ok("Saved.");
}

export async function addStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(studentAddSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_family_student", {
    p_full_name: v.fullName,
    p_program_id: v.programId ?? undefined,
    p_age_band: v.ageBand ?? undefined,
    p_goals: v.goals ?? undefined,
  });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't add the student. Try again."));
  revalidatePath("/portal", "layout");
  return ok(`${v.fullName} is added. They can start the getting-started lessons right away.`);
}

export async function saveAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireStudent();
  const parsed = parseForm(accountSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, phone: parsed.data.phone })
    .eq("id", viewer.userId);
  if (error) return fail("Couldn't save. Try again.");
  revalidatePath("/portal", "layout");
  return ok("Your details are saved.");
}

export async function requestReschedule(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(rescheduleSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_reschedule", {
    p_class_id: v.classId,
    p_student_id: v.studentId,
    p_requested_slot: v.requestedSlot,
    p_reason: v.reason ?? undefined,
  });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't send the request. Try again."));
  revalidatePath("/portal", "layout");
  return ok("Request sent. Your class stays at the current time until NXD confirms on WhatsApp.");
}

export async function withdrawReschedule(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(idSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { error } = await supabase.rpc("withdraw_reschedule_request", { p_request_id: parsed.data.id });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't withdraw the request. Try again."));
  revalidatePath("/portal", "layout");
  return ok("Request withdrawn. Your class stays at its usual time.");
}

export async function submitHomework(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(homeworkSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_homework", { p_homework_id: parsed.data.id, p_note: parsed.data.note });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't hand it in. Try again."));
  revalidatePath("/portal", "layout");
  return ok("Handed in. Your teacher will review it before your next class.");
}

export async function reportPaid(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(reportPaidSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { error } = await supabase.rpc("report_invoice_paid", {
    p_invoice_id: parsed.data.invoiceId,
    p_reference: parsed.data.reference ?? undefined,
  });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't send that. Try again."));
  revalidatePath("/portal", "layout");
  return ok("Thanks! NXD will check the payment and mark it paid, usually within a working day.");
}

export async function sendPortalRequest(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(portalRequestSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  let planId: number | undefined;
  if (v.kind === "plan") {
    if (!v.planSlug) return fail("Choose a plan.");
    const { data: plan } = await supabase.from("plans").select("id").eq("slug", v.planSlug).maybeSingle();
    if (!plan) return fail(portalErrorMessage("invalid_plan", "That plan isn't available."));
    planId = plan.id;
  }
  const { error } = await supabase.rpc("portal_request", {
    p_kind: v.kind,
    p_student_id: v.studentId,
    p_plan_id: planId,
    p_preferred_time: v.preferredTime ?? undefined,
    p_message: v.message ?? undefined,
  });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't send the request. Try again."));
  revalidatePath("/portal", "layout");
  return ok(
    v.kind === "trial"
      ? "Trial requested. We'll confirm a time on WhatsApp within a working day."
      : "Request sent. We'll confirm your weekly class time on WhatsApp and send your first invoice here.",
  );
}

export async function toggleLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireStudent();
  const parsed = parseForm(lessonToggleSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } =
    v.done === "1"
      ? await supabase.from("lesson_progress").upsert({ student_id: v.studentId, lesson_id: v.lessonId }, { ignoreDuplicates: true })
      : await supabase.from("lesson_progress").delete().eq("student_id", v.studentId).eq("lesson_id", v.lessonId);
  if (error) return fail("Couldn't save your progress. Try again.");
  revalidatePath("/portal", "layout");
  return ok(v.done === "1" ? "Marked complete. Nice work!" : "Marked as not done.");
}

export async function claimInvite(): Promise<FormState> {
  await requireStudent();
  const store = await cookies();
  const token = store.get(INVITE_COOKIE)?.value;
  if (!isInviteToken(token)) return fail(portalErrorMessage("invite_invalid", "That invite link isn't valid."));
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_portal_invite", { p_token: token });
  if (error) return fail(portalErrorMessage(error.message, "Couldn't connect your family. Try again."));
  store.delete(INVITE_COOKIE);
  revalidatePath("/portal", "layout");
  redirect("/portal?linked=1");
}

export async function dismissInvite(): Promise<FormState> {
  await requireStudent();
  (await cookies()).delete(INVITE_COOKIE);
  redirect("/portal");
}
