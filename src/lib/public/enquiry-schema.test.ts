import { describe, expect, it } from "vitest";
import { contactSchema, enquiryErrorMessage, trialSchema } from "./enquiry-schema";

const trial = {
  name: "  Test Parent ",
  phone: "+91 90000 00001",
  email: "",
  instrument: "guitar",
  ageBand: "8-12",
  preferredTime: "weekend",
  message: "",
};

describe("trialSchema", () => {
  it("accepts a complete request and trims the name", () => {
    const r = trialSchema.safeParse(trial);
    expect(r.success && r.data.name).toBe("Test Parent");
  });
  it("lowercases an optional email", () => {
    const r = trialSchema.safeParse({ ...trial, email: "Parent@Example.com" });
    expect(r.success && r.data.email).toBe("parent@example.com");
  });
  it("names each missing or bad field", () => {
    const r = trialSchema.safeParse({ ...trial, phone: "12", instrument: "", email: "nope" });
    expect(r.success).toBe(false);
    const paths = r.success ? [] : r.error.issues.map((i) => i.path[0]);
    expect(paths).toEqual(expect.arrayContaining(["phone", "instrument", "email"]));
  });
  it("rejects a filled honeypot", () => {
    expect(trialSchema.safeParse({ ...trial, company: "Spam Inc" }).success).toBe(false);
  });
});

describe("contactSchema", () => {
  it("needs a message", () => {
    expect(contactSchema.safeParse({ name: "A Person", phone: "+91 90000 00002", email: "", message: "" }).success).toBe(false);
    expect(contactSchema.safeParse({ name: "A Person", phone: "+91 90000 00002", email: "", message: "Hello there" }).success).toBe(true);
  });
});

describe("enquiryErrorMessage", () => {
  it("explains throttling and falls back to a generic message", () => {
    expect(enquiryErrorMessage("rate_limited")).toMatch(/already got your request/);
    expect(enquiryErrorMessage("anything else")).toMatch(/didn't send/);
  });
});
