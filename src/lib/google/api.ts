import "server-only";
import { z } from "zod";
import type { CalendarMode, GoogleConfig } from "./config";
import { googleEventSchema, toCalEvent, type CalEvent } from "./events";
import { DOCS_SCOPE } from "./docs-text";

/** Read and write events (sync mode). */
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";
/** Read events only (read-only mode). */
export const CALENDAR_READ_SCOPE = "https://www.googleapis.com/auth/calendar.events.readonly";

/** The calendar access to ask Google for, so the consent screen matches what NXD does. */
export function calendarScopeFor(mode: CalendarMode): string {
  return mode === "sync" ? CALENDAR_SCOPE : CALENDAR_READ_SCOPE;
}

/** Whether the scopes Google granted are enough for this mode. */
export function hasCalendarAccess(scopes: readonly string[], mode: CalendarMode): boolean {
  return scopes.includes(CALENDAR_SCOPE) || (mode === "read_only" && scopes.includes(CALENDAR_READ_SCOPE));
}
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/calendar/v3";
const TIMEOUT_MS = 10_000;

/** revoked: the sign-in was removed or expired and Nikhil must connect again. */
export class GoogleError extends Error {
  constructor(
    readonly kind: "revoked" | "forbidden" | "not_found" | "conflict" | "http" | "network",
    message: string,
  ) {
    super(message);
    this.name = "GoogleError";
  }
}

export async function call(url: string, init: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch (e) {
    throw new GoogleError("network", e instanceof Error ? e.message : "network error");
  }
  if (res.ok) return res;
  const body = await res.text().catch(() => "");
  if (res.status === 400 && body.includes("invalid_grant")) throw new GoogleError("revoked", "invalid_grant");
  if (res.status === 401) throw new GoogleError("revoked", "unauthorized");
  if (res.status === 403) throw new GoogleError("forbidden", body.slice(0, 200));
  if (res.status === 404 || res.status === 410) throw new GoogleError("not_found", `${res.status}`);
  if (res.status === 409) throw new GoogleError("conflict", "409");
  throw new GoogleError("http", `${res.status} ${body.slice(0, 200)}`);
}

export function authUrl(config: GoogleConfig, redirectUri: string, state: string, mode: CalendarMode): string {
  const q = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: `openid email ${calendarScopeFor(mode)}`,
    access_type: "offline",
    prompt: "consent",
    // In read-only mode, don't fold in write access granted earlier.
    include_granted_scopes: mode === "sync" ? "true" : "false",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
}

const tokenSchema = z.object({
  access_token: z.string(),
  refresh_token: z.string().optional(),
  id_token: z.string().optional(),
  scope: z.string().optional(),
});

const idClaimsSchema = z.object({ email: z.string(), email_verified: z.boolean().optional() });

