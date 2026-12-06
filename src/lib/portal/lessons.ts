import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isTrack, type Track } from "./rules";

export interface LessonSummary {
  id: string;
  title: string;
  courseTitle: string;
  level: string | null;
  gettingStarted: boolean;
  track: Track | null;
}

/** Published lessons for an instrument track, in course order. */
export async function getTrackLessons(track: Track): Promise<{ ok: true; data: LessonSummary[] } | { ok: false }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select("id, title, sort_order, modules!inner(sort_order, courses!inner(title, level, sort_order, is_getting_started, is_published, programs(instrument)))")
    .eq("modules.courses.is_published", true);
  if (error) return { ok: false };
  const rows = data
    .filter((l) => {
      const inst = l.modules.courses.programs?.instrument;
      return isTrack(inst) && inst === track;
    })
    .sort(
      (a, b) =>
        Number(b.modules.courses.is_getting_started) - Number(a.modules.courses.is_getting_started) ||
        a.modules.courses.sort_order - b.modules.courses.sort_order ||
        a.modules.sort_order - b.modules.sort_order ||
        a.sort_order - b.sort_order,
    );
  return {
    ok: true,
    data: rows.map((l) => ({
      id: l.id,
      title: l.title,
      courseTitle: l.modules.courses.title,
      level: l.modules.courses.level,
      gettingStarted: l.modules.courses.is_getting_started,
      track,
    })),
  };
}

export async function getDoneLessons(studentId: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data } = await supabase.from("lesson_progress").select("lesson_id").eq("student_id", studentId);
  return new Set((data ?? []).map((d) => d.lesson_id));
}
