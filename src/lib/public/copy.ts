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
    "Live online music lessons with certified teachers who have taught for 10 to 35 years. One-on-one or in small batches, for kids from age 4 and for adults.",
  announcement: null,
  proof: [
    { value: "4", label: "certified teachers" },
    { value: "10–35 yrs", label: "teaching experience each" },
    { value: "Age 4+", label: "kids and adults welcome" },
    { value: "100%", label: "live online classes" },
  ],
};

/** Merges a partial override from the database over the defaults; bad fields are ignored. */
export function mergeHomeCopy(override: unknown): HomeCopy {
  const parsed = homeCopySchema.partial().safeParse(override);
  if (!parsed.success) return DEFAULT_HOME_COPY;
  const clean = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  return { ...DEFAULT_HOME_COPY, ...clean };
}

export const INSTRUMENTS = [
  {
    key: "guitar",
    name: "Guitar",
    text: "Acoustic, electric and classical. Chords and strumming first, then songs, scales and grade exams.",
  },
  {
    key: "keyboard",
    name: "Piano and keyboard",
    text: "Read music while playing pieces you know. Technique, chords and exam preparation when you want it.",
  },
  {
    key: "vocals",
    name: "Vocals",
    text: "Western vocals: breath support, pitch, range and confidence singing in front of others.",
  },
  {
    key: "more",
    name: "Ukulele, drums and theory",
    text: "Ukulele and drums for beginners, plus music theory and playing by ear alongside any instrument.",
  },
] as const;

export const SESSION_MINUTES_DEFAULT = 30;
