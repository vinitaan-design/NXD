import Link from "next/link";

export function NoteIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M9 17.5a3 3 0 1 1-2-2.83V4l12-2v13.5a3 3 0 1 1-2-2.83V6.3L9 7.6z" />
    </svg>
  );
}

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="Music Lessons by NXD, home">
      <span className="logo-mark">
        <NoteIcon />
      </span>
      <span>
        <b>NXD</b>
        <small>Music Lessons</small>
      </span>
    </Link>
  );
}
