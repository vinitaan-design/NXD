import Link from "next/link";
import { getViewer } from "@/lib/auth/dal";
import { signOut } from "@/lib/auth/actions";
import { LinkButton } from "@/components/ui/button";

/** Right side of the header: log in / start free, or the user's area and log out. */
export async function HeaderAuth() {
  const viewer = await getViewer();
  if (viewer.kind === "visitor") {
    return (
      <>
        <LinkButton href="/login" variant="ghost" size="sm" className="hide-sm">
          Log in
        </LinkButton>
        <LinkButton href="/signup" variant="primary" size="sm">
          Start free
        </LinkButton>
      </>
    );
  }
  return (
    <>
      <LinkButton href={viewer.kind === "admin" ? "/admin" : "/portal"} variant="brand" size="sm">
        {viewer.kind === "admin" ? "Admin" : "My portal"}
      </LinkButton>
      <form action={signOut}>
        <button type="submit" className="btn btn-sm btn-ghost">
          Log out
        </button>
      </form>
    </>
  );
}

export function HeaderAuthFallback() {
  return <span className="skeleton" style={{ width: 150, height: 36, display: "inline-block" }} aria-hidden="true" />;
}

/** Log in link inside the phone menu, where the header's Log in button is hidden. Visitors only. */
export async function MenuLogin() {
  const viewer = await getViewer();
  if (viewer.kind !== "visitor") return null;
  return (
    <Link href="/login" className="show-sm">
      Log in
    </Link>
  );
}
