# Database (Supabase)

Migrations live in `supabase/migrations` and are applied in filename order.

| Migration | What it does |
| --- | --- |
| `20261205000001_core_schema.sql` | All tables, enums, indexes and row level security |
| `20261205000002_seed_reference_data.sql` | Programs, the four plans (hidden until priced), teachers from the current site, default school settings |
| `20261205000003_households.sql` | Households (families) as the billing unit, and payment allocations to split one payment across students and programs |
| `20261205000004_v1_gaps.sql` | Batches and waitlist, teacher availability, testimonials, lesson progress, store cart, trial funnel, multi-month packs, account deletion |
| `20261205000005_prd_decisions.sql` | Product decisions of 5 Dec 2026: billing mode (manual UPI now, Razorpay last), custom and grandfathered prices, 30-min default session length, fixed weekly 1-on-1 slots, session-use rules and `sessions_used()`, instrument flags, consent timestamps, lead UTM and account link, portal invites, manual WhatsApp reminders, currency |

## Tables at a glance

- **People:** `profiles` (one per login; `role` = client / teacher / admin), `students` (one account can hold several, e.g. a parent with two kids; historical students have no account yet), `teachers`, `student_notes` (admin only), `student_months` (per-student monthly amount, lessons scheduled and attended).
- **Families:** `households` groups students who are paid for together (a parent's fitness plan and a child's guitar lessons). When the parent signs up, `households.account_id` links their login and they see every member.
- **Billing:** `payment_allocations` (how one payment splits across students and programs; `is_estimated` marks guesses from the import), `plans`, `subscriptions`, `coupons`, `invoices`, `payments` (Razorpay, manual and imported bank receipts), `orders`.
- **Scheduling:** `classes` (no double-booking a teacher), `enrollments` (attendance), `reschedule_requests`.
- **Learning:** `courses` > `modules` > `lessons`, `lesson_logs`, `homework`, `recordings`, `exam_entries` (RSL and other graded exams).
- **Website:** `media`, `content_slots`, `site_content`, `school_settings`, `posts`, `products`, `leads`, `audit_log`.

## Access rules

- Admins (`profiles.role = 'admin'`) can read and write everything; the audit log is append-only.
- Visitors can read active programs, priced plans, public teachers, published posts, site content and public settings.
- A signed-in client can read their own profile and only the students on their account, with those students' months, payments, invoices, classes, homework, recordings and exams.
- Users can't change their own `role`; payments, invoices and subscriptions are written server-side only.

## Historical data

`scripts/legacy_import/build_backfill.py` turns the "Finances NXD" Google Sheet (exported as .xlsx) into a re-runnable SQL backfill plus a review list. Its output contains real student data, so it is written outside the repo and must never be committed.
