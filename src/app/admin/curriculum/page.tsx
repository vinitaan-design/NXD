import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CurriculumBuilder, type BuilderLesson } from "@/components/admin/curriculum-builder";
import { Card } from "@/components/ui/card";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireAdmin } from "@/lib/auth/dal";
import { ANY, curriculumHref, curriculumName, parseCurriculumKey, type CurriculumKey } from "@/lib/admin/curriculum";
import { INSTRUMENTS, INSTRUMENT_LABEL, instrumentLabel } from "@/lib/admin/sheet-music";
import { getStudentLevels } from "@/lib/students/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Curriculum" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

interface LessonRow {
  id: string;
  code: string;
  title: string;
  composer: string | null;
  instrument: string;
}

function toBuilder(l: LessonRow): BuilderLesson {
  return { id: l.id, code: l.code, title: l.title, composer: l.composer, instrument: l.instrument, instrumentLabel: instrumentLabel(l.instrument) };
}

async function Builder({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const sp = await searchParams;
  const supabase = await createClient();
  const [plans, levels, lists, library] = await Promise.all([
    supabase.from("plans").select("id, name, is_active").order("sort_order").order("id"),
    getStudentLevels(),
    supabase.from("curriculum_items").select("plan_id, grade").limit(5000),
    supabase.from("sheet_music").select("id, code, title, composer, instrument").is("archived_at", null).order("title").limit(1000),
  ]);
  if (plans.error || lists.error || library.error) {
    return <ErrorState title="The curriculum didn't load">Refresh the page to try again.</ErrorState>;
  }

  const planName = (id: number) => plans.data.find((p) => p.id === id)?.name;
  const key: CurriculumKey = parseCurriculumKey(
    one(sp.plan),
    one(sp.grade),
    plans.data.map((p) => p.id),
    levels.grades,
  );

  let listQuery = supabase
    .from("curriculum_items")
    .select("position, sheet_music(id, code, title, composer, instrument)")
    .order("position")
    .limit(500);
  listQuery = key.planId === null ? listQuery.is("plan_id", null) : listQuery.eq("plan_id", key.planId);
  listQuery = key.grade === null ? listQuery.is("grade", null) : listQuery.eq("grade", key.grade);
  const [current, reach] = await Promise.all([
    listQuery,
    supabase.rpc("admin_curriculum_reach", { p_plan_id: key.planId ?? undefined, p_grade: key.grade ?? undefined }),
  ]);
  if (current.error) return <ErrorState title="This list didn't load">Refresh the page to try again.</ErrorState>;

  // Lists that already have lessons, with their sizes.
  const counts = new Map<string, { key: CurriculumKey; count: number }>();
  for (const row of lists.data) {
    const k = `${row.plan_id ?? ANY}|${row.grade ?? ANY}`;
    const entry = counts.get(k) ?? { key: { planId: row.plan_id, grade: row.grade }, count: 0 };
    entry.count += 1;
    counts.set(k, entry);
  }
  const existing = [...counts.values()].sort((a, b) => curriculumName(a.key, planName).localeCompare(curriculumName(b.key, planName)));
  const name = curriculumName(key, planName);
  const href = curriculumHref(key);
  const initial = current.data.flatMap((r) => (r.sheet_music ? [toBuilder(r.sheet_music)] : []));
  const usedInstruments = new Set(library.data.map((l) => l.instrument));
  const instrumentOptions = INSTRUMENTS.filter((i) => usedInstruments.has(i)).map((i) => ({ value: i, label: INSTRUMENT_LABEL[i] }));
  const reached = reach.error ? null : reach.data;

  return (
    <>
      <Card className="stack">
        <h3>1. Who is this list for?</h3>
        <form className="filters" action="/admin/curriculum">
          <div className="field">
            <label htmlFor="cur-plan">Subscription plan</label>
            <select id="cur-plan" name="plan" defaultValue={key.planId === null ? ANY : String(key.planId)}>
              <option value={ANY}>Every subscription plan (Free included)</option>
              {plans.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.is_active ? "" : " (not on sale)"}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cur-grade">Grade</label>
            <select id="cur-grade" name="grade" defaultValue={key.grade ?? ANY}>
              <option value={ANY}>All grades</option>
              {levels.grades.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn btn-primary">
            Open list
          </button>
        </form>
        {existing.length ? (
          <div className="stack" style={{ gap: 8 }}>
            <p className="small muted">Lists you&rsquo;ve made:</p>
            <nav className="row" aria-label="Your curriculum lists" style={{ gap: 8 }}>
              {existing.map((e) => {
                const h = curriculumHref(e.key);
                return (
                  <Link key={h} href={h} className="btn btn-sm" aria-current={h === href ? "page" : undefined}>
                    {curriculumName(e.key, planName)} ({e.count})
                  </Link>
                );
              })}
            </nav>
          </div>
        ) : null}
        <p className="small">
          {reached === null ? null : reached === 0 ? (
            <>
              <b>No current students match this list yet.</b> Students see a list when they&rsquo;re on its plan and have its grade set (Admin &gt; Students).
            </>
          ) : (
            <>
              <b>
                {reached} current student{reached === 1 ? "" : "s"}
              </b>{" "}
              will see this list. Each student only sees lessons for their own instrument (and &ldquo;any instrument&rdquo; lessons).
            </>
          )}
        </p>
      </Card>
      <h3 style={{ marginTop: 8 }}>2. Add lessons and put them in order</h3>
      <CurriculumBuilder
        key={href}
        listKey={key}
        listName={name}
        initial={initial}
        library={library.data.map(toBuilder)}
        instruments={instrumentOptions}
      />
    </>
  );
}

export default function CurriculumPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Curriculum</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            Pick a plan and grade, add lessons from the library, and drag them into order. Students see the list as their course, step by step.
          </p>
        </div>
      </div>
      <Suspense fallback={<PaneSkeleton cards={2} />}>
        <Builder searchParams={searchParams} />
      </Suspense>
    </>
  );
}
