import { describe, expect, it } from "vitest";
import { canAccess, firstName, homePathFor, resolveViewer } from "./access";

const id = { userId: "u1", email: "asha.rao@example.com", name: "Asha Rao" };

describe("resolveViewer", () => {
  it("is a visitor without an identity", () => {
    expect(resolveViewer(null, null)).toEqual({ kind: "visitor" });
  });
  it("makes admins from the database role", () => {
    expect(resolveViewer(id, { role: "admin", tier: "free", student_count: 0 }).kind).toBe("admin");
  });
  it("gives paid students the paid tier", () => {
    const v = resolveViewer(id, { role: "client", tier: "paid", student_count: 2 });
    expect(v).toMatchObject({ kind: "student", tier: "paid", studentCount: 2 });
  });
  it("fails closed to a free student when access data is missing or odd", () => {
    expect(resolveViewer(id, null)).toMatchObject({ kind: "student", tier: "free", studentCount: 0 });
    expect(resolveViewer(id, { role: "client", tier: "gold", student_count: -1 })).toMatchObject({ tier: "free", studentCount: 0 });
  });
  it("treats teachers as students until the teacher role ships", () => {
    expect(resolveViewer(id, { role: "teacher", tier: "free", student_count: 0 }).kind).toBe("student");
  });
});

describe("canAccess and homePathFor", () => {
  const visitor = resolveViewer(null, null);
  const student = resolveViewer(id, { role: "client", tier: "free", student_count: 1 });
  const admin = resolveViewer(id, { role: "admin", tier: "free", student_count: 0 });

  it("keeps each role in its own area", () => {
    expect([canAccess(visitor, "public"), canAccess(visitor, "portal"), canAccess(visitor, "admin")]).toEqual([true, false, false]);
    expect([canAccess(student, "portal"), canAccess(student, "admin")]).toEqual([true, false]);
    expect([canAccess(admin, "admin"), canAccess(admin, "portal")]).toEqual([true, false]);
  });
  it("sends each role home", () => {
    expect([homePathFor(visitor), homePathFor(student), homePathFor(admin)]).toEqual(["/", "/portal", "/admin"]);
  });
});

describe("firstName", () => {
  it("uses the first word of the name, else the email", () => {
    const student = resolveViewer(id, null);
    expect(student.kind !== "visitor" && firstName(student)).toBe("Asha");
    const noName = resolveViewer({ ...id, name: null }, null);
    expect(noName.kind !== "visitor" && firstName(noName)).toBe("asha.rao");
  });
});
