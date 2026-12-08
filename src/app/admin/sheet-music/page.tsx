import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { LinkButton } from "@/components/ui/button";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ilikeTerm } from "@/lib/admin/queries";
import { WaitingDocsCard, isDocsResult } from "@/components/admin/doc-import";
import { DIFFICULTIES, DIFFICULTY_LABEL, INSTRUMENTS, INSTRUMENT_LABEL, difficultyLabel, instrumentLabel, isDifficulty, isInstrument } from "@/lib/admin/sheet-music";

export const metadata: Metadata = { title: "Lessons" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

async function Library({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const q = (one(sp.q) ?? "").trim().slice(0, 60);
  const instrument = one(sp.instrument);
  const level = one(sp.level);
  const archived = one(sp.archived) === "1";

  const supabase = await createClient();
  let query = supabase
    .from("sheet_music")
    .select("id, code, title, composer, instrument, difficulty, tags, sort_order, pdf_path, score_url, body, demo_video_url, backing_video_url, backing_audio_path, archived_at, sheet_music_assignments(count), sheet_music_plan_assignments(plan_id, plans(name))")
    .order("title")
    .limit(500);
  query = archived ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  if (isInstrument(instrument)) query = query.eq("instrument", instrument);
  if (isDifficulty(level)) query = query.eq("difficulty", level);
  if (q) {
    const term = ilikeTerm(q);
    const clean = q.replace(/[^\p{L}\p{N} -]/gu, "").trim();
    const tag = clean ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase() : "";
    query = query.or(`title.ilike.${term},composer.ilike.${term},code.ilike.${term}${tag ? `,tags.cs.{"${tag}"}` : ""}`);
  }
  const { data, error } = await query;
  if (error) return <ErrorState title="The library didn't load">Refresh the page to try again.</ErrorState>;
  const filtered = Boolean(q || isInstrument(instrument) || isDifficulty(level));

  return (
    <Card className="stack">
      <form className="filters" action="/admin/sheet-music" role="search">
        <div className="field">
          <label htmlFor="sm-q">Search title, artist, ID or tag</label>
          <input id="sm-q" name="q" defaultValue={q} type="search" />
        </div>
        <div className="field">
          <label htmlFor="sm-instrument">Instrument</label>
          <select id="sm-instrument" name="instrument" defaultValue={isInstrument(instrument) ? instrument : ""}>
            <option value="">All</option>
            {INSTRUMENTS.map((i) => (
              <option key={i} value={i}>
                {INSTRUMENT_LABEL[i]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="sm-level">Difficulty</label>
          <select id="sm-level" name="level" defaultValue={isDifficulty(level) ? level : ""}>
            <option value="">All</option>
            {DIFFICULTIES.map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABEL[d]}
              </option>
            ))}
          </select>
        </div>
        {archived ? <input type="hidden" name="archived" value="1" /> : null}
        <button type="submit" className="btn">
          Apply filter
        </button>
        {filtered ? (
          <Link href={archived ? "/admin/sheet-music?archived=1" : "/admin/sheet-music"} className="btn btn-ghost">
            Clear
          </Link>
        ) : null}
      </form>
      {data.length === 0 ? (
        <EmptyState title={filtered ? "No lessons match" : archived ? "Nothing archived" : "No lessons yet"}>
          <p>{filtered ? "Try another search or clear the filters." : archived ? "Archived lessons show up here." : "Add the first lesson: text, a sheet music PDF, videos or a backing track."}</p>
          {!filtered && !archived ? (
            <LinkButton href="/admin/sheet-music/new" variant="brand">
              Add lesson
            </LinkButton>
          ) : null}
        </EmptyState>
      ) : (
        <div className="tbl">
          <table>
            <caption className="sr-only">Lessons</caption>
            <thead>
              <tr>
                <th scope="col">ID</th>
                <th scope="col">Title</th>
                <th scope="col">Instrument</th>
                <th scope="col">Difficulty</th>
                <th scope="col">Includes</th>
                <th scope="col">Assigned to</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => {
                const students = p.sheet_music_assignments[0]?.count ?? 0;
                const groups = p.sheet_music_plan_assignments.map((a) => (a.plan_id === null ? "All students" : (a.plans?.name ?? "Plan")));
                return (
                  <tr key={p.id}>
                    <td>
                      <code>{p.code}</code>
                    </td>
                    <th scope="row">
                      <Link href={`/admin/sheet-music/${p.id}`}>{p.title}</Link>
                      {p.composer ? <div className="muted small">{p.composer}</div> : null}
                    </th>
                    <td>{instrumentLabel(p.instrument)}</td>
                    <td>{difficultyLabel(p.difficulty)}</td>
                    <td>
                      <div className="row" style={{ gap: 4, flexWrap: "wrap" }}>
                        {p.body ? <Chip>Text</Chip> : null}
                        {p.pdf_path ? <Chip>PDF</Chip> : null}
                        {p.score_url ? <Chip>Score link</Chip> : null}
                        {p.demo_video_url ? <Chip tone="accent">Demo</Chip> : null}
                        {p.backing_video_url ? <Chip tone="accent">Backing video</Chip> : null}
                        {p.backing_audio_path ? <Chip tone="accent">Audio</Chip> : null}
                      </div>
                    </td>
                    <td>
                      {groups.length === 0 && students === 0 ? (
                        <span className="muted">Nobody yet</span>
                      ) : (
                        <span className="small">
                          {[...groups, ...(students > 0 ? [`${students} student${students === 1 ? "" : "s"}`] : [])].join(", ")}
                        </span>
                      )}
                    </td>
                    <td>
                      <Link href={`/admin/sheet-music/${p.id}#assign`} className="btn btn-ghost btn-sm">
                        Assign to
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

async function Waiting({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const docs = one((await searchParams).docs);
  return <WaitingDocsCard result={isDocsResult(docs) ? docs : undefined} />;
}

async function ArchiveToggle({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const archived = one(sp.archived) === "1";
  return (
    <nav className="seg" aria-label="Which lessons">
      <Link href="/admin/sheet-music" aria-current={!archived ? "true" : undefined}>
        Library
      </Link>
      <Link href="/admin/sheet-music?archived=1" aria-current={archived ? "true" : undefined}>
        Archived
      </Link>
    </nav>
  );
}

export default function SheetMusicPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Lessons</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Upload a lesson once, then assign it to a student, a plan or all students. Everyone on a plan gets its lessons, including people who join later.
          </p>
        </div>
        <LinkButton href="/admin/sheet-music/new" variant="brand">
          Add lesson
        </LinkButton>
      </div>
      <Suspense fallback={null}>
        <Waiting searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <ArchiveToggle searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<PaneSkeleton cards={1} />}>
        <Library searchParams={searchParams} />
      </Suspense>
    </>
  );
}
