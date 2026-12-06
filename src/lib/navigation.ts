/**
 * Menus for the portal and admin, matching the prototype. Each item says
 * which phase builds it, so unbuilt pages can show a "coming soon" state.
 */

export type Phase = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface NavItem {
  key: string;
  label: string;
  href: string;
  phase: Phase;
  /** Free accounts see the item, but it opens an upgrade prompt. */
  paidOnly?: boolean;
  summary: string;
}

export const PORTAL_NAV: readonly NavItem[] = [
  { key: "overview", label: "Overview", href: "/portal", phase: 1, summary: "Your next class, plan and getting-started lessons." },
  { key: "calendar", label: "Calendar", href: "/portal/calendar", phase: 4, summary: "Your class dates, times and Google Meet links. Free accounts can view the school calendar." },
  { key: "lessons", label: "Lessons", href: "/portal/lessons", phase: 4, summary: "Getting-started lessons for guitar, piano and vocals, and your class history." },
  { key: "music", label: "My music", href: "/portal/music", phase: 4, paidOnly: true, summary: "Sheet music from your teacher, with demo videos and backing tracks." },
  { key: "assignments", label: "Homework", href: "/portal/assignments", phase: 4, paidOnly: true, summary: "Practice work from your teacher, with feedback." },
  { key: "progress", label: "Progress", href: "/portal/progress", phase: 4, paidOnly: true, summary: "Classes attended, lessons completed and your teacher's notes." },
  { key: "videos", label: "Class videos", href: "/portal/videos", phase: 4, paidOnly: true, summary: "Recordings of your live classes." },
  { key: "payments", label: "Payments", href: "/portal/payments", phase: 4, summary: "Invoices, UPI payment details and receipts." },
  { key: "subscription", label: "Subscription", href: "/portal/subscription", phase: 4, summary: "Your plan, sessions left this month and how to change plans." },
  { key: "profile", label: "Profile", href: "/portal/profile", phase: 4, summary: "Student details, goals and contact info." },
] as const;

export const ADMIN_NAV: readonly NavItem[] = [
  { key: "overview", label: "Overview", href: "/admin", phase: 1, summary: "Students, families and what needs attention today." },
  { key: "students", label: "Students", href: "/admin/students", phase: 3, summary: "Students and families, with monthly lesson and payment tracking." },
  { key: "schedule", label: "Scheduling", href: "/admin/schedule", phase: 3, summary: "Classes, weekly slots, reschedule requests and Meet links." },
  { key: "payments", label: "Payments", href: "/admin/payments", phase: 3, summary: "Record UPI and bank payments, invoices and reminders." },
  { key: "sheet-music", label: "Sheet music", href: "/admin/sheet-music", phase: 3, summary: "Sheet music with demo videos and backing tracks, assigned to students." },
  { key: "curriculum", label: "Curriculum", href: "/admin/curriculum", phase: 5, summary: "Courses, lesson plans and feedback." },
  { key: "pricing", label: "Pricing & discounts", href: "/admin/pricing", phase: 3, summary: "Plans, beta pricing, custom family prices and coupons." },
  { key: "blog", label: "Blog", href: "/admin/blog", phase: 6, summary: "Write posts and schedule publishing." },
  { key: "website", label: "Website content", href: "/admin/website", phase: 6, summary: "Edit home page text, media and announcements." },
  { key: "feedback", label: "Feedback & enquiries", href: "/admin/feedback", phase: 2, summary: "Testimonials to approve, trial requests and contact messages." },
  { key: "access", label: "Admin access", href: "/admin/access", phase: 1, summary: "Choose which email addresses get admin access." },
] as const;

export function findNavItem(items: readonly NavItem[], key: string): NavItem | undefined {
  return items.find((item) => item.key === key);
}

/** Every phase up to and including this one has shipped its pages. */
export const BUILT_THROUGH_PHASE: Phase = 4;

export function isBuilt(item: NavItem): boolean {
  return item.phase <= BUILT_THROUGH_PHASE;
}

/** Section keys that use the generic [section] route (not built yet). */
export function placeholderSections(items: readonly NavItem[]): string[] {
  return items.filter((item) => !isBuilt(item)).map((item) => item.key);
}

export function isActive(item: NavItem, pathname: string): boolean {
  const isRoot = item.href === "/portal" || item.href === "/admin";
  return isRoot ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export const PHASE_NAMES: Record<Phase, string> = {
  1: "Foundation",
  2: "Public website",
  3: "Admin core",
  4: "Student portal",
  5: "Teaching tools",
  6: "Content",
  7: "Payments",
};
