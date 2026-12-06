import type { Metadata } from "next";
import { Suspense } from "react";
import { PaidGate } from "@/components/portal/paid-gate";
import { VideoFacade } from "@/components/site/video-facade";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState, PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { fmtShortDay, fmtTime } from "@/lib/admin/time";
import { youtubeVideoId } from "@/lib/public/youtube";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Class videos" };

async function Videos() {
  const viewer = await requireStudent();
  if (viewer.tier === "free") return <PaidGate section="videos" />;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("recordings")
    .select("id, drive_url, created_at, students(full_name), classes(starts_at, title, programs(name))")
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) return <ErrorState title="Class videos didn't load">Refresh the page to try again.</ErrorState>;
  return (
    <>
      <div className="pane-hd">
        <div>
          <h2>Class videos</h2>
          <p className="muted small">Recordings of your live classes, newest first.</p>
        </div>
      </div>
      {data.length ? (
        <div className="grid g3">
          {data.map((r) => {
            const when = r.classes ? `${fmtShortDay(r.classes.starts_at)}, ${fmtTime(r.classes.starts_at)}` : fmtShortDay(r.created_at);
            const title = `${r.classes?.title ?? r.classes?.programs?.name ?? "Class"} · ${when}`;
            const yt = youtubeVideoId(r.drive_url);
            const safe = /^https:\/\//.test(r.drive_url);
            return (
              <Card key={r.id} className="stack">
                {yt ? <VideoFacade source={{ kind: "video", id: yt }} title={title} /> : null}
                <div>
                  <b className="small">{title}</b>
                  <div className="muted small">{r.students?.full_name}</div>
                </div>
                {!yt && safe ? (
                  <div>
                    <a className="btn btn-sm btn-brand" href={r.drive_url} target="_blank" rel="noopener noreferrer">
                      Watch recording<span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No recordings yet">
          <p>When your teacher shares a class recording, it shows up here, usually within a day of the class.</p>
        </EmptyState>
      )}
    </>
  );
}

export default function VideosPage() {
  return (
    <Suspense fallback={<PaneSkeleton cards={3} />}>
      <Videos />
    </Suspense>
  );
}
