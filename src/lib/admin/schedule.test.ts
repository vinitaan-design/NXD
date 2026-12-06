import { describe, expect, it } from "vitest";
import { classReminderText, invoiceReminderText, rpcErrorMessage, sessionsUsed } from "./schedule";

describe("session rules", () => {
  it("counts attended, no-shows and late student cancels, never NXD cancels", () => {
    expect(
      sessionsUsed([
        { status: "attended", lateCancel: false },
        { status: "no_show", lateCancel: false },
        { status: "cancelled_by_student", lateCancel: true },
        { status: "cancelled_by_student", lateCancel: false },
        { status: "cancelled_by_nxd", lateCancel: false },
        { status: "scheduled", lateCancel: false },
      ]),
    ).toBe(3);
  });
});

describe("reminder text", () => {
  it("greets the parent and names the child for a class", () => {
    const text = classReminderText({
      studentName: "Test Kid",
      guardianName: "Test Parent",
      programName: "Guitar",
      startsAt: "2026-12-10T13:00:00Z",
      meetUrl: "https://meet.google.com/abc-defg-hij",
    });
    expect(text).toContain("Hi Test,");
    expect(text).toContain("Test's Guitar class");
    expect(text).toContain("6:30 pm IST");
    expect(text).toContain("https://meet.google.com/abc-defg-hij");
  });
  it("includes the balance and UPI details for an invoice", () => {
    const text = invoiceReminderText({
      studentName: "Adult Student",
      guardianName: null,
      month: "2026-12-01",
      balance: 2700,
      number: "NXD-2612-0001",
      pay: { upiId: "nxd@upi", payeeName: "NXD", note: "Send the screenshot on WhatsApp" },
    });
    expect(text).toContain("December 2026");
    expect(text).toContain("₹2,700");
    expect(text).toContain("nxd@upi (NXD)");
    expect(text).not.toContain("..");
  });
});

describe("rpcErrorMessage", () => {
  it("maps known errors and falls back otherwise", () => {
    expect(rpcErrorMessage("teacher_busy", "x")).toMatch(/already has a class/);
    expect(rpcErrorMessage("something else", "Try again.")).toBe("Try again.");
  });
});
