"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/auth/schemas";
import { STUDENT_LEVELS_KEY } from "@/lib/students/levels";
import { fail, ok, parseForm } from "./action-result";
import {
  householdUpdateSchema,
  noteCreateSchema,
  studentCreateSchema,
  studentLevelsSchema,
  studentUpdateSchema,
  subscriptionEndSchema,
  subscriptionSaveSchema,
} from "./core-schemas";

function refreshStudent(studentId: string, householdId?: string | null) {
  revalidatePath("/admin/students");
  revalidatePath(`/admin/students/${studentId}`);
  if (householdId) revalidatePath(`/admin/students/family/${householdId}`);
}

export async function createStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(studentCreateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();

  let householdId = v.householdId;
  let createdFamily: string | null = null;
  if (householdId === "new") {
    const { data, error } = await supabase.from("households").insert({ name: v.familyName ?? `${v.fullName} family` }).select("id").single();
    if (error) return fail("Couldn't create the family. Try again.");
    householdId = data.id;
    createdFamily = data.id;
  }
  const { data, error } = await supabase
    .from("students")
    .insert({
      full_name: v.fullName,
      guardian_name: v.guardianName,
      contact_phone: v.contactPhone,
      contact_email: v.contactEmail,
      program_id: v.programId,
      grade: v.grade,
      level: v.level,
      status: v.status,
      household_id: householdId,
      source: "admin",
    })
    .select("id")
    .single();
  if (error) {
    if (createdFamily) await supabase.from("households").delete().eq("id", createdFamily);
    return fail("Couldn't add the student. Try again.");
  }
  revalidatePath("/admin/students");
  redirect(`/admin/students/${data.id}?added=1`);
}

export async function updateStudent(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(studentUpdateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("students")
    .update({
      full_name: v.fullName,
      guardian_name: v.guardianName,
      contact_phone: v.contactPhone,
      contact_email: v.contactEmail,
      program_id: v.programId,
      grade: v.grade,
      level: v.level,
      status: v.status,
      session_duration_min: v.sessionDuration,
      goals: v.goals,
      household_id: v.householdId,
      needs_review: false,
    })
    .eq("id", v.id)
    .select("id, household_id");
  if (error || !data.length) return fail("Couldn't save. Refresh and try again.");
  refreshStudent(v.id, data[0]?.household_id);
  return ok("Student details saved.");
}

export async function updateHousehold(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(householdUpdateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { id, name, notes } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("households").update({ name, notes }).eq("id", id).select("id");
  if (error || !data.length) return fail("Couldn't save the family. Refresh and try again.");
  revalidatePath(`/admin/students/family/${id}`);
  revalidatePath("/admin/students");
  return ok("Family saved.");
}

export async function addStudentNote(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(noteCreateSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase
    .from("student_notes")
    .insert({ student_id: parsed.data.studentId, body: parsed.data.body, author_id: viewer.userId, noted_on: today });
  if (error) return fail("Couldn't save the note. Try again.");
  revalidatePath(`/admin/students/${parsed.data.studentId}`);
  return ok("Note added.");
}

/**
 * Puts a student on a plan, or updates their current plan in place (history
 * is kept in the audit log). A coupon code is checked before it is attached.
 */
export async function saveSubscription(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(subscriptionSaveSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();

  const [student, plan] = await Promise.all([
    supabase.from("students").select("id, account_id, household_id").eq("id", v.studentId).single(),
    supabase.from("plans").select("id, name").eq("id", v.planId).single(),
  ]);
  if (student.error || plan.error) return fail("Couldn't find that student or plan. Refresh and try again.");

  let couponId: string | null = null;
  if (v.couponCode) {
    const { data: coupon } = await supabase.from("coupons").select("id, is_active, expires_at").eq("code", v.couponCode).maybeSingle();
    if (!coupon) return { status: "error", message: "No coupon with that code.", fieldErrors: { couponCode: "No coupon with that code." } };
    if (!coupon.is_active || (coupon.expires_at && new Date(coupon.expires_at) <= new Date())) {
      return { status: "error", message: "That coupon is paused or expired.", fieldErrors: { couponCode: "That coupon is paused or expired." } };
    }
    couponId = coupon.id;
  }

  const fields = {
    plan_id: v.planId,
    custom_price_inr: v.customPrice,
    price_locked_until: v.priceLockedUntil,
    coupon_id: couponId,
    household_id: student.data.household_id,
    account_id: student.data.account_id,
  };
  const { data: current } = await supabase
    .from("subscriptions")
    .select("id")
    .eq("student_id", v.studentId)
    .in("status", ["trialing", "active", "past_due", "paused"])
    .maybeSingle();

  const { error } = current
    ? await supabase.from("subscriptions").update(fields).eq("id", current.id)
    : await supabase.from("subscriptions").insert({
        ...fields,
        student_id: v.studentId,
        status: "active",
        billing_mode: "manual",
        current_period_start: new Date(`${v.startsOn}T00:00:00+05:30`).toISOString(),
      });
  if (error) return fail("Couldn't save the plan. Refresh and try again.");
  refreshStudent(v.studentId, student.data.household_id);
  revalidatePath("/admin/pricing");
  return ok(current ? `Plan updated to ${plan.data.name}.` : `${plan.data.name} started.`);
}

export async function endSubscription(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(subscriptionEndSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subscriptions")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data.length) return fail("Couldn't end the plan. Refresh and try again.");
  refreshStudent(parsed.data.studentId);
  return ok("Plan ended. Past invoices and classes are kept.");
}

export async function saveStudentLevels(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(studentLevelsSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { error } = await supabase
    .from("school_settings")
    .upsert(
      { key: STUDENT_LEVELS_KEY, value: { grades: parsed.data.grades, levels: parsed.data.levels }, is_public: true, updated_by: viewer.userId },
      { onConflict: "key" },
    );
  if (error) return fail("Couldn't save. Try again.");
  revalidatePath("/admin/students");
  revalidatePath("/portal/profile");
  return ok("Grade and level choices saved.");
}
