import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { fmtShortDay, fmtTime } from "@/lib/admin/time";
import { accessToken, CALENDAR_SCOPE, CalendarClient, GoogleError, type EventInput } from "./api";
import { readCalendarMode, readGoogleConfig, type CalendarMode, type GoogleConfig } from "./config";
import { openSecret } from "./crypto";
import { checkWindow, classDrift, slotStarts, type CalEvent, type ClashResult, type Drift } from "./events";

/** How far ahead classes are kept in step with Google Calendar. */
export const SYNC_DAYS = 56;

export type CalendarLink =
  | { state: "off"; reason: "missing" | "invalid"; detail: string }
  | { state: "disconnected"; config: GoogleConfig }
  | { state: "broken"; email: string; reason: "key" | "revoked" | "unreachable" }
  | {
      state: "connected";
      config: GoogleConfig;
      email: string;
      calendarId: string;
      teacherId: string | null;
      lastSyncedAt: string | null;
      mode: CalendarMode;
      /** Sync mode and Google granted write access. False means NXD only reads the calendar. */
      canWrite: boolean;
      /** Sync mode is on, but the saved sign-in is read-only: connect again to allow writes. */
      needsWriteAccess: boolean;
      client: CalendarClient;
    };

/** The class calendar and a fresh access token, read once per request. Never throws. */
export const getCalendarLink = cache(async (): Promise<CalendarLink> => {
  const cfg = readGoogleConfig();
  if (!cfg.ok) return { state: "off", reason: cfg.reason, detail: cfg.detail };
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("calendar_connection")
    .select("google_email, calendar_id, teacher_id, refresh_token_enc, last_synced_at")
    .maybeSingle();
  if (!row) return { state: "disconnected", config: cfg.config };
  const refresh = openSecret(row.refresh_token_enc, cfg.config.tokenKey);
  if (!refresh) return { state: "broken", email: row.google_email, reason: "key" };
  try {
    const granted = await accessToken(cfg.config, refresh);
    const mode = readCalendarMode();
    const canWrite = mode === "sync" && granted.scopes.includes(CALENDAR_SCOPE);
    return {
      state: "connected",
      config: cfg.config,
      email: row.google_email,
      calendarId: row.calendar_id,
      teacherId: row.teacher_id,
      lastSyncedAt: row.last_synced_at,
      mode,
      canWrite,
      needsWriteAccess: mode === "sync" && !canWrite,
      client: new CalendarClient(granted.token, row.calendar_id, canWrite),
    };
  } catch (e) {
    const reason = e instanceof GoogleError && e.kind === "revoked" ? "revoked" : "unreachable";
    return { state: "broken", email: row.google_email, reason };
  }
});

type Connected = Extract<CalendarLink, { state: "connected" }>;

/** Classes for this teacher, and classes with no teacher, go on the calendar. */
export function usesCalendar(link: Connected, teacherId: string | null): boolean {
  return teacherId === null || link.teacherId === null || teacherId === link.teacherId;
}

const SYNC_SELECT =
  "id, starts_at, duration_min, status, kind, title, meet_url, teacher_id, gcal_event_id, gcal_synced_starts_at, gcal_synced_duration, programs(name), enrollments(students(full_name, contact_email))";

type SyncClass = {
  id: string;
  starts_at: string;
  duration_min: number;
  status: string;
  kind: string;
  title: string | null;
  meet_url: string | null;
  teacher_id: string | null;
  gcal_event_id: string | null;
  gcal_synced_starts_at: string | null;
  gcal_synced_duration: number | null;
  programs: { name: string } | null;
  enrollments: { students: { full_name: string; contact_email: string | null } | null }[];
};

const endOf = (startIso: string, minutes: number) => new Date(new Date(startIso).getTime() + minutes * 60_000).toISOString();
const sameInstant = (a: string | null, b: string | null) => a !== null && b !== null && new Date(a).getTime() === new Date(b).getTime();

function students(c: SyncClass) {
  return c.enrollments.flatMap((e) => (e.students ? [e.students] : []));
}

