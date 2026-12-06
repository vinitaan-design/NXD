import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { openSecret, sealSecret } from "./crypto";

describe("sealSecret / openSecret", () => {
  const key = randomBytes(32);

  it("round-trips and never stores the plain text", () => {
    const sealed = sealSecret("1//refresh-token", key);
    expect(sealed.startsWith("v1.")).toBe(true);
    expect(sealed).not.toContain("refresh-token");
    expect(openSecret(sealed, key)).toBe("1//refresh-token");
  });

  it("uses a fresh IV each time", () => {
    expect(sealSecret("same", key)).not.toBe(sealSecret("same", key));
  });

  it("rejects a wrong key or a tampered value", () => {
    const sealed = sealSecret("secret", key);
    expect(openSecret(sealed, randomBytes(32))).toBeNull();
    const parts = sealed.split(".");
    const tampered = [parts[0], parts[1], parts[2], Buffer.from("x").toString("base64url")].join(".");
    expect(openSecret(tampered, key)).toBeNull();
    expect(openSecret("plain", key)).toBeNull();
  });
});
