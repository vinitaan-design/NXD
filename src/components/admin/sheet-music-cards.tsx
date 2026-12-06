import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState } from "@/components/ui/states";
import { ActionForm, AInput, ASelect } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { assignGroup, assignPiece, unassignGroup, unassignPiece } from "@/lib/admin/sheet-music-actions";
import { ALL_STUDENTS, difficultyLabel, instrumentLabel } from "@/lib/admin/sheet-music";
import { fmtDate } from "@/lib/admin/time";

const ASSIGNABLE_STATUSES = ["lead", "trial", "active", "payment_pending", "paused", "recheck"] as const;

function pieceLabel(p: { code: string; title: string; instrument: string; difficulty: string | null }): string {
  const level = p.difficulty ? `, ${difficultyLabel(p.difficulty)}` : "";
  return `${p.code} · ${p.title} · ${instrumentLabel(p.instrument)}${level}`;
}

function RemoveButton({ assignmentId, pieceId, studentId }: { assignmentId: string; pieceId: string; studentId: string }) {
  return (
    <ActionForm action={unassignPiece} submitLabel="Remove" variant="ghost" size="sm" inline pendingLabel="Removing…">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="pieceId" value={pieceId} />
      <input type="hidden" name="studentId" value={studentId} />
    </ActionForm>
  );
}

/** On a student's page: their pieces, and assigning another. */
export async function StudentSheetMusic({ studentId }: { studentId: string }) {
  await requireAdmin();
  const supabase = await createClient();
  const [assigned, pieces] = await Promise.all([
    supabase
      .from("sheet_music_assignments")
      .select("id, note, assigned_at, sheet_music(id, code, title, instrument, difficulty)")
      .eq("student_id", studentId)
      .order("assigned_at", { ascending: false }),
    supabase.from("sheet_music").select("id, code, title, instrument, difficulty").is("archived_at", null).order("code").limit(1000),
  ]);
  if (assigned.error || pieces.error) return <ErrorState title="Lessons didn't load">Refresh the page to try again.</ErrorState>;
  const have = new Set(assigned.data.map((a) => a.sheet_music?.id));
  const options = pieces.data.filter((p) => !have.has(p.id)).map((p) => ({ value: p.id, label: pieceLabel(p) }));

  return (
    <Card className="stack">
      <div className="row between">
        <h3>Lessons</h3>
        <Link href="/admin/sheet-music" className="small">
          Library
        </Link>
      </div>
      {assigned.data.length ? (
        <div className="list">
          {assigned.data.map((a) =>
            a.sheet_music ? (
              <div key={a.id} className="li">
                <div className="grow">
                  <Link href={`/admin/sheet-music/${a.sheet_music.id}`}>
                    <code>{a.sheet_music.code}</code> {a.sheet_music.title}
                  </Link>
                  <div className="muted small">
                    Given {fmtDate(a.assigned_at)}
                    {a.note ? ` · ${a.note}` : ""}
                  </div>
                </div>
                <RemoveButton assignmentId={a.id} pieceId={a.sheet_music.id} studentId={studentId} />
              </div>
            ) : null,
          )}
        </div>
      ) : (
        <p className="muted small">No lessons given directly yet.</p>
      )}
      {options.length ? (
        <ActionForm action={assignPiece} submitLabel="Assign lesson" size="sm" resetOnSuccess pendingLabel="Assigning…">
          <input type="hidden" name="studentId" value={studentId} />
          <div className="fgrid">
            <ASelect name="pieceId" label="Piece" options={options} placeholder="Choose a piece" required />
            <AInput name="note" label="Note for the student (optional)" maxLength={500} />
          </div>
        </ActionForm>
      ) : pieces.data.length === 0 ? (
        <p className="muted small">
          The library is empty. <Link href="/admin/sheet-music/new">Add a lesson</Link> first.
        </p>
      ) : null}
    </Card>
  );
}

function RemoveGroupButton({ assignmentId, pieceId, label }: { assignmentId: string; pieceId: string; label: string }) {
  return (
    <ActionForm action={unassignGroup} submitLabel="Remove" variant="ghost" size="sm" inline pendingLabel="Removing…">
      <input type="hidden" name="assignmentId" value={assignmentId} />
      <input type="hidden" name="pieceId" value={pieceId} />
      <span className="sr-only">{label}</span>
    </ActionForm>
  );
}

