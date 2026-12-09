/**
 * Sheet music library rules shared by the admin screens, Server Actions and
 * (later) the student portal. Pure: no database or browser access.
 */
import { z } from "zod";
import { parseScoreLink } from "./score-links";
import { docIdFromUrl } from "@/lib/google/docs-text";

export const SHEET_BUCKET = "sheet-music";

export const INSTRUMENTS = ["guitar", "keyboard", "ukulele", "vocals", "any"] as const;
export type Instrument = (typeof INSTRUMENTS)[number];
export const INSTRUMENT_LABEL: Record<Instrument, string> = {
  guitar: "Guitar",
  keyboard: "Keyboard",
  ukulele: "Ukulele",
  vocals: "Vocals",
  any: "Any instrument",
};

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

export function isInstrument(v: string | null | undefined): v is Instrument {
  return (INSTRUMENTS as readonly string[]).includes(v ?? "");
}
export function isDifficulty(v: string | null | undefined): v is Difficulty {
  return (DIFFICULTIES as readonly string[]).includes(v ?? "");
}

export function instrumentLabel(v: string): string {
  return isInstrument(v) ? INSTRUMENT_LABEL[v] : v;
}
/** "Not set" for songs without a difficulty yet. */
export function difficultyLabel(v: string | null): string {
  return isDifficulty(v) ? DIFFICULTY_LABEL[v] : "Not set";
}

/** Up to 10 short tags from a comma-separated list, trimmed and without repeats. */
export function parseTags(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(",")) {
    const tag = part.trim().replace(/\s+/g, " ").slice(0, 30);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
    if (out.length === 10) break;
  }
  return out;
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
  difficulty: Difficulty | null;
  hasPdf: boolean;
  hasText: boolean;
  hasScore?: boolean;
  hasDemo: boolean;
  hasBackingVideo: boolean;
  hasBackingAudio: boolean;
};

/** The template description, e.g. "Beginner guitar piece: Happy Birthday (Traditional). Includes ...". */
export function describePiece(p: DescribeInput): string {
  const who = p.composer ? ` (${p.composer})` : "";
  const kind = p.instrument === "any" ? "lesson" : `${p.instrument === "vocals" ? "vocal" : p.instrument} lesson`;
  const level = p.difficulty ? `${DIFFICULTY_LABEL[p.difficulty]} ${kind}` : kind.charAt(0).toUpperCase() + kind.slice(1);
  const parts: string[] = [];
  if (p.hasText) parts.push("step-by-step notes");
  if (p.hasPdf) parts.push("sheet music");
  if (p.hasScore) parts.push("an online score");
  if (p.hasDemo) parts.push("a demo video");
  if (p.hasBackingVideo) parts.push("a backing track video");
  if (p.hasBackingAudio) parts.push("a backing track you can download");
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : (parts[0] ?? "practice material");
  const tip: Record<Difficulty, string> = {
    beginner: "Take it slowly and get each part clean before speeding up.",
    intermediate: "Practise the tricky bars on their own, then play it through with the backing track.",
    advanced: "Work on dynamics and timing once the notes are secure.",
  };
  const advice = p.difficulty ? ` ${tip[p.difficulty]}` : "";
  return `${level}: ${p.title.trim()}${who}. Includes ${list}.${advice}`;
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

const scoreField = z
  .string()
  .trim()
  .default("")
  .transform((v, ctx) => {
    if (v === "") return null;
    const link = parseScoreLink(v);
    if (!link) {
      ctx.addIssue({ code: "custom", message: "Paste a MuseScore, Ultimate Guitar or Songsterr link." });
      return z.NEVER;
    }
    return link.url;
  });

const pathField = (kind: FileKind) =>
  z
    .string()
    .trim()
    .transform((v, ctx) => {
      if (v === "") return null;
      if (!isPiecePath(v, kind)) {
        ctx.addIssue({ code: "custom", message: "That upload didn't finish. Choose the file again." });
        return z.NEVER;
      }
      return v;
    });

export const pieceSchema = z.object({
  id: z.union([z.literal("").transform(() => null), z.uuid()]).optional().transform((v) => v ?? null),
  title: z.string().trim().min(1, { message: "Give the lesson a title." }).max(200, { message: "Use 200 characters or fewer." }),
  composer: optionalText(200),
  instrument: z.enum(INSTRUMENTS, { message: "Choose the instrument." }),
  difficulty: z.union([z.literal("").transform(() => null), z.enum(DIFFICULTIES)], { message: "Choose the difficulty." }),
  description: optionalText(2000),
  body: optionalText(20000),
  tags: z.string().max(400).transform(parseTags),
  sortOrder: z.union([z.literal("").transform(() => 0), z.coerce.number().int().min(0).max(9999)], {
    message: "Use a number from 0 to 9999.",
  }),
  pdfPath: pathField("pdf"),
  audioPath: pathField("audio"),
  scoreUrl: scoreField,
  demoVideoUrl: youtubeField,
  backingVideoUrl: youtubeField,
}).superRefine((v, ctx) => {
  if (!v.pdfPath && !v.body && !v.scoreUrl && !v.demoVideoUrl && !v.backingVideoUrl && !v.audioPath) {
    ctx.addIssue({ code: "custom", path: ["body"], message: "Add lesson text, a PDF, a score link, a video or a backing track." });
  }
});
export type PieceInput = z.output<typeof pieceSchema>;

export const pieceIdSchema = z.object({ id: z.uuid({ message: "Something went wrong. Refresh and try again." }) });

export const assignSchema = z.object({
  pieceId: z.uuid({ message: "Choose a piece." }),
  studentId: z.uuid({ message: "Choose a student." }),
  note: optionalText(500),
});

/** Several students at once, from the lesson page. */
export const assignManySchema = z.object({
  pieceId: z.uuid({ message: "Something went wrong. Refresh and try again." }),
  studentIds: z.array(z.uuid()).min(1, { message: "Tick at least one student." }).max(500, { message: "Pick up to 500 students at a time." }),
  note: optionalText(500),
});

export const unassignSchema = z.object({ assignmentId: z.uuid(), pieceId: z.uuid(), studentId: z.uuid() });

/** "all" = every student; otherwise a plan id. */
export const ALL_STUDENTS = "all";

export const assignGroupSchema = z.object({
  pieceId: z.uuid({ message: "Something went wrong. Refresh and try again." }),
  target: z.union([z.literal(ALL_STUDENTS), z.coerce.number().int().min(1).max(32767)], { message: "Choose a plan, or all students." }),
});

export const unassignGroupSchema = z.object({ assignmentId: z.uuid(), pieceId: z.uuid() });

/** Lessons whose text still has to be copied in start with this line. */
export const TEXT_PLACEHOLDER = "Song text to be added.";

export function isWaitingForText(body: string | null): boolean {
  return !body || body.trimStart().startsWith(TEXT_PLACEHOLDER);
}

export const importDocSchema = z.object({
  pieceId: z.uuid({ message: "Something went wrong. Refresh and try again." }),
  docUrl: z
    .string()
    .trim()
    .min(1, { message: "Paste the Google Doc link." })
    .max(500, { message: "That link is too long." })
    .refine((v) => docIdFromUrl(v) !== null, { message: "Paste a Google Docs link (docs.google.com/document/d/…)." }),
});
