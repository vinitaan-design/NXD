import { describe, expect, it } from "vitest";
import { assignManySchema, describePiece, fileProblem, isPiecePath, pieceSchema, storagePath, youtubeEmbedUrl, youtubeId } from "./sheet-music";

const folder = "3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90";

describe("youtubeId", () => {
  it("reads the usual YouTube link shapes", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtu.be/dQw4w9WgXcQ?si=x")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://m.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });
  it("rejects other sites and junk", () => {
    expect(youtubeId("https://vimeo.com/123456")).toBeNull();
    expect(youtubeId("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
    expect(youtubeId("not a link")).toBeNull();
    expect(youtubeId("javascript:alert(1)")).toBeNull();
  });
  it("embeds without tracking cookies", () => {
    expect(youtubeEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });
});

describe("describePiece", () => {
  it("lists what the piece includes", () => {
    expect(
      describePiece({ title: "Happy Birthday", composer: "Traditional", instrument: "guitar", difficulty: "beginner", hasPdf: true, hasText: false, hasDemo: true, hasBackingVideo: false, hasBackingAudio: true }),
    ).toBe(
      "Beginner guitar lesson: Happy Birthday (Traditional). Includes sheet music, a demo video and a backing track you can download. Take it slowly and get each part clean before speeding up.",
    );
    expect(
      describePiece({ title: "Ave Maria", composer: null, instrument: "vocals", difficulty: "advanced", hasPdf: true, hasText: false, hasDemo: false, hasBackingVideo: false, hasBackingAudio: false }),
    ).toMatch(/^Advanced vocal lesson: Ave Maria\. Includes sheet music\. /);
  });
  it("describes text-only songs without a difficulty", () => {
    expect(
      describePiece({ title: "Jolene", composer: "Dolly Parton", instrument: "any", difficulty: null, hasPdf: false, hasText: true, hasDemo: false, hasBackingVideo: false, hasBackingAudio: false }),
    ).toBe("Lesson: Jolene (Dolly Parton). Includes step-by-step notes.");
  });
});

describe("files", () => {
  it("checks type and size", () => {
    expect(fileProblem("pdf", { type: "application/pdf", size: 1000, name: "a.pdf" })).toBeNull();
    expect(fileProblem("pdf", { type: "image/png", size: 1000, name: "a.png" })).toBe("Choose a PDF file.");
    expect(fileProblem("pdf", { type: "application/pdf", size: 21 * 1024 * 1024, name: "a.pdf" })).toMatch(/over 20 MB/);
    expect(fileProblem("audio", { type: "", size: 1000, name: "track.MP3" })).toBeNull();
  });
  it("builds and recognises upload paths", () => {
    const p = storagePath(folder, "audio", "My Track.MP3", 1765000000000);
    expect(p).toBe(`pieces/${folder}/audio-1765000000000.mp3`);
    expect(isPiecePath(p, "audio")).toBe(true);
    expect(isPiecePath(p, "pdf")).toBe(false);
    expect(isPiecePath("pieces/../secrets/pdf-1765000000000.pdf", "pdf")).toBe(false);
  });
});

describe("pieceSchema", () => {
  const base = {
    title: "  Happy Birthday ",
    composer: "",
    instrument: "guitar",
    difficulty: "beginner",
    description: "",
    pdfPath: `pieces/${folder}/pdf-1765000000000.pdf`,
    audioPath: "",
    demoVideoUrl: "https://youtu.be/dQw4w9WgXcQ",
    backingVideoUrl: "",
    body: "",
    tags: "",
    sortOrder: "",
  };
  it("cleans a valid piece", () => {
    const r = pieceSchema.parse(base);
    expect(r.title).toBe("Happy Birthday");
    expect(r.composer).toBeNull();
    expect(r.demoVideoUrl).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
    expect(r.audioPath).toBeNull();
    expect(r.id).toBeNull();
  });
  it("accepts text-only lessons, tags and order, but needs some content", () => {
    const text = pieceSchema.parse({ ...base, pdfPath: "", demoVideoUrl: "", body: "G  D\nWords", tags: "English, Worship, english", sortOrder: "3", difficulty: "" });
    expect(text.pdfPath).toBeNull();
    expect(text.difficulty).toBeNull();
    expect(text.tags).toEqual(["English", "Worship"]);
    expect(text.sortOrder).toBe(3);
    expect(pieceSchema.safeParse({ ...base, pdfPath: "", demoVideoUrl: "" }).success).toBe(false);
    expect(pieceSchema.parse({ ...base, pdfPath: "", demoVideoUrl: "", scoreUrl: "https://musescore.com/user/1/scores/2/embed" }).scoreUrl).toBe(
      "https://musescore.com/user/1/scores/2",
    );
    expect(pieceSchema.safeParse({ ...base, scoreUrl: "https://example.com/tab" }).success).toBe(false);
    expect(pieceSchema.safeParse({ ...base, instrument: "any" }).success).toBe(true);
  });
  it("needs a YouTube video link and a known instrument", () => {
    expect(pieceSchema.safeParse({ ...base, demoVideoUrl: "https://vimeo.com/1" }).success).toBe(false);
    expect(pieceSchema.safeParse({ ...base, instrument: "drums" }).success).toBe(false);
  });
});

describe("assignManySchema", () => {
  const pieceId = "6f1c2f7e-2b3a-4c1d-9e8f-0a1b2c3d4e5f";
  const student = "0d9e8f7a-6b5c-4d3e-8f1a-2b3c4d5e6f70";
  it("accepts one or more students and an optional note", () => {
    const r = assignManySchema.safeParse({ pieceId, studentIds: [student], note: "" });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.note).toBeNull();
  });
  it("asks for at least one student", () => {
    const r = assignManySchema.safeParse({ pieceId, studentIds: [], note: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.message).toBe("Tick at least one student.");
  });
  it("rejects ids that aren't students", () => {
    expect(assignManySchema.safeParse({ pieceId, studentIds: ["nope"], note: "" }).success).toBe(false);
  });
});
