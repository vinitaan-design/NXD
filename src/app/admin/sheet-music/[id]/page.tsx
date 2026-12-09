import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { PaneSkeleton } from "@/components/ui/states";
import { ActionForm } from "@/components/admin/action-form";
import { PieceForm } from "@/components/admin/piece-form";
import { PieceStudents } from "@/components/admin/sheet-music-cards";
import { DocImportCard, isDocsResult } from "@/components/admin/doc-import";
import { requireAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { archivePiece, duplicatePiece, restorePiece } from "@/lib/admin/sheet-music-actions";
import { AutoScroll } from "@/components/lesson/auto-scroll";
import { PdfPages } from "@/components/lesson/pdf-pages";
import { SHEET_BUCKET, difficultyLabel, instrumentLabel, youtubeEmbedUrl } from "@/lib/admin/sheet-music";
import { fmtDate } from "@/lib/admin/time";
import { ScoreLink } from "@/components/lesson/score-link";

export const metadata: Metadata = { title: "Lesson" };

type Params = Promise<{ id: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const SIGNED_SECONDS = 60 * 60;

function VideoEmbed({ title, url }: { title: string; url: string }) {
  const src = youtubeEmbedUrl(url);
  if (!src) return null;
  return (
    <figure className="stack" style={{ gap: 6, margin: 0 }}>
      <figcaption className="small">
        <b>{title}</b>{" "}
        <a href={url} target="_blank" rel="noopener noreferrer">
          Open on YouTube<span className="sr-only"> (opens in a new tab)</span>
        </a>
      </figcaption>
      <div style={{ position: "relative", paddingTop: "56.25%", borderRadius: 8, overflow: "hidden", background: "var(--line)" }}>
        <iframe
          src={src}
          title={title}
          loading="lazy"
          allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
        />
      </div>
    </figure>
  );
}

async function Piece({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  await requireAdmin();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const sp = await searchParams;
  const supabase = await createClient();
  const { data: p } = await supabase
    .from("sheet_music")
    .select(
      "id, code, title, composer, instrument, difficulty, description, body, tags, sort_order, pdf_path, score_url, backing_audio_path, demo_video_url, backing_video_url, archived_at, created_at, duplicated_from",
    )
    .eq("id", id)
    .maybeSingle();
  if (!p) notFound();

  const bucket = supabase.storage.from(SHEET_BUCKET);
  const safeName = p.title.replace(/[^\w\- ]+/g, "").trim() || p.code;
  const [source, pdf, audio, audioDownload] = await Promise.all([
    p.duplicated_from
      ? supabase.from("sheet_music").select("id, code").eq("id", p.duplicated_from).maybeSingle().then((r) => r.data)
      : Promise.resolve(null),
    p.pdf_path ? bucket.createSignedUrl(p.pdf_path, SIGNED_SECONDS) : Promise.resolve(null),
    p.backing_audio_path ? bucket.createSignedUrl(p.backing_audio_path, SIGNED_SECONDS) : Promise.resolve(null),
    p.backing_audio_path
      ? bucket.createSignedUrl(p.backing_audio_path, SIGNED_SECONDS, { download: `${p.code} ${safeName} backing track` })
      : Promise.resolve(null),
  ]);
  const saved = Array.isArray(sp.saved) ? sp.saved[0] : sp.saved;
  const docsParam = Array.isArray(sp.docs) ? sp.docs[0] : sp.docs;
  const archived = Boolean(p.archived_at);

  return (
    <>
      <div className="pane-hd sticky">
        <div>
          <p className="small">
            <Link href="/admin/sheet-music">← Lessons</Link>
          </p>
          <h2>
            <code>{p.code}</code> {p.title}
          </h2>
          <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: "wrap" }}>
            <Chip tone="brand">{instrumentLabel(p.instrument)}</Chip>
            <Chip>{difficultyLabel(p.difficulty)}</Chip>
            {p.tags.map((t) => (
              <Chip key={t}>{t}</Chip>
            ))}
            {archived ? <Chip tone="warn">Archived</Chip> : null}
            <span className="muted small">
              Added {fmtDate(p.created_at)}
              {source ? (
                <>
                  {" "}
                  · copied from <Link href={`/admin/sheet-music/${source.id}`}>{source.code}</Link>
                </>
              ) : null}
            </span>
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <ActionForm action={duplicatePiece} submitLabel="Make a copy" variant="default" inline pendingLabel="Copying…">
            <input type="hidden" name="id" value={p.id} />
          </ActionForm>
          <ActionForm
            action={archived ? restorePiece : archivePiece}
            submitLabel={archived ? "Restore lesson" : "Archive lesson"}
            variant="ghost"
            inline
            pendingLabel="Saving…"
          >
            <input type="hidden" name="id" value={p.id} />
          </ActionForm>
        </div>
      </div>
      {saved === "new" ? <Alert tone="good">Added as {p.code}. Assign it to a subscription plan or to students under “Assign to”.</Alert> : null}
      {saved === "copy" ? (
        <Alert tone="good">
          This is a copy with its own ID, {p.code}. Change anything you like and save; the original stays as it was.
        </Alert>
      ) : null}

      <div className="grid g2">
        <Card className="stack">
          <h3>What students get</h3>
          <p className="small">{p.description}</p>
          {p.body ? (
            <AutoScroll label={`${p.title}: lesson text`} height="50vh">
              <pre className="song">{p.body}</pre>
            </AutoScroll>
          ) : null}
          {pdf?.data ? (
            <AutoScroll label={`${p.title}: sheet music`} height="60vh">
              <PdfPages url={pdf.data.signedUrl} title={p.title} />
            </AutoScroll>
          ) : p.pdf_path ? (
            <span className="small">The PDF couldn&rsquo;t be found. Upload it again below.</span>
          ) : null}
          {audio?.data ? (
            <div className="stack" style={{ gap: 6 }}>
              <span className="small">
                <b>Backing track</b>
              </span>
              <audio controls preload="none" src={audio.data.signedUrl} style={{ width: "100%" }}>
                <a href={audio.data.signedUrl}>Play the backing track</a>
              </audio>
              {audioDownload?.data ? (
                <a className="btn btn-sm btn-ghost" style={{ alignSelf: "flex-start" }} href={audioDownload.data.signedUrl}>
                  Download audio
                </a>
              ) : null}
            </div>
          ) : null}
          {p.score_url ? <ScoreLink url={p.score_url} title={p.title} /> : null}
          {p.demo_video_url ? <VideoEmbed title="Demo video" url={p.demo_video_url} /> : null}
          {p.backing_video_url ? <VideoEmbed title="Backing track video" url={p.backing_video_url} /> : null}
        </Card>
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <PieceStudents pieceId={p.id} archived={archived} />
        </Suspense>
      </div>

      <Suspense fallback={<PaneSkeleton cards={0} />}>
        <DocImportCard pieceId={p.id} result={isDocsResult(docsParam) ? docsParam : undefined} />
      </Suspense>

      <Card className="stack">
        <h3>Edit details</h3>
        <PieceForm
          folder={p.id}
          piece={{
            id: p.id,
            title: p.title,
            composer: p.composer,
            instrument: p.instrument,
            difficulty: p.difficulty,
            description: p.description,
            body: p.body,
            tags: p.tags,
            sort_order: p.sort_order,
            pdf_path: p.pdf_path,
            score_url: p.score_url,
            backing_audio_path: p.backing_audio_path,
            demo_video_url: p.demo_video_url,
            backing_video_url: p.backing_video_url,
          }}
        />
      </Card>
    </>
  );
}

export default function PiecePage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <Suspense fallback={<PaneSkeleton cards={2} />}>
      <Piece params={params} searchParams={searchParams} />
    </Suspense>
  );
}
