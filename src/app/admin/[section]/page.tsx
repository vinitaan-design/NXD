import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComingSoon } from "@/components/coming-soon";
import { ADMIN_NAV, findNavItem, isBuilt, placeholderSections } from "@/lib/navigation";

type Params = Promise<{ section: string }>;

export function generateStaticParams() {
  return placeholderSections(ADMIN_NAV).map((section) => ({ section }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { section } = await params;
  return { title: findNavItem(ADMIN_NAV, section)?.label ?? "Admin" };
}

export default async function AdminSection({ params }: { params: Params }) {
  const { section } = await params;
  const item = findNavItem(ADMIN_NAV, section);
  if (!item || isBuilt(item)) notFound();
  return <ComingSoon item={item} />;
}
