import { z } from "zod";

/**
 * Default website copy. Admins override any of these fields through
 * site_content key "home" (the website content editor arrives in phase 6);
 * until then these defaults are shown.
 */
export const homeCopySchema = z.object({
  heroEyebrow: z.string(),
  heroTitle: z.string(),
  heroSubtitle: z.string(),
  announcement: z.string().nullable(),
  proof: z.array(z.object({ value: z.string(), label: z.string() })).max(4),
});

export type HomeCopy = z.infer<typeof homeCopySchema>;

export const DEFAULT_HOME_COPY: HomeCopy = {
  heroEyebrow: "Guitar · Piano · Vocals · Live online",
  heroTitle: "Play the songs you love, starting in week one.",
  heroSubtitle:
    "Live online guitar, piano and vocal lessons with working musicians. Learn one-on-one or in small batches, at times that fit around school and work.",
  announcement: null,
  proof: [
    { value: "4", label: "certified teachers" },
    { value: "10–35 yrs", label: "teaching experience each" },
    { value: "Grades 1–8", label: "Trinity & Rockschool prep" },
  ],
};

/** Merges a partial override from the database over the defaults; bad fields are ignored. */
export function mergeHomeCopy(override: unknown): HomeCopy {
  const parsed = homeCopySchema.partial().safeParse(override);
  if (!parsed.success) return DEFAULT_HOME_COPY;
  const clean = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  return { ...DEFAULT_HOME_COPY, ...clean };
}

/** Instrument cards on the home page (prototype copy). */
export const INSTRUMENTS = [
  {
    key: "guitar",
    name: "Guitar",
    text: "Acoustic, electric and fingerstyle. Open chords in week one, barre chords by month three.",
    points: ["Chords, strumming and first songs", "Pentatonic and lead basics", "Rockschool Grades 1–8"],
  },
  {
    key: "keyboard",
    name: "Piano",
    text: "Classical and contemporary. Learn to read music while playing pieces you know.",
    points: ["Posture and five-finger positions", "Sight-reading from week two", "Trinity Grades 1–8"],
  },
  {
    key: "vocals",
    name: "Vocals",
    text: "Hindustani and Western. Breath support, pitch and confidence on the mic.",
    points: ["Sargam and alankars", "Chest, head and mixed voice", "Performance and mic technique"],
  },
] as const;

export const SESSION_MINUTES_DEFAULT = 30;
