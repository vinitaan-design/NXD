import type { Metadata } from "next";
import { LinkButton } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Blog" };

export default function Page() {
  return (
    <section className="wrap" style={{ paddingBlock: 36 }}>
      <div className="eyebrow">Blog</div>
      <h1 style={{ marginTop: 8, fontSize: "clamp(1.9rem,4vw,2.6rem)" }}>Practice notes from the NXD teachers</h1>
      <div style={{ marginTop: 24 }}>
        <EmptyState title="Coming soon" icon="⏳" action={<LinkButton href="/" variant="primary">Back to home</LinkButton>}>
          <p>Posts on practice, gear and exams arrive with the content tools.</p>
        </EmptyState>
      </div>
    </section>
  );
}
