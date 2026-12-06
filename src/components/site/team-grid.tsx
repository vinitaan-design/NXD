import Image from "next/image";
import { Card } from "@/components/ui/card";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { getTeam, type TeamMember } from "@/lib/public/content";
import { VideoFacade } from "./video-facade";

function initials(name: string): string {
  return name
    .replace(/^(mr|mrs|ms|dr)\.?\s+/i, "")
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const INSTRUMENT_LABEL: Record<string, string> = {
  guitar: "Guitar",
  keyboard: "Piano / keyboard",
  vocals: "Vocals",
  ukulele: "Ukulele",
  drums: "Drums",
  theory: "Music theory",
};

function TeacherCard({ teacher, detailed }: { teacher: TeamMember; detailed: boolean }) {
  const subjects = teacher.instruments.map((i) => INSTRUMENT_LABEL[i] ?? i).join(" · ");
  return (
    <Card className="stack teacher">
      <div className="row">
        {teacher.photoUrl ? (
          <Image className="team-photo" src={teacher.photoUrl} alt={teacher.photoAlt} width={64} height={64} />
        ) : (
          <span className="team-av" aria-hidden="true">
            {initials(teacher.name)}
          </span>
        )}
        <div>
          <h3>{teacher.name}</h3>
          <p className="muted small">{subjects || "Music teacher"}</p>
        </div>
      </div>
      {teacher.bio ? <p className={detailed ? undefined : "clamp-3"}>{teacher.bio}</p> : <p className="muted">Certified music teacher at NXD.</p>}
      {detailed && teacher.introVideoId ? (
        <VideoFacade source={{ kind: "video", id: teacher.introVideoId }} title={`Meet ${teacher.name}`} caption={`Meet ${teacher.name}`} />
      ) : null}
    </Card>
  );
}

export async function TeamGrid({ detailed = false, limit }: { detailed?: boolean; limit?: number }) {
  const result = await getTeam();
  if (!result.ok) return <ErrorState title="The team didn't load">Refresh the page to try again.</ErrorState>;
  const team = typeof limit === "number" ? result.data.slice(0, limit) : result.data;
  if (!team.length) {
    return (
      <EmptyState title="Teacher profiles are on the way">
        <p>Our teachers&apos; profiles will appear here soon.</p>
      </EmptyState>
    );
  }
  return (
    <div className="grid g4">
      {team.map((t) => (
        <TeacherCard key={t.id} teacher={t} detailed={detailed} />
      ))}
    </div>
  );
}
