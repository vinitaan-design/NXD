"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { saveCurriculumSchema, type SaveCurriculumInput, type SaveCurriculumResult } from "./curriculum";

/** Saves a whole list (plan + grade) in its new order. Called after every change in the builder. */
export async function saveCurriculum(input: SaveCurriculumInput): Promise<SaveCurriculumResult> {
  await requireAdmin();
  const parsed = saveCurriculumSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Something went wrong. Refresh and try again." };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_set_curriculum", {
    p_lesson_ids: v.lessonIds,
    // Left out = every plan / every grade.
    p_plan_id: v.planId ?? undefined,
    p_grade: v.grade ?? undefined,
  });
  if (error) {
    if (error.message.includes("unknown_lesson")) return { ok: false, message: "One of these lessons was deleted. Refresh the page." };
    if (error.message.includes("invalid_plan")) return { ok: false, message: "That plan no longer exists. Refresh the page." };
    return { ok: false, message: "Couldn't save. Check your connection and try again." };
  }
  revalidatePath("/admin/curriculum");
  revalidatePath("/portal/lessons");
  return { ok: true, count: data };
}
