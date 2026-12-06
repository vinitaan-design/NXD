import Link from "next/link";
import type { FamilyStudent } from "@/lib/portal/queries";

/** Tabs to pick which student a page is about, kept in the ?s= search param. */
export function StudentSwitch({ students, selected, basePath, extra = "" }: { students: FamilyStudent[]; selected: string; basePath: string; extra?: string }) {
  if (students.length < 2) return null;
  return (
    <nav className="seg" aria-label="Choose a student">
      {students.map((s) => (
        <Link key={s.id} href={`${basePath}?s=${s.id}${extra}`} aria-current={s.id === selected ? "true" : undefined} scroll={false}>
          {s.name.split(" ")[0]}
        </Link>
      ))}
    </nav>
  );
}

/** The student chosen by ?s=, else the first one. */
export function pickStudent(students: FamilyStudent[], param: string | string[] | undefined): FamilyStudent | undefined {
  const id = Array.isArray(param) ? param[0] : param;
  return students.find((s) => s.id === id) ?? students[0];
}
