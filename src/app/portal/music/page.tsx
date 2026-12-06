import type { Metadata } from "next";
import { Suspense } from "react";
import { PaidGate } from "@/components/portal/paid-gate";
import { VideoFacade } from "@/components/site/video-facade";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtDate } from "@/lib/admin/time";
import { DIFFICULTY_LABEL, INSTRUMENT_LABEL, isDifficulty, isInstrument, SHEET_BUCKET, youtubeId } from "@/lib/admin/sheet-music";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My music" };

const SIGNED_SECONDS = 60 * 60;

function Video({ label, url, title }: { label: string; url: string; title: string }) {
  const id = youtubeId(url);
  if (!id) return null;
  return (
    <details className="disclose">
      <summary>{label}</summary>
      <VideoFacade source={{ kind: "video", id }} title={`${title}: ${label.toLowerCase()}`} />
    </details>
  );
}

async function Music() {
  const viewer = await requireStudent();
  if (viewer.tier === "free") return <PaidGate section="music" />;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sheet_music_assignments")
    .select(
      "id, note, assigned_at, students(full_name), sheet_music(id, code, title, composer, instrument, difficulty, description, pdf_path, backing_audio_path, demo_video_url, backing_video_url, archived_at)",
    )
    .order("assigned_at", { ascending: false })
    .limit(60);
  if (error) return <ErrorState title="Your music didn't load">Refresh the page to try again.</ErrorState>;

  // One card per piece, listing every student in the family who has it.
  const pieces = new Map<string, { piece: NonNullable<(typeof data)[number]["sheet_music"]>; who: string[]; notes: string[]; assignedAt: string }>();
  for (const a of data) {
    if (!a.sheet_music || a.sheet_music.archived_at) continue;
    const entry = pieces.get(a.sheet_music.id) ?? { piece: a.sheet_music, who: [], notes: [], assignedAt: a.assigned_at };
    if (a.students) entry.who.push(a.students.full_name.split(" ")[0] ?? a.students.full_name);
    if (a.note) entry.notes.push(a.note);
    pieces.set(a.sheet_music.id, entry);
  }
  const list = [...pieces.values()];

  const bucket = supabase.storage.from(SHEET_BUCKET);
  const files = await Promise.all(
    list.map(async ({ piece: p }) => {
      const safe = p.title.replace(/[^\w\- ]+/g, "").trim() || p.code;
      const [pdf, audio, download] = await Promise.all([
        bucket.createSignedUrl(p.pdf_path, SIGNED_SECONDS),
        p.backing_audio_path ? bucket.createSignedUrl(p.backing_audio_path, SIGNED_SECONDS) : Promise.resolve(null),
        p.backing_audio_path
          ? bucket.createSignedUrl(p.backing_audio_path, SIGNED_SECONDS, { download: `${p.code} ${safe} backing track` })
          : Promise.resolve(null),
      ]);
      return { pdf: pdf.data?.signedUrl ?? null, audio: audio?.data?.signedUrl ?? null, download: download?.data?.signedUrl ?? null };
    }),
  );

  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>My music</h2>
          <p className="muted small">Sheet music, demo videos and backing tracks from your teacher.</p>
        </div>
      </div>
      {list.length ? (
        <div className="grid g2">
          {list.map(({ piece: p, who, notes, assignedAt }, i) => {
            const f = files[i]!;
            return (
              <Card key={p.id} className="stack">
                <div>
                  <h3>{p.title}</h3>
                  <p className="muted small">
                    <span className="mono">{p.code}</span>
                    {p.composer ? ` · ${p.composer}` : ""} · for {who.join(", ")} · added {fmtDate(assignedAt)}
                  </p>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <Chip tone="brand">{isInstrument(p.instrument) ? INSTRUMENT_LABEL[p.instrument] : p.instrument}</Chip>
                  <Chip>{isDifficulty(p.difficulty) ? DIFFICULTY_LABEL[p.difficulty] : p.difficulty}</Chip>
                </div>
                <p className="small">{p.description}</p>
                {notes.map((n) => (
                  <p key={n} className="small">
                    <b>Teacher&rsquo;s note:</b> {n}
                  </p>
                ))}
                {f.pdf ? (
                  <div>
                    <a className="btn btn-sm btn-primary" href={f.pdf} target="_blank" rel="noopener noreferrer">
                      Open sheet music (PDF)<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </div>
                ) : (
                  <p className="small muted">The PDF isn&rsquo;t available right now. Ask your teacher to upload it again.</p>
                )}
                {f.audio ? (
                  <div className="stack" style={{ gap: 6 }}>
                    <span className="small">
                      <b>Backing track</b>
                    </span>
                    <audio controls preload="none" src={f.audio} style={{ width: "100%" }}>
                      <a href={f.audio}>Play the backing track</a>
                    </audio>
                    {f.download ? (
                      <a className="btn btn-sm btn-ghost" style={{ alignSelf: "flex-start" }} href={f.download}>
                        Download backing track
                      </a>
                    ) : null}
                  </div>
                ) : null}
                {p.demo_video_url ? <Video label="Demo video" url={p.demo_video_url} title={p.title} /> : null}
                {p.backing_video_url ? <Video label="Backing track video" url={p.backing_video_url} title={p.title} /> : null}
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No pieces yet">
          <p>When your teacher gives you a piece to learn, its sheet music, demo video and backing track appear here.</p>
        </EmptyState>
      )}
    </>
  );
}

export default function MusicPage() {
  return (
    <Suspense fallback={<PaneSkeleton cards={2} />}>
      <Music />
    </Suspense>
  );
}
