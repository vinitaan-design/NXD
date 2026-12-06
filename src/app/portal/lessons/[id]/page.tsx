import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ActionForm } from "@/components/admin/action-form";
import { pickStudent } from "@/components/portal/student-switch";
import { VideoFacade } from "@/components/site/video-facade";
import { LinkButton } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { toggleLesson } from "@/lib/portal/actions";
import { getDoneLessons } from "@/lib/portal/lessons";
import { getFamily } from "@/lib/portal/queries";
import { youtubeVideoId } from "@/lib/public/youtube";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lesson" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const resourceSchema = z.array(z.object({ kind: z.string().optional(), title: z.string().optional(), url: z.url() }).loose()).catch([]);

async function Lesson({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [viewer, { id }, sp, family] = await Promise.all([requireStudent(), params, searchParams, getFamily()]);
  if (!z.uuid().safeParse(id).success) notFound();
  const supabase = await createClient();
  const { data: lesson } = await supabase
    .from("lessons")
    .select("id, title, body, resources, modules!inner(courses!inner(title, is_getting_started))")
    .eq("id", id)
    .maybeSingle();
  if (!lesson) notFound();
  const gettingStarted = lesson.modules.courses.is_getting_started;
  if (!gettingStarted && viewer.tier === "free") {
    return (
      <>
        <div className="pane-hd">
          <h2>{lesson.title}</h2>
        </div>
        <Card className="stack">
          <p>This lesson is part of the paid plans, where your teacher guides you through it live.</p>
          <div>
            <LinkButton href="/portal/subscription" variant="primary">
              Compare plans
            </LinkButton>
          </div>
        </Card>
      </>
    );
  }
  const student = family.ok ? pickStudent(family.data.students, sp.s) : undefined;
  const done = student ? (await getDoneLessons(student.id)).has(lesson.id) : false;
  const resources = resourceSchema.parse(lesson.resources);
  const paragraphs = (lesson.body ?? "").split(/\n{2,}|(?<=\.)\s+(?=Practi[cs]e:)/).filter(Boolean);

  return (
    <>
      <div className="pane-hd">
        <div>
          <p className="small">
            <Link href={`/portal/lessons${student ? `?s=${student.id}` : ""}`}>← Lessons</Link>
          </p>
          <h2>{lesson.title}</h2>
          <p className="muted small">{lesson.modules.courses.title}</p>
        </div>
        {done ? <Chip tone="good">Complete</Chip> : null}
      </div>
      <Card className="stack article">
        {paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </Card>
      {resources.map((r) => {
        const vid = youtubeVideoId(r.url);
        return vid ? (
          <VideoFacade key={r.url} source={{ kind: "video", id: vid }} title={r.title ?? lesson.title} />
        ) : (
          <a key={r.url} href={r.url} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
            {r.title ?? "Open resource"}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        );
      })}
      {student ? (
        <Card className="row between">
          <span className="small">
            {done ? `${student.name.split(" ")[0]} finished this lesson.` : `Practise it, then mark it complete for ${student.name.split(" ")[0]}.`}
          </span>
          <ActionForm action={toggleLesson} submitLabel={done ? "Mark not done" : "Mark complete"} variant={done ? "ghost" : "primary"} inline pendingLabel="Saving…">
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="studentId" value={student.id} />
            <input type="hidden" name="done" value={done ? "0" : "1"} />
          </ActionForm>
        </Card>
      ) : null}
    </>
  );
}

export default function LessonPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={0} />}>
      <Lesson params={params} searchParams={searchParams} />
    </Suspense>
  );
}
