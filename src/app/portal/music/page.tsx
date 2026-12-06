import { redirect } from "next/navigation";

/** My music is now part of Lessons. */
export default function MusicPage() {
  redirect("/portal/lessons");
}
