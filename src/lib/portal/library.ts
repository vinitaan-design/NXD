import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

/** How a student came to have a lesson. */
export type LessonSource = "student" | "plan" | "all" | "curriculum";

export interface LibraryLesson {
  id: string;
  code: string;
  title: string;
  composer: string | null;
  instrument: string;
  difficulty: string | null;
  description: string;
  tags: string[];
  sortOrder: number;
  hasPdf: boolean;
  hasText: boolean;
  hasVideo: boolean;
  hasAudio: boolean;
  source: LessonSource;
  note: string | null;
  assignedAt: string;
  done: boolean;
}

function asSource(v: string): LessonSource {
  return v === "student" || v === "plan" || v === "curriculum" ? v : "all";
}

/** Lessons first by order number (0 = unordered, last), then by title. */
export function compareLessons(a: Pick<LibraryLesson, "sortOrder" | "title">, b: Pick<LibraryLesson, "sortOrder" | "title">): number {
  const ao = a.sortOrder || Number.MAX_SAFE_INTEGER;
  const bo = b.sortOrder || Number.MAX_SAFE_INTEGER;
  return ao - bo || a.title.localeCompare(b.title);
}

/** Every lesson a student in the signed-in family has (direct, through a plan or for everyone). */
export const getStudentLessons = cache(async (studentId: string): Promise<{ ok: true; data: LibraryLesson[] } | { ok: false }> => {
  const supabase = await createClient();
  const [links, progress] = await Promise.all([
    supabase.rpc("family_sheet_music"),
    supabase.from("sheet_music_progress").select("sheet_music_id").eq("student_id", studentId),
  ]);
  if (links.error || progress.error) return { ok: false };
  const mine = links.data.filter((l) => l.student_id === studentId);
  if (!mine.length) return { ok: true, data: [] };
  const { data, error } = await supabase
    .from("sheet_music")
    .select(
      "id, code, title, composer, instrument, difficulty, description, tags, sort_order, pdf_path, body, demo_video_url, backing_video_url, backing_audio_path",
    )
    .in(
      "id",
      mine.map((l) => l.sheet_music_id),
    )
    .is("archived_at", null);
  if (error) return { ok: false };
  const done = new Set(progress.data.map((p) => p.sheet_music_id));
  const byId = new Map(mine.map((l) => [l.sheet_music_id, l]));
  const lessons = data.map((s): LibraryLesson => {
    const link = byId.get(s.id);
    return {
      id: s.id,
      code: s.code,
      title: s.title,
      composer: s.composer,
      instrument: s.instrument,
      difficulty: s.difficulty,
      description: s.description,
      tags: s.tags,
      sortOrder: s.sort_order,
      hasPdf: Boolean(s.pdf_path),
      hasText: Boolean(s.body?.trim()),
      hasVideo: Boolean(s.demo_video_url || s.backing_video_url),
      hasAudio: Boolean(s.backing_audio_path),
      source: asSource(link?.via ?? "all"),
      note: link?.note ?? null,
      assignedAt: link?.assigned_at ?? "",
      done: done.has(s.id),
    };
  });
  return { ok: true, data: lessons.sort(compareLessons) };
});

/** The student's course: lesson ids in the order their teacher set (step 1 first). */
export const getStudentCourse = cache(async (studentId: string): Promise<{ ok: true; data: string[] } | { ok: false }> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("family_curriculum", { p_student_id: studentId });
  if (error) return { ok: false };
  return { ok: true, data: [...data].sort((a, b) => a.step - b.step).map((r) => r.sheet_music_id) };
});

