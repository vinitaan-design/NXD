import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState } from "@/components/ui/states";
import { ActionForm, AInput, ASelect } from "@/components/admin/action-form";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { assignPiece, unassignPiece } from "@/lib/admin/sheet-music-actions";
import { DIFFICULTY_LABEL, INSTRUMENT_LABEL, isDifficulty, isInstrument } from "@/lib/admin/sheet-music";
import { fmtDate } from "@/lib/admin/time";

const ASSIGNABLE_STATUSES = ["lead", "trial", "active", "payment_pending", "paused", "recheck"] as const;

function pieceLabel(p: { code: string; title: string; instrument: string; difficulty: string }): string {
  const inst = isInstrument(p.instrument) ? INSTRUMENT_LABEL[p.instrument] : p.instrument;
  const level = isDifficulty(p.difficulty) ? DIFFICULTY_LABEL[p.difficulty] : p.difficulty;
  return `${p.code} · ${p.title} · ${inst}, ${level}`;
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
  if (assigned.error || pieces.error) return <ErrorState title="Sheet music didn't load">Refresh the page to try again.</ErrorState>;
  const have = new Set(assigned.data.map((a) => a.sheet_music?.id));
  const options = pieces.data.filter((p) => !have.has(p.id)).map((p) => ({ value: p.id, label: pieceLabel(p) }));

  return (
    <Card className="stack">
      <div className="row between">
        <h3>Sheet music</h3>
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
        <p className="muted small">No pieces yet.</p>
      )}
      {options.length ? (
        <ActionForm action={assignPiece} submitLabel="Assign piece" size="sm" resetOnSuccess pendingLabel="Assigning…">
          <input type="hidden" name="studentId" value={studentId} />
          <div className="fgrid">
            <ASelect name="pieceId" label="Piece" options={options} placeholder="Choose a piece" required />
            <AInput name="note" label="Note for the student (optional)" maxLength={500} />
          </div>
        </ActionForm>
      ) : pieces.data.length === 0 ? (
        <p className="muted small">
          The library is empty. <Link href="/admin/sheet-music/new">Add a piece</Link> first.
        </p>
      ) : null}
    </Card>
  );
}

/** On a piece's page: who has it, and assigning it to another student. */
export async function PieceStudents({ pieceId, archived }: { pieceId: string; archived: boolean }) {
  await requireAdmin();
  const supabase = await createClient();
  const [assigned, students] = await Promise.all([
    supabase
      .from("sheet_music_assignments")
      .select("id, note, assigned_at, students(id, full_name, status)")
      .eq("sheet_music_id", pieceId)
      .order("assigned_at", { ascending: false }),
    supabase.from("students").select("id, full_name, programs(name)").in("status", [...ASSIGNABLE_STATUSES]).order("full_name").limit(1000),
  ]);
  if (assigned.error || students.error) return <ErrorState title="Students didn't load">Refresh the page to try again.</ErrorState>;
  const have = new Set(assigned.data.map((a) => a.students?.id));
  const options = students.data
    .filter((s) => !have.has(s.id))
    .map((s) => ({ value: s.id, label: `${s.full_name}${s.programs ? ` · ${s.programs.name}` : ""}` }));

  return (
    <Card className="stack">
      <h3>Students with this piece</h3>
      {archived ? (
        <p className="muted small">This piece is archived. Restore it to assign it to more students.</p>
      ) : options.length ? (
        <ActionForm action={assignPiece} submitLabel="Assign" size="sm" resetOnSuccess pendingLabel="Assigning…">
          <input type="hidden" name="pieceId" value={pieceId} />
          <div className="fgrid">
            <ASelect name="studentId" label="Student" options={options} placeholder="Choose a student" required />
            <AInput name="note" label="Note for the student (optional)" maxLength={500} />
          </div>
        </ActionForm>
      ) : null}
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
        <p className="muted small">Not assigned to anyone yet.</p>
      )}
    </Card>
  );
}
