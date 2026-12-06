import { describe, expect, it } from "vitest";
import { fieldErrorsFrom, resetPasswordSchema, signUpSchema } from "./schemas";

const valid = { fullName: "Asha Rao", email: " Asha@Example.com ", phone: "+91 98765 43210", instrument: "guitar", password: "longenough" };

describe("signUpSchema", () => {
  it("accepts a valid sign-up and normalises the email", () => {
    const r = signUpSchema.parse(valid);
    expect(r.email).toBe("asha@example.com");
  });
  it("explains each bad field", () => {
    const r = signUpSchema.safeParse({ ...valid, email: "nope", phone: "12", instrument: "harp", password: "short" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(Object.keys(fieldErrorsFrom(r.error)).sort()).toEqual(["email", "instrument", "password", "phone"]);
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
