import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ActionForm } from "@/components/admin/action-form";
import { AutoScroll } from "@/components/lesson/auto-scroll";
import { PdfPages } from "@/components/lesson/pdf-pages";
import { pickStudent } from "@/components/portal/student-switch";
import { VideoFacade } from "@/components/site/video-facade";
import { ScoreLink } from "@/components/lesson/score-link";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { difficultyLabel, instrumentLabel, SHEET_BUCKET, youtubeId } from "@/lib/admin/sheet-music";
import { toggleLesson } from "@/lib/portal/actions";
import { getStudentLessons } from "@/lib/portal/library";
import { getFamily } from "@/lib/portal/queries";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Lesson" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const SIGNED_SECONDS = 60 * 60;

/** Songs (chords over lyrics) keep their spacing; lesson notes read as paragraphs. */
function looksLikeSong(body: string, instrument: string): boolean {
  return instrument === "any" || /^\s*([A-G][#b]?(m|maj|min|sus|dim|aug|add)?\d*(\/[A-G][#b]?)?\s+){2,}/m.test(body);
}

async function Lesson({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ id }, sp, family] = await Promise.all([params, searchParams, getFamily(), requireStudent()]);
  if (!z.uuid().safeParse(id).success) notFound();
  if (!family.ok) return <ErrorState title="This lesson didn't load">Refresh the page to try again.</ErrorState>;
  const student = pickStudent(family.data.students, sp.s);
  if (!student) notFound();
  const lessons = await getStudentLessons(student.id);
  if (!lessons.ok) return <ErrorState title="This lesson didn't load">Refresh the page to try again.</ErrorState>;
  const summary = lessons.data.find((l) => l.id === id);
  if (!summary) notFound();

  const supabase = await createClient();
  const { data: p } = await supabase
    .from("sheet_music")
    .select("id, title, body, pdf_path, score_url, backing_audio_path, demo_video_url, backing_video_url")
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const bucket = supabase.storage.from(SHEET_BUCKET);
  const safe = p.title.replace(/[^\w\- ]+/g, "").trim() || summary.code;
  const [pdf, audio, download] = await Promise.all([
    p.pdf_path ? bucket.createSignedUrl(p.pdf_path, SIGNED_SECONDS) : Promise.resolve(null),
    p.backing_audio_path ? bucket.createSignedUrl(p.backing_audio_path, SIGNED_SECONDS) : Promise.resolve(null),
    p.backing_audio_path
      ? bucket.createSignedUrl(p.backing_audio_path, SIGNED_SECONDS, { download: `${summary.code} ${safe} backing track` })
      : Promise.resolve(null),
  ]);
  const demo = p.demo_video_url ? youtubeId(p.demo_video_url) : null;
  const backing = p.backing_video_url ? youtubeId(p.backing_video_url) : null;
  const body = p.body?.trim() ?? "";
  const song = body ? looksLikeSong(body, summary.instrument) : false;
  const first = student.name.split(" ")[0] ?? student.name;

  return (
    <>
      <div className="pane-hd">
        <div>
          <p className="small">
            <Link href={`/portal/lessons?s=${student.id}`}>← Lessons</Link>
          </p>
          <h2>{p.title}</h2>
          <div className="row small" style={{ gap: 4, flexWrap: "wrap", marginTop: 6 }}>
            {summary.composer ? <span className="muted">{summary.composer}</span> : null}
            <Chip>{instrumentLabel(summary.instrument)}</Chip>
            {summary.difficulty ? <Chip>{difficultyLabel(summary.difficulty)}</Chip> : null}
            {summary.tags.map((t) => (
              <Chip key={t}>{t}</Chip>
            ))}
          </div>
        </div>
        {summary.done ? <Chip tone="good">Complete</Chip> : null}
      </div>

      {summary.note ? (
        <Card>
          <p className="small">
            <b>Note from your teacher:</b> {summary.note}
          </p>
        </Card>
      ) : null}

      {body && !song ? (
        <Card className="stack article">
          {body.split(/\n{2,}|(?<=\.)\s+(?=Practi[cs]e:)/).map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </Card>
      ) : null}

      {body && song ? (
        <AutoScroll label={`${p.title}: chords and lyrics`}>
          <pre className="song">{body}</pre>
        </AutoScroll>
      ) : null}

      {pdf?.data ? (
        <AutoScroll label={`${p.title}: sheet music`} height="80vh">
          <PdfPages url={pdf.data.signedUrl} title={p.title} />
        </AutoScroll>
      ) : p.pdf_path ? (
        <p className="small">The sheet music couldn&rsquo;t be loaded. Refresh the page to try again.</p>
      ) : null}

      {p.score_url ? (
        <Card className="stack">
          <ScoreLink url={p.score_url} title={p.title} />
        </Card>
      ) : null}

      {audio?.data ? (
        <Card className="stack">
          <h3>Backing track</h3>
          <audio controls preload="none" src={audio.data.signedUrl} style={{ width: "100%" }}>
            <a href={audio.data.signedUrl}>Play the backing track</a>
          </audio>
          {download?.data ? (
            <a className="btn btn-sm btn-ghost" style={{ alignSelf: "flex-start" }} href={download.data.signedUrl}>
              Download backing track
            </a>
          ) : null}
        </Card>
      ) : null}

      {demo || backing ? (
        <div className="grid g2">
          {demo ? (
            <div className="stack" style={{ gap: 6 }}>
              <h3>Demo</h3>
              <VideoFacade source={{ kind: "video", id: demo }} title={`${p.title}: demo`} />
            </div>
          ) : null}
          {backing ? (
            <div className="stack" style={{ gap: 6 }}>
              <h3>Play along</h3>
              <VideoFacade source={{ kind: "video", id: backing }} title={`${p.title}: backing track video`} />
            </div>
          ) : null}
        </div>
      ) : null}

      <Card className="row between">
        <span className="small">{summary.done ? `${first} finished this lesson.` : `Practise it, then mark it complete for ${first}.`}</span>
        <ActionForm
          action={toggleLesson}
          submitLabel={summary.done ? "Mark not done" : "Mark complete"}
          variant={summary.done ? "ghost" : "primary"}
          inline
          pendingLabel="Saving…"
        >
          <input type="hidden" name="lessonId" value={p.id} />
          <input type="hidden" name="studentId" value={student.id} />
          <input type="hidden" name="done" value={summary.done ? "0" : "1"} />
        </ActionForm>
      </Card>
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
