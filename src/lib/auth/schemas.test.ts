import { describe, expect, it } from "vitest";
import { fieldErrorsFrom, resetPasswordSchema, signUpSchema } from "./schemas";

const valid = { fullName: "Asha Rao", email: " Asha@Example.com ", phone: "+91 98765 43210", instruments: ["guitar"], password: "longenough" };

describe("signUpSchema", () => {
  it("accepts a valid sign-up and normalises the email", () => {
    const r = signUpSchema.parse(valid);
    expect(r.email).toBe("asha@example.com");
  });
  it("keeps several instruments in order without repeats, including music theory", () => {
    const r = signUpSchema.parse({ ...valid, instruments: ["vocals", "music-theory", "vocals"] });
    expect(r.instruments).toEqual(["vocals", "music-theory"]);
  });
  it("needs at least one instrument", () => {
    const r = signUpSchema.safeParse({ ...valid, instruments: [] });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrorsFrom(r.error).instruments).toMatch(/at least one/);
  });
  it("explains each bad field", () => {
    const r = signUpSchema.safeParse({ ...valid, email: "nope", phone: "12", instruments: ["harp"], password: "short" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(Object.keys(fieldErrorsFrom(r.error)).sort()).toEqual(["email", "instruments", "password", "phone"]);
    }
  });
});

describe("resetPasswordSchema", () => {
  it("requires matching passwords", () => {
    const r = resetPasswordSchema.safeParse({ password: "longenough", confirm: "different1" });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrorsFrom(r.error).confirm).toMatch(/match/);
  });
});
