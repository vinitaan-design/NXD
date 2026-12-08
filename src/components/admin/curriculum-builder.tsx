"use client";

import { useMemo, useRef, useState, useTransition, type DragEvent } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { moveItem, type CurriculumKey } from "@/lib/admin/curriculum";
import { saveCurriculum } from "@/lib/admin/curriculum-actions";

export interface BuilderLesson {
  id: string;
  code: string;
  title: string;
  composer: string | null;
  instrumentLabel: string;
  instrument: string;
}

interface Props {
  listKey: CurriculumKey;
  listName: string;
  initial: BuilderLesson[];
  library: BuilderLesson[];
  instruments: { value: string; label: string }[];
}

type SaveStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

/**
 * The curriculum builder: the list on the left (drag, or use the arrows, to
 * reorder), the library on the right (press Add). Every change saves itself.
 */
export function CurriculumBuilder({ listKey, listName, initial, library, instruments }: Props) {
  const [items, setItems] = useState<BuilderLesson[]>(initial);
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const [query, setQuery] = useState("");
  const [instrument, setInstrument] = useState("");
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [announce, setAnnounce] = useState("");
  const [, startTransition] = useTransition();
  // Saves run one after another; only the newest list is sent once the previous save ends.
  const pending = useRef<BuilderLesson[] | null>(null);
  const running = useRef(false);

  const flush = async () => {
    if (running.current) return;
    running.current = true;
    while (pending.current) {
      const next = pending.current;
      pending.current = null;
      setStatus({ kind: "saving" });
      const result = await saveCurriculum({ planId: listKey.planId, grade: listKey.grade, lessonIds: next.map((i) => i.id) });
      if (!result.ok && !pending.current) {
        setStatus({ kind: "error", message: result.message });
        running.current = false;
        return;
      }
      if (result.ok && !pending.current) setStatus({ kind: "saved" });
    }
    running.current = false;
  };

  const update = (next: BuilderLesson[], message: string) => {
    setItems(next);
    setAnnounce(message);
    pending.current = next;
    startTransition(() => {
      void flush();
    });
  };

  const retry = () => update(items, "Trying again.");

  const inList = useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const needle = query.trim().toLowerCase();
  const matches = library.filter(
    (l) =>
      (!instrument || l.instrument === instrument) &&
      (!needle || [l.title, l.composer ?? "", l.code].some((t) => t.toLowerCase().includes(needle))),
  );
  const shown = matches.slice(0, 60);

  const add = (lesson: BuilderLesson) => {
    if (inList.has(lesson.id)) return;
    update([...items, lesson], `${lesson.title} added as step ${items.length + 1}.`);
  };
  const remove = (index: number) => {
    const lesson = items[index];
    if (!lesson) return;
    update(
      items.filter((_, i) => i !== index),
      `${lesson.title} removed.`,
    );
  };
  const move = (from: number, to: number) => {
    const lesson = items[from];
    if (!lesson || to < 0 || to >= items.length) return;
    update(moveItem(items, from, to), `${lesson.title} is now step ${to + 1}.`);
  };

  const onDragStart = (index: number) => (e: DragEvent<HTMLLIElement>) => {
    setDragIndex(index);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(index));
  };
  const onDragOver = (e: DragEvent<HTMLLIElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };
  const onDrop = (index: number) => (e: DragEvent<HTMLLIElement>) => {
    e.preventDefault();
    if (dragIndex !== null) move(dragIndex, index);
    setDragIndex(null);
  };

  return (
    <div className="cur-grid">
      <section className="card stack" aria-labelledby="cur-list-title">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h3 id="cur-list-title">
            {listName} <span className="muted small">({items.length} {items.length === 1 ? "lesson" : "lessons"})</span>
          </h3>
          <SaveBadge status={status} onRetry={retry} />
        </div>
        {items.length === 0 ? (
          <div className="cur-empty">
            <p>
              <b>This list is empty.</b>
            </p>
            <p className="muted small">Press &ldquo;Add&rdquo; next to a lesson on the right. Lessons appear here in the order students should do them.</p>
          </div>
        ) : (
          <ol className="cur-list">
            {items.map((l, i) => (
              <li
                key={l.id}
                draggable
                onDragStart={onDragStart(i)}
                onDragOver={onDragOver}
                onDrop={onDrop(i)}
                onDragEnd={() => setDragIndex(null)}
                className={dragIndex === i ? "cur-item dragging" : "cur-item"}
              >
                <span className="cur-handle" aria-hidden="true" title="Drag to move">
                  ⠿
                </span>
                <span className="cur-step">{i + 1}</span>
                <div className="grow">
                  <b>{l.title}</b>
                  <div className="muted small">
                    <code>{l.code}</code> · {l.instrumentLabel}
                    {l.composer ? ` · ${l.composer}` : ""}
                  </div>
                </div>
                <div className="actions">
                  <Button size="sm" variant="ghost" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move ${l.title} up`}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => move(i, i + 1)} disabled={i === items.length - 1} aria-label={`Move ${l.title} down`}>
                    ↓
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => remove(i)}>
                    Remove<span className="sr-only">: {l.title}</span>
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="sr-only" aria-live="polite">
          {announce}
        </p>
      </section>

      <section className="card stack" aria-labelledby="cur-lib-title">
        <h3 id="cur-lib-title">Add from the Lessons library</h3>
        <div className="filters">
          <div className="field">
            <label htmlFor="cur-q">Search title, artist or ID</label>
            <input id="cur-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {instruments.length > 1 ? (
            <div className="field">
              <label htmlFor="cur-i">Instrument</label>
              <select id="cur-i" value={instrument} onChange={(e) => setInstrument(e.target.value)}>
                <option value="">All</option>
                {instruments.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
        {library.length === 0 ? (
          <p className="muted">The library is empty. Add lessons under Lessons first.</p>
        ) : shown.length === 0 ? (
          <p className="muted">No lessons match. Try another word.</p>
        ) : (
          <ul className="list cur-lib">
            {shown.map((l) => {
              const added = inList.has(l.id);
              return (
                <li key={l.id} className="li">
                  <div className="grow">
                    <b>{l.title}</b>
                    <div className="muted small">
                      <code>{l.code}</code> · {l.instrumentLabel}
                      {l.composer ? ` · ${l.composer}` : ""}
                    </div>
                  </div>
                  {added ? (
                    <Chip tone="good">In the list</Chip>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => add(l)}>
                      Add<span className="sr-only">: {l.title}</span>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {matches.length > shown.length ? (
          <p className="muted small">
            Showing {shown.length} of {matches.length}. Search to find the rest.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function SaveBadge({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status.kind === "saving") return <Chip>Saving…</Chip>;
  if (status.kind === "saved") return <Chip tone="good">Saved</Chip>;
  if (status.kind === "error")
    return (
      <div className="row" role="alert" style={{ gap: 8 }}>
        <Chip tone="bad">Not saved</Chip>
        <span className="small">{status.message}</span>
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      </div>
    );
  return <span className="muted small">Changes save by themselves</span>;
}
