import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { CalendarClient, GoogleError, eventIdFor, authUrl, hasCalendarAccess, CALENDAR_SCOPE, CALENDAR_READ_SCOPE } = await import("./api");
const { readCalendarMode } = await import("./config");

type Call = { url: string; method: string; body: unknown };

function mockFetch(responses: { status: number; body: unknown }[]): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
      const r = responses.shift() ?? { status: 500, body: {} };
      return new Response(JSON.stringify(r.body), { status: r.status });
    }),
  );
  return calls;
}

const event = { id: "nxdabc", status: "confirmed", start: { dateTime: "2026-12-08T18:30:00+05:30" }, end: { dateTime: "2026-12-08T19:00:00+05:30" }, hangoutLink: "https://meet.google.com/abc-defg-hij" };
const input = { start: "2026-12-08T13:00:00.000Z", end: "2026-12-08T13:30:00.000Z", classId: "0000aaaa-0000-0000-0000-00000000bbbb", summary: "Kid - Guitar", attendees: [{ email: "kid@example.com" }], addMeet: true };

afterEach(() => vi.unstubAllGlobals());

describe("CalendarClient", () => {
  it("adds a class with a fixed id, a Meet request and invites", async () => {
    const calls = mockFetch([{ status: 200, body: event }]);
    const ev = await new CalendarClient("tok", "primary", true).insert(input);
    expect(ev.meetUrl).toBe("https://meet.google.com/abc-defg-hij");
    const call = calls[0];
    expect(call?.method).toBe("POST");
    expect(call?.url).toContain("sendUpdates=all");
    expect(call?.url).toContain("conferenceDataVersion=1");
    expect(call?.body).toMatchObject({
      id: "nxd0000aaaa00000000000000000000bbbb",
      attendees: [{ email: "kid@example.com" }],
      extendedProperties: { private: { nxd_class_id: input.classId } },
      conferenceData: { createRequest: { conferenceSolutionKey: { type: "hangoutsMeet" } } },
    });
  });

  it("restores the event when it already exists (409), so a class is never added twice", async () => {
    const calls = mockFetch([
      { status: 409, body: { error: "duplicate" } },
      { status: 200, body: event },
    ]);
    await new CalendarClient("tok", "primary", true).insert(input);
    expect(calls[1]?.method).toBe("PATCH");
    expect(calls[1]?.url).toContain(`/events/${eventIdFor(input.classId)}`);
    expect(calls[1]?.body).toMatchObject({ status: "confirmed" });
  });

  it("maps auth failures to revoked and treats a missing event on delete as done", async () => {
    mockFetch([{ status: 401, body: {} }]);
    await expect(new CalendarClient("tok", "primary").list(new Date(), new Date())).rejects.toMatchObject({ kind: "revoked" });
    mockFetch([{ status: 410, body: {} }]);
    await expect(new CalendarClient("tok", "primary", true).remove("x")).resolves.toBeUndefined();
    mockFetch([{ status: 500, body: {} }]);
    await expect(new CalendarClient("tok", "primary", true).remove("x")).rejects.toBeInstanceOf(GoogleError);
  });
});

describe("read-only calendar", () => {
  it("never sends a request that changes the calendar", async () => {
    const calls = mockFetch([{ status: 200, body: event }]);
    const client = new CalendarClient("tok", "primary");
    await expect(client.insert(input)).rejects.toMatchObject({ kind: "forbidden" });
    await expect(client.patch("nxdabc", input)).rejects.toMatchObject({ kind: "forbidden" });
    await expect(client.remove("nxdabc")).rejects.toMatchObject({ kind: "forbidden" });
    expect(calls).toHaveLength(0);
    await expect(client.get("nxdabc")).resolves.toMatchObject({ id: "nxdabc" });
  });

  it("is the default mode and asks Google for read-only access", () => {
    expect(readCalendarMode({})).toBe("read_only");
    expect(readCalendarMode({ GOOGLE_CALENDAR_MODE: "anything" })).toBe("read_only");
    expect(readCalendarMode({ GOOGLE_CALENDAR_MODE: " Sync " })).toBe("sync");
    const config = { clientId: "id.apps.googleusercontent.com", clientSecret: "s", tokenKey: Buffer.alloc(32) };
    const read = new URL(authUrl(config, "https://x/cb", "st", "read_only")).searchParams;
    expect(read.get("scope")).toBe(`openid email ${CALENDAR_READ_SCOPE}`);
    expect(read.get("include_granted_scopes")).toBe("false");
    expect(new URL(authUrl(config, "https://x/cb", "st", "sync")).searchParams.get("scope")).toBe(`openid email ${CALENDAR_SCOPE}`);
  });

  it("accepts read-only access only in read-only mode", () => {
    expect(hasCalendarAccess([CALENDAR_READ_SCOPE], "read_only")).toBe(true);
    expect(hasCalendarAccess([CALENDAR_READ_SCOPE], "sync")).toBe(false);
    expect(hasCalendarAccess([CALENDAR_SCOPE], "read_only")).toBe(true);
    expect(hasCalendarAccess(["openid"], "read_only")).toBe(false);
  });
});
