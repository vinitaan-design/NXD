import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { SiteHeader } from "@/components/layout/site-header";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="wrap" style={{ paddingBlock: 40 }}>
        <EmptyState title="We couldn't find that page" icon="?" action={<LinkButton href="/" variant="primary">Go to the home page</LinkButton>}>
          <p>The link may be old, or the page may have moved.</p>
        </EmptyState>
      </main>
    </>
  );
}
