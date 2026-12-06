import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { CalendarClient, GoogleError, eventIdFor } = await import("./api");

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
    const ev = await new CalendarClient("tok", "primary").insert(input);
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
    await new CalendarClient("tok", "primary").insert(input);
    expect(calls[1]?.method).toBe("PATCH");
    expect(calls[1]?.url).toContain(`/events/${eventIdFor(input.classId)}`);
    expect(calls[1]?.body).toMatchObject({ status: "confirmed" });
  });

  it("maps auth failures to revoked and treats a missing event on delete as done", async () => {
    mockFetch([{ status: 401, body: {} }]);
    await expect(new CalendarClient("tok", "primary").list(new Date(), new Date())).rejects.toMatchObject({ kind: "revoked" });
    mockFetch([{ status: 410, body: {} }]);
    await expect(new CalendarClient("tok", "primary").remove("x")).resolves.toBeUndefined();
    mockFetch([{ status: 500, body: {} }]);
    await expect(new CalendarClient("tok", "primary").remove("x")).rejects.toBeInstanceOf(GoogleError);
  });
});
