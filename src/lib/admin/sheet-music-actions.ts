"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/dal";
import type { FormState } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/server";
import { DOC_FETCH_MESSAGE, fetchDocText, readDocsToken } from "@/lib/google/docs";
import { docIdFromUrl } from "@/lib/google/docs-text";
import { fail, ok, parseForm } from "./action-result";
import {
  ALL_STUDENTS,
  assignGroupSchema,
  assignManySchema,
  assignSchema,
  describePiece,
  importDocSchema,
  isWaitingForText,
  pieceIdSchema,
  pieceSchema,
  unassignGroupSchema,
  unassignSchema,
} from "./sheet-music";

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
          hasPdf: Boolean(v.pdfPath),
          hasText: Boolean(v.body),
          hasScore: Boolean(v.scoreUrl),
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
    body: v.body,
    tags: v.tags,
    sort_order: v.sortOrder,
    pdf_path: v.pdfPath,
    score_url: v.scoreUrl,
    backing_audio_path: v.audioPath,
    demo_video_url: v.demoVideoUrl,
    backing_video_url: v.backingVideoUrl,
  };
  const supabase = await createClient();

  if (!v.id) {
    const { data, error } = await supabase.from("sheet_music").insert({ ...row, created_by: viewer.userId }).select("id, code").single();
    if (error) return fail("Couldn't add the lesson. Try again.");
    revalidatePath(LIST);
    redirect(`${LIST}/${data.id}?saved=new`);
  }

  const { data, error } = await supabase.from("sheet_music").update(row).eq("id", v.id).select("code");
  if (error || !data.length) return fail("Couldn't save. Refresh the page and try again.");
  revalidatePath(LIST);
  revalidatePath(`${LIST}/${v.id}`);
  return ok(`${data[0]?.code ?? "Lesson"} saved.${regenerate || !v.description ? " Description updated from the details." : ""}`);
}

/** One click: a copy with its own new code, opened for editing. */
export async function duplicatePiece(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(pieceIdSchema, formData);
  if (!parsed.ok) return fail("Couldn't duplicate. Refresh and try again.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_duplicate_sheet_music", { p_id: parsed.data.id });
  if (error || !data) return fail("Couldn't duplicate the lesson. Try again.");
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
    if (error.code === "23505") return fail("That student already has this lesson.");
    return fail("Couldn't assign it. Try again.");
  }
  revalidatePath(`${LIST}/${v.pieceId}`);
  revalidatePath(`/admin/students/${v.studentId}`);
  revalidatePath(LIST);
  return ok("Assigned. The student will see it in their portal.");
}

