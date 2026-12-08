"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import type { FormState } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, parseForm } from "./action-result";
import { classNoteSchema, noteErrorMessage, reviewSchema } from "./teaching";

function refreshTeaching(studentId?: string): void {
  revalidatePath("/admin/teaching", "layout");
  revalidatePath("/admin/schedule");
  if (studentId) revalidatePath(`/admin/students/${studentId}`);
  revalidatePath("/portal", "layout");
}

/** Saves one student's notes for a class, with the practice task and lesson, in one step. */
export async function saveClassNote(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(classNoteSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_save_class_note", {
    p_class_id: v.classId,
    p_student_id: v.studentId,
    p_covered: v.covered ?? undefined,
    p_feedback: v.feedback ?? undefined,
    p_sheet_music_id: v.lessonId ?? undefined,
    p_practice_title: v.practiceTitle ?? undefined,
    p_practice_details: v.practiceDetails ?? undefined,
    p_practice_due: v.practiceDue ?? undefined,
  });
  if (error) return fail(noteErrorMessage(error.message));
  refreshTeaching(v.studentId);
  return ok(v.practiceTitle ? "Saved. The student sees the notes and practice task in their portal." : "Saved. The student sees the notes in their portal.");
}

/** Rates and comments on a practice task the student handed in. */
export async function reviewHomework(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(reviewSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("homework")
    .update({ rating: v.rating, feedback: v.feedback, reviewed_at: new Date().toISOString() })
    .eq("id", v.id)
    .select("student_id");
  if (error || !data.length) return fail("Couldn't save the review. Refresh the page and try again.");
  refreshTeaching(data[0]?.student_id);
  return ok("Review saved. The student sees it in their portal.");
}
