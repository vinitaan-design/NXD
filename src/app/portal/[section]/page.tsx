import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ComingSoon } from "@/components/coming-soon";
import { LockedFeature } from "@/components/locked-feature";
import { PaneSkeleton } from "@/components/ui/states";
import { requireStudent } from "@/lib/auth/dal";
import { findNavItem, isBuilt, placeholderSections, PORTAL_NAV, type NavItem } from "@/lib/navigation";

type Params = Promise<{ section: string }>;

export function generateStaticParams() {
  return placeholderSections(PORTAL_NAV).map((section) => ({ section }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { section } = await params;
  return { title: findNavItem(PORTAL_NAV, section)?.label ?? "Portal" };
}

async function Section({ item }: { item: NavItem }) {
  const viewer = await requireStudent();
  if (item.paidOnly && viewer.tier === "free") return <LockedFeature item={item} />;
  return <ComingSoon item={item} />;
}

export default async function PortalSection({ params }: { params: Params }) {
  const { section } = await params;
  const item = findNavItem(PORTAL_NAV, section);
  if (!item || isBuilt(item)) notFound();
  return (
    <Suspense fallback={<PaneSkeleton />}>
      <Section item={item} />
    </Suspense>
  );
}
