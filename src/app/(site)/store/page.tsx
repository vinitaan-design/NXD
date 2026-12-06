import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Store" };

export default function Page() {
  return (
    <section className="wrap" style={{ paddingBlock: 36 }}>
      <div className="eyebrow">Store</div>
      <h1 style={{ marginTop: 8, fontSize: "clamp(1.9rem,4vw,2.6rem)" }}>Gear, books and practice tracks</h1>
      <div style={{ marginTop: 24 }}>
        <EmptyState title="Coming soon" icon="⏳" action={<LinkButton href="/" variant="primary">Back to home</LinkButton>}>
          <p>The store opens after online payments are set up.</p>
        </EmptyState>
      </div>
    </section>
  );
}