/** Sign-in for reading Google Docs: a one-hour access token, nothing stored in the database. */
export function docsAuthUrl(config: GoogleConfig, redirectUri: string, state: string): string {
  const q = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: `openid email ${DOCS_SCOPE}`,
    access_type: "online",
    prompt: "select_account",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q.toString()}`;
}

/** Swaps a Docs sign-in code for a short-lived access token. */
export async function exchangeDocsCode(
  config: GoogleConfig,
  code: string,
  redirectUri: string,
): Promise<{ accessToken: string; scopes: string[] }> {
  const res = await call(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokens = tokenSchema.parse(await res.json());
  return { accessToken: tokens.access_token, scopes: (tokens.scope ?? "").split(" ") };
}

/** Swaps the sign-in code for tokens. The id_token comes straight from Google over TLS, so its claims are read without re-verifying. */
export async function exchangeCode(
  config: GoogleConfig,
  code: string,
  redirectUri: string,
): Promise<{ refreshToken: string; email: string; scopes: string[] }> {
  const res = await call(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokens = tokenSchema.parse(await res.json());
  if (!tokens.refresh_token || !tokens.id_token) throw new GoogleError("http", "Google didn't return a refresh token");
  const payload = tokens.id_token.split(".")[1] ?? "";
  const claims = idClaimsSchema.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
  return { refreshToken: tokens.refresh_token, email: claims.email.toLowerCase(), scopes: (tokens.scope ?? "").split(" ") };
}

export async function accessToken(config: GoogleConfig, refreshToken: string): Promise<{ token: string; scopes: string[] }> {
  const res = await call(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const tokens = tokenSchema.parse(await res.json());
  return { token: tokens.access_token, scopes: (tokens.scope ?? "").split(" ").filter(Boolean) };
}

export async function revoke(refreshToken: string): Promise<void> {
  await call(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: "POST" }).catch(() => undefined);
}

const listSchema = z.object({ items: z.array(googleEventSchema).default([]), nextPageToken: z.string().optional() });

export type EventInput = {
  start: string;
  end: string;
  classId: string;
  /** Left out of a patch to keep what the event already has. */
  summary?: string;
  description?: string;
  location?: string;
  attendees?: { email: string }[];
  /** Ask Google to make a Meet link. */
  addMeet: boolean;
  /** Restores an event that was deleted in Google Calendar. */
  restore?: boolean;
};

/**
 * The calendar event id for a class. Fixed per class, so a repeated or
 * concurrent sync can never add the same class twice (Google answers 409).
 */
export function eventIdFor(classId: string): string {
  return `nxd${classId.replace(/-/g, "").toLowerCase()}`;
}

const IST = "Asia/Kolkata";

function eventBody(e: EventInput) {
  return {
    summary: e.summary,
    description: e.description,
    location: e.location,
    start: { dateTime: e.start, timeZone: IST },
    end: { dateTime: e.end, timeZone: IST },
    attendees: e.attendees,
    extendedProperties: { private: { nxd_class_id: e.classId } },
    ...(e.restore ? { status: "confirmed" } : {}),
    reminders: { useDefault: true },
    ...(e.addMeet ? { conferenceData: { createRequest: { requestId: `nxd-${e.classId}`, conferenceSolutionKey: { type: "hangoutsMeet" } } } } : {}),
  };
}

/** A calendar the app reads (and, when canWrite, writes), with one access token per request. */
export class CalendarClient {
  constructor(
    private readonly token: string,
    readonly calendarId: string,
    readonly canWrite: boolean = false,
  ) {}

  /** Backstop for read-only mode: no request that changes the calendar ever leaves the app. */
  private assertWritable(): void {
    if (!this.canWrite) throw new GoogleError("forbidden", "read-only: calendar writes are turned off");
  }

  private url(path: string, query?: Record<string, string>): string {
    const q = query ? `?${new URLSearchParams(query).toString()}` : "";
    return `${API}/calendars/${encodeURIComponent(this.calendarId)}${path}${q}`;
  }

  private headers(): HeadersInit {
    return { authorization: `Bearer ${this.token}`, "content-type": "application/json" };
  }

  /** Every event instance overlapping the window, including deleted ones. */
  async list(timeMin: Date, timeMax: Date): Promise<CalEvent[]> {
    const out: CalEvent[] = [];
    let pageToken: string | undefined;
    for (let page = 0; page < 20; page++) {
      const res = await call(
        this.url("/events", {
          timeMin: timeMin.toISOString(),
          timeMax: timeMax.toISOString(),
          singleEvents: "true",
          showDeleted: "true",
          maxResults: "2500",
          fields: "nextPageToken,items(id,status,summary,start,end,transparency,hangoutLink,attendees(self,responseStatus),extendedProperties)",
          ...(pageToken ? { pageToken } : {}),
        }),
        { headers: this.headers() },
      );
      const data = listSchema.parse(await res.json());
      out.push(...data.items.map(toCalEvent));
      pageToken = data.nextPageToken;
      if (!pageToken) break;
    }
    return out;
  }

  async get(eventId: string): Promise<CalEvent | null> {
    try {
      const res = await call(this.url(`/events/${encodeURIComponent(eventId)}`), { headers: this.headers() });
      return toCalEvent(googleEventSchema.parse(await res.json()));
    } catch (e) {
      if (e instanceof GoogleError && e.kind === "not_found") return null;
      throw e;
    }
  }

  /** Adds the class's event, or restores and updates it if it already exists. */
  async insert(e: EventInput): Promise<CalEvent> {
    this.assertWritable();
    const id = eventIdFor(e.classId);
    try {
      const res = await call(this.url("/events", { conferenceDataVersion: "1", sendUpdates: "all" }), {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify({ id, ...eventBody(e) }),
      });
      return toCalEvent(googleEventSchema.parse(await res.json()));
    } catch (err) {
      if (err instanceof GoogleError && err.kind === "conflict") return this.patch(id, { ...e, restore: true });
      throw err;
    }
  }

  /** Updates an event; with addMeet, also gives it a Meet link if it has none. */
  async patch(eventId: string, e: EventInput): Promise<CalEvent> {
    this.assertWritable();
    const res = await call(this.url(`/events/${encodeURIComponent(eventId)}`, { conferenceDataVersion: "1", sendUpdates: "all" }), {
      method: "PATCH",
      headers: this.headers(),
      body: JSON.stringify(eventBody(e)),
    });
    return toCalEvent(googleEventSchema.parse(await res.json()));
  }

  async remove(eventId: string): Promise<void> {
    this.assertWritable();
    try {
      await call(this.url(`/events/${encodeURIComponent(eventId)}`, { sendUpdates: "all" }), { method: "DELETE", headers: this.headers() });
    } catch (e) {
      if (e instanceof GoogleError && e.kind === "not_found") return;
      throw e;
    }
  }
}
