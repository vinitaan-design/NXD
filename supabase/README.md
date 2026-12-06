# Database (Supabase)

Migrations live in `supabase/migrations` and are applied in filename order.

| Migration | What it does |
| --- | --- |
| `20261205000001_core_schema.sql` | All tables, enums, indexes and row level security |
| `20261205000002_seed_reference_data.sql` | Programs, the four plans (hidden until priced), teachers from the current site, default school settings |
| `20261205000003_households.sql` | Households (families) as the billing unit, and payment allocations to split one payment across students and programs |
| `20261205000004_v1_gaps.sql` | Batches, availability, testimonials, lesson progress, order items, plan packs, account deletion |
| `20261206000001_auth_access.sql` | Admin allowlist, linking new logins to imported families, and `my_access()` for roles and free/paid tier |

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
- Visitors write trial requests and contact messages only through `public.submit_enquiry()` (validated, throttled to 3 per phone or email and 60 site-wide per 10 minutes). They can never read `leads`.
- Public contact details and social links live in `school_settings` keys `contact` and `social`; the website shows fallbacks until an admin fills them in.

## Sign-in and account linking

- Admins: add an email to `admin_allowlist` (or use `/admin/access`). That account becomes an admin when it verifies its email; removing the email demotes it.
- When a login's email is verified (Google sign-in is verified immediately), `private.link_account()` looks for imported students with the same contact email:
  - one family matches and it has no login yet: the family is linked, and the parent sees its students and history;
  - several families match: nothing is linked, the students get `needs_review`, and the audit log records it;
  - the family already has a different login: nothing is linked, and the audit log records a conflict;
  - no match: a new family is created with one `lead` student from the sign-up form.
- Matching only ever uses the verified email. Name, phone and instrument from the sign-up form only fill in the new family's own records.
- `public.my_access()` returns the caller's role, `free` / `paid` tier and number of students.

## Tests

`supabase/tests/run.sh` applies every migration (twice, to prove they are idempotent) to a scratch Postgres with stand-ins for Supabase's roles and `auth` schema, then runs `*_test.sql`. CI runs it on every pull request.

## Sign-in and account linking

- Admins: add an email to `admin_allowlist` (or use `/admin/access`). That account becomes an admin when it verifies its email; removing the email demotes it.
- When a login's email is verified (Google sign-in is verified immediately), `private.link_account()` looks for imported students with the same contact email:
  - one family matches and it has no login yet: the family is linked, and the parent sees its students and history;
  - several families match: nothing is linked, the students get `needs_review`, and the audit log records it;
  - the family already has a different login: nothing is linked, and the audit log records a conflict;
  - no match: a new family is created with one `lead` student from the sign-up form.
- Matching only ever uses the verified email. Name, phone and instrument from the sign-up form only fill in the new family's own records.
- `public.my_access()` returns the caller's role, `free` / `paid` tier and number of students.

## Tests

`supabase/tests/run.sh` applies every migration (twice, to prove they are idempotent) to a scratch Postgres with stand-ins for Supabase's roles and `auth` schema, then runs `*_test.sql`. CI runs it on every pull request.

## Historical data

`scripts/legacy_import/build_backfill.py` turns the "Finances NXD" Google Sheet (exported as .xlsx) into a re-runnable SQL backfill plus a review list. Its output contains real student data, so it is written outside the repo and must never be committed.
