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
    "Tired of learning from YouTube and getting nowhere? With the right guidance you can play any song and sing along. Live online lessons with certified teachers, one-on-one or in small batches.",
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
    text: "Western vocals. Breath support, pitch and confidence, so you can sing along to the songs you love.",
    points: ["Breathing, pitch and warm-ups", "Chest, head and mixed voice", "Performance and mic technique"],
  },
] as const;

/** The founder's story, from the school's current website. */
export const FOUNDER = {
  name: "Nikhil Xavier D'Souza",
  role: "Founder and lead guitar teacher",
  photoUrl: "https://musiclessonsbynxd.com/assets/images/image01.jpg",
  paragraphs: [
    "After 13 years in IT as a Data Science Product Manager, Nikhil left the corporate rat race to teach music and coach fitness full time.",
    "He is a Grade 8 classical fingerstyle guitarist and Grade 5 vocalist who also teaches rock, acoustic, keyboard and Western vocals. He teaches kids from age 4 and adults of all ages.",
    "His belief is simple: music should be a part of every family.",
  ],
} as const;

export const SESSION_MINUTES_DEFAULT = 30;
