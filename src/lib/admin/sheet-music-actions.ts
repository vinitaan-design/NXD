"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import type { FormState } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/server";
import { fail, ok, parseForm } from "./action-result";
import { assignSchema, describePiece, pieceIdSchema, pieceSchema, unassignSchema } from "./sheet-music";

const LIST = "/admin/sheet-music";

/** Adds a piece, or saves changes to one. An empty description is written from the details. */
export async function savePiece(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(pieceSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const regenerate = formData.get("regenerate") === "on";
  const description =
    !v.description || regenerate
      ? describePiece({
          title: v.title,
          composer: v.composer,
          instrument: v.instrument,
          difficulty: v.difficulty,
          hasDemo: Boolean(v.demoVideoUrl),
          hasBackingVideo: Boolean(v.backingVideoUrl),
          hasBackingAudio: Boolean(v.audioPath),
        })
      : v.description;
  const row = {
    title: v.title,
    composer: v.composer,
    instrument: v.instrument,
    difficulty: v.difficulty,
    description,
    pdf_path: v.pdfPath ?? "",
    backing_audio_path: v.audioPath,
    demo_video_url: v.demoVideoUrl,
    backing_video_url: v.backingVideoUrl,
  };
  const supabase = await createClient();

  if (!v.id) {
    const { data, error } = await supabase.from("sheet_music").insert({ ...row, created_by: viewer.userId }).select("id, code").single();
    if (error) return fail("Couldn't add the piece. Try again.");
    revalidatePath(LIST);
    redirect(`${LIST}/${data.id}?saved=new`);
  }

  const { data, error } = await supabase.from("sheet_music").update(row).eq("id", v.id).select("code");
  if (error || !data.length) return fail("Couldn't save. Refresh the page and try again.");
  revalidatePath(LIST);
  revalidatePath(`${LIST}/${v.id}`);
  return ok(`${data[0]?.code ?? "Piece"} saved.${regenerate || !v.description ? " Description updated from the details." : ""}`);
}

/** One click: a copy with its own new code, opened for editing. */
export async function duplicatePiece(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(pieceIdSchema, formData);
  if (!parsed.ok) return fail("Couldn't duplicate. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_duplicate_sheet_music", { p_id: parsed.data.id });
  if (error || !data) return fail("Couldn't duplicate the piece. Try again.");
  revalidatePath(LIST);
  redirect(`${LIST}/${data}?saved=copy`);
}

async function setArchived(formData: FormData, archived: boolean): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(pieceIdSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sheet_music")
    .update({ archived_at: archived ? new Date().toISOString() : null })
    .eq("id", parsed.data.id)
    .select("code");
  if (error || !data.length) return fail("Couldn't save. Try again.");
  revalidatePath(LIST);
  revalidatePath(`${LIST}/${parsed.data.id}`);
  return ok(
    archived
      ? `${data[0]?.code} archived. Students who have it keep it; it's hidden from the library.`
      : `${data[0]?.code} is back in the library.`,
  );
}

export async function archivePiece(_prev: FormState, formData: FormData): Promise<FormState> {
  return setArchived(formData, true);
}

export async function restorePiece(_prev: FormState, formData: FormData): Promise<FormState> {
  return setArchived(formData, false);
}

export async function assignPiece(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(assignSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("sheet_music_assignments")
    .insert({ sheet_music_id: v.pieceId, student_id: v.studentId, note: v.note, assigned_by: viewer.userId });
  if (error) {
    if (error.code === "23505") return fail("That student already has this piece.");
    return fail("Couldn't assign it. Try again.");
  }
  revalidatePath(`${LIST}/${v.pieceId}`);
  revalidatePath(`/admin/students/${v.studentId}`);
  revalidatePath(LIST);
  return ok("Assigned. The student will see it in their portal.");
}

export async function unassignPiece(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(unassignSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("sheet_music_assignments").delete().eq("id", v.assignmentId).select("id");
  if (error || !data.length) return fail("Couldn't remove it. Refresh and try again.");
  revalidatePath(`${LIST}/${v.pieceId}`);
  revalidatePath(`/admin/students/${v.studentId}`);
  revalidatePath(LIST);
  return ok("Removed from this student.");
}