function eventFor(c: SyncClass, opts: { withGuests: boolean; addMeet: boolean }): EventInput {
  const names = students(c).map((s) => s.full_name);
  const what = c.programs?.name ?? (c.kind === "trial" ? "Trial class" : "Class");
  const who = names.length ? names.join(", ") : (c.title ?? "NXD");
  const lines = [
    c.kind === "trial" ? "Free trial class with NXD." : "Music lesson with NXD.",
    c.meet_url ? `Join: ${c.meet_url}` : "",
    "Please join on time. To change the time, message NXD on WhatsApp.",
  ].filter(Boolean);
  return {
    start: c.starts_at,
    end: endOf(c.starts_at, c.duration_min),
    classId: c.id,
    summary: `${who} - ${what}`,
    description: lines.join("\n"),
    location: c.meet_url ?? undefined,
    attendees: opts.withGuests
      ? students(c).flatMap((s) => (s.contact_email ? [{ email: s.contact_email.toLowerCase() }] : []))
      : undefined,
    addMeet: opts.addMeet,
  };
}

export type SyncOutcome =
  | { kind: "created" | "linked" | "updated" | "removed" | "unchanged" | "skipped"; clashes?: ClashResult["clashes"] }
  | { kind: "drift"; drift: Exclude<Drift, { kind: "none" }> }
  | { kind: "failed"; message: string };

/**
 * Brings one class and its calendar event into step. App-side changes are
 * pushed; changes made in Google Calendar are returned as drift for an
 * admin to decide, never applied silently (they affect session counts).
 */
async function syncOne(link: Connected, c: SyncClass, events: Map<string, CalEvent>, linkedIds: Set<string>, now: Date): Promise<SyncOutcome> {
  const supabase = await createClient();
  const future = new Date(c.starts_at) > now;
  const wanted = c.status === "scheduled" && future && usesCalendar(link, c.teacher_id);
  const save = async (patch: { gcal_event_id?: string | null; gcal_synced_starts_at: string | null; gcal_synced_duration: number | null; meet_url?: string }) => {
    const { error } = await supabase.from("classes").update(patch).eq("id", c.id);
    if (error) throw new Error("save failed");
  };

  try {
    if (!link.canWrite) return await checkOnly(link, c, events);

    if (!wanted) {
      // Cancelled (or moved to another teacher) after it was on the calendar: take it off.
      if (c.gcal_event_id && c.gcal_synced_starts_at && future) {
        await link.client.remove(c.gcal_event_id);
        await save({ gcal_synced_starts_at: null, gcal_synced_duration: null });
        return { kind: "removed" };
      }
      return { kind: "skipped" };
    }

    if (!c.gcal_event_id) {
      const w = { start: new Date(c.starts_at), end: new Date(endOf(c.starts_at, c.duration_min)) };
      const first = students(c)[0];
      const check = checkWindow([...events.values()], w, { linkedEventIds: linkedIds, studentName: first?.full_name });
      if (check.existing) {
        // Nikhil already has this class on his calendar: link it instead of adding a second one.
        const ev = await link.client.patch(check.existing.id, {
          ...eventFor(c, { withGuests: false, addMeet: !c.meet_url && !check.existing.meetUrl }),
          summary: undefined,
          description: undefined,
        });
        linkedIds.add(ev.id);
        await save({
          gcal_event_id: ev.id,
          gcal_synced_starts_at: c.starts_at,
          gcal_synced_duration: c.duration_min,
          ...(!c.meet_url && ev.meetUrl ? { meet_url: ev.meetUrl } : {}),
        });
        return { kind: "linked", clashes: check.clashes };
      }
      const ev = await link.client.insert(eventFor(c, { withGuests: true, addMeet: !c.meet_url }));
      linkedIds.add(ev.id);
      await save({
        gcal_event_id: ev.id,
        gcal_synced_starts_at: c.starts_at,
        gcal_synced_duration: c.duration_min,
        ...(!c.meet_url && ev.meetUrl ? { meet_url: ev.meetUrl } : {}),
      });
      return { kind: "created", clashes: check.clashes };
    }

    const event = events.get(c.gcal_event_id) ?? (await link.client.get(c.gcal_event_id)) ?? undefined;
    // First sight of an older linked event: take the calendar as it is now as the starting point.
    const synced = c.gcal_synced_starts_at
      ? { starts_at: c.gcal_synced_starts_at, duration_min: c.gcal_synced_duration ?? c.duration_min }
      : { starts_at: event?.start ?? c.starts_at, duration_min: c.duration_min };
    const google = classDrift(event, synced);
    if (google.kind !== "none") return { kind: "drift", drift: google };

    const appChanged = !sameInstant(c.starts_at, synced.starts_at) || c.duration_min !== synced.duration_min;
    if (!appChanged) {
      if (!c.gcal_synced_starts_at) await save({ gcal_synced_starts_at: c.starts_at, gcal_synced_duration: c.duration_min });
      return { kind: "unchanged" };
    }
    const ev = await link.client.patch(c.gcal_event_id, {
      start: c.starts_at,
      end: endOf(c.starts_at, c.duration_min),
      classId: c.id,
      addMeet: !c.meet_url && !event?.meetUrl,
    });
    await save({
      gcal_synced_starts_at: c.starts_at,
      gcal_synced_duration: c.duration_min,
      ...(!c.meet_url && ev.meetUrl ? { meet_url: ev.meetUrl } : {}),
    });
    return { kind: "updated" };
  } catch (e) {
    return { kind: "failed", message: e instanceof Error ? e.message : "unknown" };
  }
}