/** On a lesson's page: assign it to a plan, all students or one student, and see who has it. */
export async function PieceStudents({ pieceId, archived }: { pieceId: string; archived: boolean }) {
  await requireAdmin();
  const supabase = await createClient();
  const [assigned, groups, reach, students, plans] = await Promise.all([
    supabase
      .from("sheet_music_assignments")
      .select("id, note, assigned_at, students(id, full_name, status)")
      .eq("sheet_music_id", pieceId)
      .order("assigned_at", { ascending: false }),
    supabase
      .from("sheet_music_plan_assignments")
      .select("id, plan_id, assigned_at, plans(name, is_active)")
      .eq("sheet_music_id", pieceId)
      .order("assigned_at"),
    supabase.rpc("admin_sheet_music_reach", { p_id: pieceId }),
    supabase.from("students").select("id, full_name, programs(name)").in("status", [...ASSIGNABLE_STATUSES]).order("full_name").limit(1000),
    supabase.from("plans").select("id, name, is_active").order("sort_order").order("id"),
  ]);
  if (assigned.error || groups.error || reach.error || students.error || plans.error) {
    return <ErrorState title="Who has this lesson didn't load">Refresh the page to try again.</ErrorState>;
  }
  const have = new Set(assigned.data.map((a) => a.students?.id));
  const studentOptions = students.data
    .filter((s) => !have.has(s.id))
    .map((s) => ({ value: s.id, label: `${s.full_name}${s.programs ? ` · ${s.programs.name}` : ""}` }));
  const taken = new Set(groups.data.map((g) => (g.plan_id === null ? ALL_STUDENTS : String(g.plan_id))));
  const groupOptions = [
    { value: ALL_STUDENTS, label: "All students" },
    ...plans.data.map((p) => ({ value: String(p.id), label: p.is_active ? p.name : `${p.name} (not on sale)` })),
  ].filter((o) => !taken.has(o.value));
  const viaPlan = reach.data.filter((r) => !have.has(r.student_id)).sort((a, b) => a.full_name.localeCompare(b.full_name));
  const total = have.size + viaPlan.length;

  return (
    <Card className="stack" id="assign">
      <div className="row between">
        <h3>Assigned to</h3>
        <span className="muted small">
          {total === 1 ? "1 student has it" : `${total} students have it`}
        </span>
      </div>
      {archived ? (
        <p className="muted small">This lesson is archived. Restore it to assign it to more students.</p>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          {groupOptions.length ? (
            <ActionForm action={assignGroup} submitLabel="Assign to plan" size="sm" resetOnSuccess pendingLabel="Assigning…">
              <input type="hidden" name="pieceId" value={pieceId} />
              <ASelect
                name="target"
                label="A plan"
                options={groupOptions}
                placeholder="Choose a plan"
                hint="Everyone on the plan gets it, including people who join later."
                required
              />
            </ActionForm>
          ) : null}
          {studentOptions.length ? (
            <ActionForm action={assignPiece} submitLabel="Assign to student" size="sm" resetOnSuccess pendingLabel="Assigning…">
              <input type="hidden" name="pieceId" value={pieceId} />
              <div className="fgrid">
                <ASelect name="studentId" label="A student" options={studentOptions} placeholder="Choose a student" required />
                <AInput name="note" label="Note for the student (optional)" maxLength={500} />
              </div>
            </ActionForm>
          ) : null}
        </div>
      )}

      {groups.data.length ? (
        <div className="stack" style={{ gap: 4 }}>
          <h4 className="small">Plans</h4>
          <div className="list">
            {groups.data.map((g) => {
              const label = g.plan_id === null ? "All students" : (g.plans?.name ?? "Plan");
              return (
                <div key={g.id} className="li">
                  <div className="grow">
                    <b>{label}</b> {g.plan_id !== null && g.plans && !g.plans.is_active ? <Chip>Not on sale</Chip> : null}
                    <div className="muted small">Given {fmtDate(g.assigned_at)}</div>
                  </div>
                  <RemoveGroupButton assignmentId={g.id} pieceId={pieceId} label={`Remove ${label}`} />
                </div>
              );
            })}
          </div>
          {viaPlan.length ? (
            <details className="disclose">
              <summary>
                {viaPlan.length === 1 ? "1 student" : `${viaPlan.length} students`} through plans
              </summary>
              <ul className="small" style={{ columns: "14rem", margin: 0, paddingLeft: 18 }}>
                {viaPlan.map((r) => (
                  <li key={r.student_id}>
                    <Link href={`/admin/students/${r.student_id}`}>{r.full_name}</Link>
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <p className="muted small">No current student is on these plans yet. Put students on a plan from their page.</p>
          )}
        </div>
      ) : null}

      <div className="stack" style={{ gap: 4 }}>
        <h4 className="small">Students</h4>
        {assigned.data.length ? (
          <div className="list">
            {assigned.data.map((a) =>
              a.students ? (
                <div key={a.id} className="li">
                  <div className="grow">
                    <Link href={`/admin/students/${a.students.id}`}>{a.students.full_name}</Link>{" "}
                    {a.students.status === "inactive" ? <Chip>Past student</Chip> : null}
                    <div className="muted small">
                      Given {fmtDate(a.assigned_at)}
                      {a.note ? ` · ${a.note}` : ""}
                    </div>
                  </div>
                  <RemoveButton assignmentId={a.id} pieceId={pieceId} studentId={a.students.id} />
                </div>
              ) : null,
            )}
          </div>
        ) : (
          <p className="muted small">Not given to any student directly.</p>
        )}
      </div>
    </Card>
  );
}
