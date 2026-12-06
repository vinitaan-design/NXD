import "server-only";
import { createClient } from "@/lib/supabase/server";
import { parseStudentLevels, STUDENT_LEVELS_KEY, type StudentLevels } from "./levels";

/** Current grade and level choices (public setting; defaults when unset). */
export async function getStudentLevels(): Promise<StudentLevels> {
  const supabase = await createClient();
  const { data } = await supabase.from("school_settings").select("value").eq("key", STUDENT_LEVELS_KEY).maybeSingle();
  return parseStudentLevels(data?.value);
}