/**
 * Read-only mode: nothing is added to, changed on or removed from Google
 * Calendar. Classes already linked to an event are still compared with it,
 * so a class moved or deleted there shows up for an admin to settle.
 */
async function checkOnly(link: Connected, c: SyncClass, events: Map<string, CalEvent>): Promise<SyncOutcome> {
  const linkedAndOn = c.gcal_event_id && c.gcal_synced_starts_at && c.status === "scheduled" && usesCalendar(link, c.teacher_id);
  if (!c.gcal_event_id || !linkedAndOn) return { kind: "skipped" };
  const event = events.get(c.gcal_event_id) ?? (await link.client.get(c.gcal_event_id)) ?? undefined;
  const synced = { starts_at: c.gcal_synced_starts_at ?? c.starts_at, duration_min: c.gcal_synced_duration ?? c.duration_min };
  const google = classDrift(event, synced);
  return google.kind === "none" ? { kind: "unchanged" } : { kind: "drift", drift: google };
}

async function pool<T, R>(items: readonly T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      const item = items[i];
      if (item !== undefined) out[i] = await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

async function linkedEventIds(eventIds: string[]): Promise<Set<string>> {
  if (!eventIds.length) return new Set();
  const supabase = await createClient();
  const ids = new Set<string>();
  for (let i = 0; i < eventIds.length; i += 200) {
    const { data } = await supabase
      .from("classes")
      .select("gcal_event_id")
      .in("gcal_event_id", eventIds.slice(i, i + 200));
    for (const r of data ?? []) if (r.gcal_event_id) ids.add(r.gcal_event_id);
  }
  return ids;
}

export type DriftItem = { classId: string; startsAt: string; durationMin: number; who: string; drift: Exclude<Drift, { kind: "none" }> };

export type SyncReport = {
  ok: boolean;
  /** Nothing was written to Google Calendar (read-only mode). */
  readOnly: boolean;
  counts: Record<Exclude<SyncOutcome["kind"], "drift">, number>;
  drift: DriftItem[];
  clashes: { classId: string; startsAt: string; who: string }[];
};

/**
 * Syncs upcoming classes (or just the given ones) with Google Calendar.
 * Returns null when no calendar is connected.
 */
export async function syncClasses(classIds?: readonly string[]): Promise<SyncReport | null> {
  const link = await getCalendarLink();
  if (link.state !== "connected") return null;
  const supabase = await createClient();
  const now = new Date();
  const horizon = new Date(now.getTime() + SYNC_DAYS * 86_400_000);

  let query = supabase.from("classes").select(SYNC_SELECT).order("starts_at").limit(500);
  query = classIds
    ? query.in("id", [...classIds])
    : query.gt("starts_at", now.toISOString()).lt("starts_at", horizon.toISOString()).or("status.eq.scheduled,gcal_event_id.not.is.null");
  const { data, error } = await query.returns<SyncClass[]>();
  const report: SyncReport = {
    ok: !error,
    readOnly: !link.canWrite,
    counts: { created: 0, linked: 0, updated: 0, removed: 0, unchanged: 0, skipped: 0, failed: 0 },
    drift: [],
    clashes: [],
  };
  if (error || !data.length) return report;

  const from = new Date(Math.min(...data.map((c) => new Date(c.starts_at).getTime())) - 3 * 3_600_000);
  const to = new Date(Math.max(...data.map((c) => new Date(endOf(c.starts_at, c.duration_min)).getTime())) + 3 * 3_600_000);
  let events: CalEvent[];
  try {
    events = await link.client.list(from, to);
  } catch {
    return { ...report, ok: false };
  }
  const byId = new Map(events.map((e) => [e.id, e]));
  const linked = await linkedEventIds(events.map((e) => e.id));

  // One at a time per teacher slot is not needed: Google handles a few requests in parallel.
  const outcomes = await pool(data, 4, (c) => syncOne(link, c, byId, linked, now));
  outcomes.forEach((o, i) => {
    const c = data[i];
    if (!c) return;
    const who = students(c).map((s) => s.full_name).join(", ") || c.title || "Class";
    if (o.kind === "drift") report.drift.push({ classId: c.id, startsAt: c.starts_at, durationMin: c.duration_min, who, drift: o.drift });
    else report.counts[o.kind] += 1;
    if ("clashes" in o && o.clashes?.length) report.clashes.push({ classId: c.id, startsAt: c.starts_at, who });
  });
  report.ok = report.counts.failed === 0;
  if (!classIds) await supabase.from("calendar_connection").update({ last_synced_at: now.toISOString() }).eq("id", 1);
  return report;
}

/** Plain-language line about a sync, for form messages. */
export function syncNote(report: SyncReport | null): string {
  if (!report) return "";
  const parts: string[] = [];
  if (report.counts.failed || !report.ok)
    parts.push(report.readOnly ? "Google Calendar couldn't be checked just now." : "Google Calendar didn't update; it will retry on the next sync.");
  else if (report.counts.created + report.counts.linked + report.counts.updated + report.counts.removed > 0) parts.push("Google Calendar updated.");
  if (report.clashes.length) {
    const list = report.clashes.slice(0, 4).map((c) => `${fmtShortDay(c.startsAt)} ${fmtTime(c.startsAt)}`);
    parts.push(`Clashes with personal events: ${list.join(", ")}${report.clashes.length > 4 ? ` and ${report.clashes.length - 4} more` : ""}.`);
  }
  if (report.drift.length) parts.push(`${report.drift.length} class${report.drift.length === 1 ? " was" : "es were"} changed in Google Calendar; see Scheduling.`);
  return parts.length ? ` ${parts.join(" ")}` : "";
}

export type ClashCheck = { state: "clear" } | { state: "clash"; times: string[] } | { state: "unknown" } | { state: "not_checked" };

/**
 * Checks proposed class times against the teacher's personal events.
 * not_checked: no calendar, or the class isn't for the calendar's teacher.
 * unknown: Google couldn't be reached.
 */
export async function checkClashes(input: {
  starts: readonly Date[];
  durationMin: number;
  teacherId: string | null;
  ignoreClassId?: string;
  /** The teacher's own event for this student at the same time isn't a clash. */
  studentId?: string;
}): Promise<ClashCheck> {
  const link = await getCalendarLink();
  if (link.state === "broken") return { state: "unknown" };
  if (link.state !== "connected" || !usesCalendar(link, input.teacherId) || !input.starts.length) return { state: "not_checked" };
  const supabase = await createClient();
  let ignoreEventId: string | null = null;
  if (input.ignoreClassId) {
    const { data } = await supabase.from("classes").select("gcal_event_id").eq("id", input.ignoreClassId).maybeSingle();
    ignoreEventId = data?.gcal_event_id ?? null;
  }
  let studentName: string | undefined;
  if (input.studentId) {
    const { data } = await supabase.from("students").select("full_name").eq("id", input.studentId).maybeSingle();
    studentName = data?.full_name;
  }
  const times = input.starts.map((s) => s.getTime());
  const from = new Date(Math.min(...times));
  const to = new Date(Math.max(...times) + input.durationMin * 60_000);
  let events: CalEvent[];
  try {
    events = await link.client.list(from, to);
  } catch {
    return { state: "unknown" };
  }
  const linked = await linkedEventIds(events.map((e) => e.id));
  const hits = input.starts.filter(
    (s) =>
      checkWindow(events, { start: s, end: new Date(s.getTime() + input.durationMin * 60_000) }, { linkedEventIds: linked, ignoreEventId, studentName })
        .clashes.length > 0,
  );
  if (!hits.length) return { state: "clear" };
  return { state: "clash", times: hits.map((s) => `${fmtShortDay(s.toISOString())} ${fmtTime(s.toISOString())}`) };
}

export { slotStarts };
