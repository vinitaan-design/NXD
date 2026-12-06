/**
 * Sheet music library rules shared by the admin screens, Server Actions and
 * (later) the student portal. Pure: no database or browser access.
 */
import { z } from "zod";

export const SHEET_BUCKET = "sheet-music";

export const INSTRUMENTS = ["guitar", "keyboard", "ukulele", "vocals"] as const;
export type Instrument = (typeof INSTRUMENTS)[number];
export const INSTRUMENT_LABEL: Record<Instrument, string> = { guitar: "Guitar", keyboard: "Keyboard", ukulele: "Ukulele", vocals: "Vocals" };

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

export function isInstrument(v: string | null | undefined): v is Instrument {
  return (INSTRUMENTS as readonly string[]).includes(v ?? "");
}
export function isDifficulty(v: string | null | undefined): v is Difficulty {
  return (DIFFICULTIES as readonly string[]).includes(v ?? "");
}

/** Upload rules, matched by the storage bucket's own limits. */
export const FILE_RULES = {
  pdf: { label: "PDF", accept: "application/pdf", types: ["application/pdf"], maxMb: 20 },
  audio: {
    label: "audio",
    accept: "audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,.mp3,.m4a,.wav",
    types: ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/aac", "audio/wav", "audio/x-wav"],
    maxMb: 20,
  },
} as const;
export type FileKind = keyof typeof FILE_RULES;

/** Returns a plain-language problem with a chosen file, or null when it's fine. */
export function fileProblem(kind: FileKind, file: { type: string; size: number; name: string }): string | null {
  const rule = FILE_RULES[kind];
  const typeOk = (rule.types as readonly string[]).includes(file.type) || (kind === "audio" && /\.(mp3|m4a|wav)$/i.test(file.name));
  if (!typeOk) return kind === "pdf" ? "Choose a PDF file." : "Choose an MP3, M4A or WAV file.";
  if (file.size > rule.maxMb * 1024 * 1024) return `That file is over ${rule.maxMb} MB. Use a smaller ${rule.label}.`;
  if (file.size === 0) return "That file is empty.";
  return null;
}

/** Where an upload goes in the bucket: pieces/<folder>/<kind>-<stamp>.<ext>. */
export function storagePath(folder: string, kind: FileKind, fileName: string, stamp: number): string {
  const ext = (fileName.match(/\.([a-z0-9]{2,4})$/i)?.[1] ?? (kind === "pdf" ? "pdf" : "mp3")).toLowerCase();
  return `pieces/${folder}/${kind}-${stamp}.${ext}`;
}

const PATH_RE = /^pieces\/[0-9a-f-]{36}\/(pdf|audio)-\d{10,16}\.[a-z0-9]{2,4}$/;
export function isPiecePath(path: string, kind: FileKind): boolean {
  return PATH_RE.test(path) && path.includes(`/${kind}-`);
}

/** The video id from a YouTube watch, short, embed, shorts or live link; null otherwise. */
export function youtubeId(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/);
      id = m?.[2] ?? null;
    }
  }
  return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
}

/** A clean link to store: https://www.youtube.com/watch?v=<id>. */
export function youtubeWatchUrl(id: string): string {
  return `https://www.youtube.com/watch?v=${id}`;
}

export function youtubeEmbedUrl(stored: string): string | null {
  const id = youtubeId(stored);
  return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
}

export type DescribeInput = {
  title: string;
  composer: string | null;
  instrument: Instrument;
  difficulty: Difficulty;
  hasDemo: boolean;
  hasBackingVideo: boolean;
  hasBackingAudio: boolean;
};

/** The template description, e.g. "Beginner guitar piece: Happy Birthday (Traditional). Includes ...". */
export function describePiece(p: DescribeInput): string {
  const who = p.composer ? ` (${p.composer})` : "";
  const level = `${DIFFICULTY_LABEL[p.difficulty]} ${p.instrument === "vocals" ? "vocal" : p.instrument} piece`;
  const parts = ["sheet music"];
  if (p.hasDemo) parts.push("a demo video");
  if (p.hasBackingVideo) parts.push("a backing track video");
  if (p.hasBackingAudio) parts.push("a backing track you can download");
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  const tip: Record<Difficulty, string> = {
    beginner: "Take it slowly and get each part clean before speeding up.",
    intermediate: "Practise the tricky bars on their own, then play it through with the backing track.",
    advanced: "Work on dynamics and timing once the notes are secure.",
  };
  return `${level}: ${p.title.trim()}${who}. Includes ${list}. ${tip[p.difficulty]}`;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { message: `Use ${max} characters or fewer.` })
    .transform((v) => (v === "" ? null : v));

const youtubeField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (v === "") return null;
    const id = youtubeId(v);
    if (!id) {
      ctx.addIssue({ code: "custom", message: "Paste a YouTube link, like https://youtu.be/abc123." });
      return z.NEVER;
    }
    return youtubeWatchUrl(id);
  });

const pathField = (kind: FileKind, required: boolean) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") {
        if (required) ctx.addIssue({ code: "custom", message: "Upload the sheet music PDF." });
        return null;
      }
      if (!isPiecePath(v, kind)) {
        ctx.addIssue({ code: "custom", message: "That upload didn't finish. Choose the file again." });
        return z.NEVER;
      }
      return v;
    });

export const pieceSchema = z.object({
  id: z.union([z.literal("").transform(() => null), z.uuid()]).optional().transform((v) => v ?? null),
  title: z.string().trim().min(1, { message: "Give the piece a title." }).max(200, { message: "Use 200 characters or fewer." }),
  composer: optionalText(200),
  instrument: z.enum(INSTRUMENTS, { message: "Choose the instrument." }),
  difficulty: z.enum(DIFFICULTIES, { message: "Choose the difficulty." }),
  description: optionalText(2000),
  pdfPath: pathField("pdf", true),
  audioPath: pathField("audio", false),
  demoVideoUrl: youtubeField,
  backingVideoUrl: youtubeField,
});
export type PieceInput = z.output<typeof pieceSchema>;

export const pieceIdSchema = z.object({ id: z.uuid({ message: "Something went wrong. Refresh and try again." }) });

export const assignSchema = z.object({
  pieceId: z.uuid({ message: "Choose a piece." }),
  studentId: z.uuid({ message: "Choose a student." }),
  note: optionalText(500),
});

export const unassignSchema = z.object({ assignmentId: z.uuid(), pieceId: z.uuid(), studentId: z.uuid() });
