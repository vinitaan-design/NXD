"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/dal";
import type { FormState } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/server";
import { GoogleError, revoke } from "@/lib/google/api";
import { readGoogleConfig } from "@/lib/google/config";
import { openSecret } from "@/lib/google/crypto";
import { getCalendarLink, syncClasses, syncNote } from "@/lib/google/sync";
import { fail, ok, parseForm } from "./action-result";
import { calendarDriftSchema, calendarTeacherSchema } from "./core-schemas";
import { rpcErrorMessage } from "./schedule";

const PATH = "/admin/schedule";

export async function syncCalendarNow(): Promise<FormState> {
  await requireAdmin();
  const report = await syncClasses();
  revalidatePath(PATH);
  if (!report) return fail("Google Calendar isn't connected.");
  if (!report.ok) return fail(`Some classes didn't sync.${syncNote(report)}`);
  if (report.readOnly) return ok(`Checked Google Calendar. Nothing was changed there.${syncNote(report)}`);
  const changed = report.counts.created + report.counts.linked + report.counts.updated + report.counts.removed;
  return ok(changed ? `Synced ${changed} class${changed === 1 ? "" : "es"}.${syncNote(report)}` : `Everything is already in step.${syncNote(report)}`);
}

export async function setCalendarTeacher(_prev: FormState, formData: FormData): Promise<FormState> {
  const viewer = await requireAdmin();
  const parsed = parseForm(calendarTeacherSchema, formData);
  if (!parsed.ok) return parsed.state;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("calendar_connection")
    .update({ teacher_id: parsed.data.teacherId })
    .eq("id", 1)
    .select("id");
  if (error || !data.length) return fail("Couldn't save. Refresh and try again.");
  await supabase
    .from("audit_log")
    .insert({ actor_id: viewer.userId, action: "calendar_teacher", entity: "calendar_connection", entity_id: parsed.data.teacherId ?? "all" });
  revalidatePath(PATH);
  return ok("Saved. Only these classes are checked against this calendar from now on.");
}

/** Removes NXD's access to the calendar. Events already added stay on it. */
export async function disconnectCalendar(): Promise<FormState> {
  const viewer = await requireAdmin();
  const supabase = await createClient();
  const { data: row } = await supabase.from("calendar_connection").select("google_email, refresh_token_enc").maybeSingle();
  if (!row) return ok("Google Calendar was already disconnected.");
  const cfg = readGoogleConfig();
  const token = cfg.ok ? openSecret(row.refresh_token_enc, cfg.config.tokenKey) : null;
  if (token) await revoke(token);
  const { error } = await supabase.from("calendar_connection").delete().eq("id", 1);
  if (error) return fail("Couldn't disconnect. Try again.");
  await supabase
    .from("audit_log")
    .insert({ actor_id: viewer.userId, action: "calendar_disconnect", entity: "calendar_connection", entity_id: row.google_email });
  revalidatePath(PATH);
  return ok("Google Calendar disconnected. Classes already on it stay there.");
}

/**
 * Settles a class that was moved or deleted in Google Calendar:
 * use_google: take the calendar's time; put_back: restore NXD's time on the
 * calendar; cancel: the class is off (NXD cancel, so the session is credited).
 */
export async function resolveCalendarChange(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseForm(calendarDriftSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { classId, choice } = parsed.data;
  const link = await getCalendarLink();
  if (link.state !== "connected") return fail("Google Calendar isn't connected right now. Reconnect it, then try again.");
  const supabase = await createClient();
  const { data: cls } = await supabase
    .from("classes")
    .select("id, starts_at, duration_min, gcal_event_id")
    .eq("id", classId)
    .maybeSingle();
  if (!cls?.gcal_event_id) return fail("That class isn't linked to the calendar any more. Refresh the page.");

  if (choice === "use_google") {
    const event = await link.client.get(cls.gcal_event_id).catch(() => null);
    if (!event?.start || !event.end || event.status === "cancelled") return fail("The calendar event is gone. Choose Put back or Cancel class.");
    const duration = Math.round((new Date(event.end).getTime() - new Date(event.start).getTime()) / 60000);
    const { error } = await supabase.rpc("admin_reschedule_class", {
      p_class_id: classId,
      p_starts_at: event.start,
      p_duration_min: duration >= 15 && duration <= 180 ? duration : undefined,
    });
    if (error) return fail(rpcErrorMessage(error.message, "Couldn't move the class. Try again."));
    await supabase
      .from("classes")
      .update({ gcal_synced_starts_at: event.start, gcal_synced_duration: duration })
      .eq("id", classId);
    revalidatePath(PATH);
    return ok("Class moved to the calendar's time. Send the student a reminder.");
  }

  if (choice === "put_back") {
    if (!link.canWrite) return fail("Google Calendar is read-only for now, so NXD can't put the event back. Move it back in Google Calendar, or choose another option.");
    const input = {
      start: cls.starts_at,
      end: new Date(new Date(cls.starts_at).getTime() + cls.duration_min * 60_000).toISOString(),
      classId,
      addMeet: false,
      restore: true,
    };
    try {
      await link.client.patch(cls.gcal_event_id, input);
    } catch (e) {
      // Gone for good: add it again (with NXD's own event id).
      if (!(e instanceof GoogleError && e.kind === "not_found")) return fail("Google Calendar didn't update. Try again in a minute.");
      await supabase.from("classes").update({ gcal_event_id: null, gcal_synced_starts_at: null, gcal_synced_duration: null }).eq("id", classId);
      const report = await syncClasses([classId]);
      revalidatePath(PATH);
      return report?.ok ? ok("Added back to the calendar at NXD's time.") : fail("Google Calendar didn't update. Try again in a minute.");
    }
    await supabase.from("classes").update({ gcal_synced_starts_at: cls.starts_at, gcal_synced_duration: cls.duration_min }).eq("id", classId);
    revalidatePath(PATH);
    return ok("Put back on the calendar at NXD's time.");
  }

  const { error } = await supabase.rpc("admin_set_class_outcome", {
    p_class_id: classId,
    p_outcome: "cancelled_by_nxd",
    p_reason: "Removed from Google Calendar",
  });
  if (error) return fail(rpcErrorMessage(error.message, "Couldn't cancel the class. Try again."));
  await supabase.from("classes").update({ gcal_synced_starts_at: null, gcal_synced_duration: null }).eq("id", classId);
  revalidatePath(PATH);
  revalidatePath("/admin/students");
  return ok("Class cancelled by NXD. The session is credited.");
}
