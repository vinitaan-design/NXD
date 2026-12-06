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
        <LinkButton href="/book-trial" variant="primary" size="sm">
          <span className="hide-xs">Book a free trial</span>
          <span className="show-xs">Free trial</span>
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
