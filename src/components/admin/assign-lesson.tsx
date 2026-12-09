"use client";

import { useId, useMemo, useState } from "react";
import { ActionForm, ASelect, ATextArea } from "@/components/admin/action-form";
import { assignGroup, assignPieceToStudents } from "@/lib/admin/sheet-music-actions";

interface Option {
  value: string;
  label: string;
}

type Mode = "plan" | "students";

interface AssignLessonProps {
  pieceId: string;
  planOptions: readonly Option[];
  studentOptions: readonly Option[];
}

/** On a lesson's page: pick a subscription plan or one or more students, then assign. */
export function AssignLesson({ pieceId, planOptions, studentOptions }: AssignLessonProps) {
  const uid = useId().replace(/:/g, "");
  const canPlan = planOptions.length > 0;
  const canStudents = studentOptions.length > 0;
  const [mode, setMode] = useState<Mode>(canPlan ? "plan" : "students");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());

  // Students who now have the lesson drop out of the options; forget them.
  const available = useMemo(() => new Set(studentOptions.map((o) => o.value)), [studentOptions]);
  const selected = [...picked].filter((id) => available.has(id));
  const needle = query.trim().toLowerCase();
  const matches = (o: Option) => !needle || o.label.toLowerCase().includes(needle);
  const visible = studentOptions.filter(matches).length;

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const tickVisible = (on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev);
      for (const o of studentOptions) {
        if (!matches(o)) continue;
        if (on) next.add(o.value);
        else next.delete(o.value);
      }
      return next;
    });

  if (!canPlan && !canStudents) {
    return <p className="muted small">Every subscription plan and every current student already has this lesson.</p>;
  }

  return (
    <div className="stack" style={{ gap: 12 }}>
      <fieldset className="check-group">
        <legend>Assign this lesson to</legend>
        <div className="stack" style={{ gap: 6, marginTop: 6 }}>
          <label className="check">
            <input type="radio" name={`mode-${uid}`} value="plan" checked={mode === "plan"} disabled={!canPlan} onChange={() => setMode("plan")} />
            A subscription plan <span className="muted small">(every student on it, now and later)</span>
          </label>
          <label className="check">
            <input
              type="radio"
              name={`mode-${uid}`}
              value="students"
              checked={mode === "students"}
              disabled={!canStudents}
              onChange={() => setMode("students")}
            />
            One or more students <span className="muted small">(only the students you tick)</span>
          </label>
        </div>
      </fieldset>

      {mode === "plan" ? (
        <ActionForm action={assignGroup} submitLabel="Assign to this subscription plan" size="sm" resetOnSuccess pendingLabel="Assigning…">
          <input type="hidden" name="pieceId" value={pieceId} />
          <ASelect
            name="target"
            label="Subscription plan"
            options={planOptions}
            placeholder="Choose a subscription plan"
            hint="Every student on this subscription plan sees the lesson in their portal, including students who join the plan later."
            required
          />
        </ActionForm>
      ) : (
        <ActionForm
          action={assignPieceToStudents}
          submitLabel={selected.length > 1 ? `Assign to ${selected.length} students` : "Assign to this student"}
          size="sm"
          pendingLabel="Assigning…"
        >
          <input type="hidden" name="pieceId" value={pieceId} />
          <fieldset className="check-group">
            <legend>Students</legend>
            <div className="row between" style={{ gap: 8, flexWrap: "wrap" }}>
              <div className="field" style={{ flex: 1, minWidth: 160 }}>
                <label className="sr-only" htmlFor={`find-${uid}`}>
                  Find a student
                </label>
                <input id={`find-${uid}`} type="search" placeholder="Find a student by name" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <span className="small" aria-live="polite">
                {selected.length} selected
              </span>
            </div>
            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => tickVisible(true)} disabled={!visible}>
                {needle ? `Tick all ${visible} shown` : "Tick all"}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => tickVisible(false)} disabled={!selected.length}>
                Clear
              </button>
            </div>
            <div className="stack" style={{ gap: 2, maxHeight: 260, overflowY: "auto", marginTop: 6, padding: 4, border: "1px solid var(--line)", borderRadius: 8 }}>
              {studentOptions.map((o) => (
                // Hidden rows stay in the form so ticks survive a search.
                <label key={o.value} className="check" style={matches(o) ? undefined : { display: "none" }}>
                  <input type="checkbox" name="studentId" value={o.value} checked={picked.has(o.value)} onChange={(e) => toggle(o.value, e.target.checked)} />
                  {o.label}
                </label>
              ))}
              {visible === 0 ? <span className="muted small">No student matches &ldquo;{query}&rdquo;.</span> : null}
            </div>
          </fieldset>
          <ATextArea name="note" label="Note for the students (optional)" rows={2} maxLength={500} />
        </ActionForm>
      )}
    </div>
  );
}
