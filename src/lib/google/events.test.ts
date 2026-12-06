import { describe, expect, it } from "vitest";
import { checkWindow, classDrift, isBusy, slotStarts, titleNamesStudent, toCalEvent, type CalEvent } from "./events";

const ev = (over: Partial<CalEvent>): CalEvent => ({
  id: "e1",
  status: "confirmed",
  summary: "Dentist",
  start: "2026-12-07T12:30:00.000Z",
  end: "2026-12-07T13:30:00.000Z",
  allDay: false,
  transparent: false,
  declined: false,
  nxdClassId: null,
  meetUrl: null,
  ...over,
});

// 6:00–6:30 PM IST on 7 Dec 2026
const w = { start: new Date("2026-12-07T12:30:00.000Z"), end: new Date("2026-12-07T13:00:00.000Z") };
const none = new Set<string>();

describe("toCalEvent", () => {
  it("reads timed, all-day, free and declined events", () => {
    const timed = toCalEvent({
      id: "a",
      status: "confirmed",
      summary: "Gym",
      start: { dateTime: "2026-12-07T18:00:00+05:30" },
      end: { dateTime: "2026-12-07T19:00:00+05:30" },
      attendees: [{ self: true, responseStatus: "declined" }],
      extendedProperties: { private: { nxd_class_id: "c1" } },
    });
    expect(timed.start).toBe("2026-12-07T12:30:00.000Z");
    expect(timed.declined).toBe(true);
    expect(timed.nxdClassId).toBe("c1");
    const allDay = toCalEvent({ id: "b", status: "confirmed", start: { date: "2026-12-07" }, end: { date: "2026-12-08" }, transparency: "transparent" });
    expect(allDay.allDay).toBe(true);
    expect(allDay.transparent).toBe(true);
    expect(isBusy(allDay)).toBe(false);
  });
});

describe("titleNamesStudent", () => {
  it("matches the first name as a whole word", () => {
    expect(titleNamesStudent("Ishan - Guitar", "Ishan Kumar")).toBe(true);
    expect(titleNamesStudent("sai ishan - acoustic", "Ishan Kumar")).toBe(true);
    expect(titleNamesStudent("Ishaan - Guitar", "Ishan Kumar")).toBe(false);
    expect(titleNamesStudent("Noah keys", "Al")).toBe(false);
    expect(titleNamesStudent(null, "Ishan")).toBe(false);
  });
});

describe("checkWindow", () => {
  it("reports an overlapping personal event without its title", () => {
    const r = checkWindow([ev({})], w, { linkedEventIds: none });
    expect(r.clashes).toEqual([{ start: "2026-12-07T12:30:00.000Z", end: "2026-12-07T13:30:00.000Z" }]);
    expect(JSON.stringify(r)).not.toContain("Dentist");
  });

  it("ignores free, declined, cancelled, all-day and touching events", () => {
    const events = [
      ev({ transparent: true }),
      ev({ declined: true }),
      ev({ status: "cancelled" }),
      ev({ allDay: true, start: null, end: null }),
      ev({ start: "2026-12-07T13:00:00.000Z", end: "2026-12-07T14:00:00.000Z" }),
      ev({ start: "2026-12-07T12:00:00.000Z", end: "2026-12-07T12:30:00.000Z" }),
    ];
    expect(checkWindow(events, w, { linkedEventIds: none }).clashes).toEqual([]);
  });

  it("skips NXD class events and the class's own event", () => {
    const events = [ev({ id: "a", nxdClassId: "c9" }), ev({ id: "b" }), ev({ id: "c" })];
    const r = checkWindow(events, w, { linkedEventIds: new Set(["b"]), ignoreEventId: "c" });
    expect(r.clashes).toEqual([]);
  });

  it("finds Nikhil's own event for the same student at the same time", () => {
    const r = checkWindow([ev({ id: "x", summary: "Ishan - Guitar" })], w, { linkedEventIds: none, studentName: "Ishan K" });
    expect(r.existing?.id).toBe("x");
    expect(r.clashes).toEqual([]);
  });

  it("treats a same-name event at another start time as a clash", () => {
    const r = checkWindow([ev({ summary: "Ishan - Guitar", start: "2026-12-07T12:15:00.000Z" })], w, { linkedEventIds: none, studentName: "Ishan" });
    expect(r.existing).toBeNull();
    expect(r.clashes).toHaveLength(1);
  });
});

describe("classDrift", () => {
  const cls = { starts_at: "2026-12-07T12:30:00+00:00", duration_min: 30 };
  it("spots deletes and moves", () => {
    expect(classDrift(undefined, cls)).toEqual({ kind: "deleted" });
    expect(classDrift(ev({ status: "cancelled" }), cls)).toEqual({ kind: "deleted" });
    expect(classDrift(ev({ end: "2026-12-07T13:00:00.000Z" }), cls)).toEqual({ kind: "none" });
    expect(classDrift(ev({}), cls)).toEqual({ kind: "moved", start: "2026-12-07T12:30:00.000Z", durationMin: 60 });
  });
});

describe("slotStarts", () => {
  it("starts on the first matching weekday, in IST", () => {
    // 2026-12-06 is a Sunday; slot on Tuesdays at 18:30 IST.
    const s = slotStarts("2026-12-06", 2, "18:30", 3).map((d) => d.toISOString());
    expect(s).toEqual(["2026-12-08T13:00:00.000Z", "2026-12-15T13:00:00.000Z", "2026-12-22T13:00:00.000Z"]);
    expect(slotStarts("2026-12-06", 0, "07:00:00", 1)[0]?.toISOString()).toBe("2026-12-06T01:30:00.000Z");
  });
});