/** Gives the lesson to several students at once; students who already have it are skipped. */
export async function assignPieceToStudents(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const studentIds = [...new Set(formData.getAll("studentId").filter((v): v is string => typeof v === "string"))];
  const parsed = assignManySchema.safeParse({ pieceId: formData.get("pieceId"), studentIds, note: formData.get("note") ?? "" });
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sheet_music_assignments")
    .upsert(
      v.studentIds.map((studentId) => ({ sheet_music_id: v.pieceId, student_id: studentId, note: v.note, assigned_by: viewer.userId })),
      { onConflict: "sheet_music_id,student_id", ignoreDuplicates: true },
    )
    .select("student_id");
  if (error) return fail("Couldn't assign it. Try again.");
  revalidatePath(`${LIST}/${v.pieceId}`);
  revalidatePath(LIST);
  for (const row of data) revalidatePath(`/admin/students/${row.student_id}`);
  const added = data.length;
  const skipped = v.studentIds.length - added;
  const who = added === 1 ? "1 student" : `${added} students`;
  return ok(
    `Assigned to ${who}. They'll see it in their portal.${skipped ? ` ${skipped} already had it.` : ""}`,
  );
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

/** Gives the lesson to everyone on a plan (now and later), or to all students. */
export async function assignGroup(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(assignGroupSchema, formData);
  if (!parsed.ok) return parsed.state;
  const v = parsed.data;
  const planId = v.target === ALL_STUDENTS ? null : v.target;
  const supabase = await createClient();
  const { error } = await supabase
    .from("sheet_music_plan_assignments")
    .insert({ sheet_music_id: v.pieceId, plan_id: planId, assigned_by: viewer.userId });
  if (error) {
    if (error.code === "23505") return fail(planId === null ? "It's already given to all students." : "That plan already has this lesson.");
    if (error.code === "23503") return fail("That plan no longer exists. Refresh and try again.");
    return fail("Couldn't assign it. Try again.");
  }
  revalidatePath(`${LIST}/${v.pieceId}`);
  revalidatePath(LIST);
  return ok(planId === null ? "Given to all students." : "Given to everyone on that plan, including anyone who joins later.");
}

export async function unassignGroup(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(unassignGroupSchema, formData);
  if (!parsed.ok) return fail("Something went wrong. Refresh and try again.");
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("sheet_music_plan_assignments").delete().eq("id", v.assignmentId).select("id");
  if (error || !data.length) return fail("Couldn't remove it. Refresh and try again.");
  revalidatePath(`${LIST}/${v.pieceId}`);
  revalidatePath(LIST);
  return ok("Removed. Students who only had it through this go without it now.");
}

const BODY_MAX = 20000;

type ImportOutcome = { ok: true } | { ok: false; message: string };

/** Copies one Doc's text into a lesson and remembers the Doc for next time. */
async function importOne(
  supabase: Awaited<ReturnType<typeof createClient>>,
  token: string,
  pieceId: string,
  docId: string,
  userId: string,
): Promise<ImportOutcome> {
  const doc = await fetchDocText(token, docId);
  if (!doc.ok) return { ok: false, message: DOC_FETCH_MESSAGE[doc.reason] };
  if (doc.text.length > BODY_MAX) return { ok: false, message: "That Doc is longer than 20,000 characters. Shorten it or add it as a PDF." };
  const { data, error } = await supabase.from("sheet_music").update({ body: doc.text }).eq("id", pieceId).select("id");
  if (error || !data.length) return { ok: false, message: "Couldn't save the text. Refresh and try again." };
  const now = new Date().toISOString();
  await supabase
    .from("sheet_music_sources")
    .upsert({ sheet_music_id: pieceId, google_doc_id: docId, last_imported_at: now, updated_by: userId, updated_at: now }, { onConflict: "sheet_music_id" });
  return { ok: true };
}

/** Lesson page: copy the text of a pasted Google Doc link into this lesson (replaces its text). */
export async function importLessonDoc(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(importDocSchema, formData);
  if (!parsed.ok) return parsed.state;
  const docId = docIdFromUrl(parsed.data.docUrl);
  const token = await readDocsToken();
  if (!docId || !token) return fail(DOC_FETCH_MESSAGE.signin);
  const supabase = await createClient();
  const result = await importOne(supabase, token, parsed.data.pieceId, docId, viewer.userId);
  if (!result.ok) return fail(result.message);
  revalidatePath(LIST);
  revalidatePath(`${LIST}/${parsed.data.pieceId}`);
  return ok("Text copied from the Google Doc. Check the layout below.");
}

/** Library: fill every lesson that is still waiting for its text and has a linked Google Doc. */
export async function importWaitingDocs(): Promise<FormState> {
  const viewer = await requireAdmin();
  const token = await readDocsToken();
  if (!token) return fail(DOC_FETCH_MESSAGE.signin);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sheet_music_sources")
    .select("sheet_music_id, google_doc_id, sheet_music(title, body)")
    .limit(500);
  if (error) return fail("Couldn't load the linked Docs. Try again.");
  const waiting = data.filter((s) => s.sheet_music && isWaitingForText(s.sheet_music.body));
  if (!waiting.length) return ok("Every linked lesson already has its text.");

  const failed: string[] = [];
  let done = 0;
  const queue = [...waiting];
  const worker = async () => {
    for (let s = queue.shift(); s; s = queue.shift()) {
      const result = await importOne(supabase, token, s.sheet_music_id, s.google_doc_id, viewer.userId);
      if (result.ok) done++;
      else failed.push(s.sheet_music?.title ?? "A lesson");
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  revalidatePath(LIST);
  if (!failed.length) return ok(`Copied the text for ${done} lesson${done === 1 ? "" : "s"}.`);
  return fail(`Copied ${done}. Couldn't copy ${failed.length}: ${failed.slice(0, 5).join(", ")}${failed.length > 5 ? "…" : ""}. Sign in with Google again or check those Docs are shared with you.`);
}
