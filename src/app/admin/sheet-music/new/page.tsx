import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/card";
import { PaneSkeleton } from "@/components/ui/states";
import { PieceForm } from "@/components/admin/piece-form";
import { requireAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Add sheet music" };

async function NewPiece() {
  await requireAdmin();
  // Uploads for this new piece go in their own folder.
  return <PieceForm folder={crypto.randomUUID()} />;
}

export default function NewPiecePage() {
  return (
    <>
      <div className="pane-hd">
        <div>
          <p className="small">
            <Link href="/admin/sheet-music">← Sheet music</Link>
          </p>
          <h2>Add a piece</h2>
          <p className="muted small" style={{ marginTop: 4 }}>
            It gets its ID (like GTR-0001) when you add it. You can assign it to students on the next screen.
          </p>
        </div>
      </div>
      <Card className="stack">
        <Suspense fallback={<PaneSkeleton cards={0} />}>
          <NewPiece />
        </Suspense>
      </Card>
    </>
  );
}
