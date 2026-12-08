# Database (Supabase)

Migrations live in `supabase/migrations` and are applied in filename order.

| Migration | What it does |
| --- | --- |
| `20261205000001_core_schema.sql` | All tables, enums, indexes and row level security |
| `20261205000002_seed_reference_data.sql` | Programs, the four plans (hidden until priced), teachers from the current site, default school settings |
| `20261205000003_households.sql` | Households (families) as the billing unit, and payment allocations to split one payment across students and programs |
| `20261205000004_v1_gaps.sql` | Batches, availability, testimonials, lesson progress, order items, plan packs, account deletion |
| `20261205000005_prd_decisions.sql` | Product decisions of 5 Dec 2026: billing mode (manual UPI now, Razorpay last), custom and grandfathered prices, 30-min default session length, fixed weekly 1-on-1 slots, session-use rules and `sessions_used()`, instrument flags, consent timestamps, lead UTM and account link, portal invites, manual WhatsApp reminders, currency |
| `20261206000001_auth_access.sql` | Admin allowlist, linking new logins to imported families, and `my_access()` for roles and free/paid tier |
| `20261206000002_public_enquiries.sql` | `submit_enquiry()` for the website's trial and contact forms (validated and throttled) |
| `20261206000003_admin_core.sql` | Admin core: subscriptions and invoices for families without a login, invoice numbers, payments that settle invoices, classes from weekly slots, and the atomic `admin_*` functions (record payment, make classes, move a class, mark attendance, month summary). Every admin write is audited by trigger |
| `20261206000004_google_calendar.sql` | Google Calendar link: one admin-only `calendar_connection` row (account, calendar, teacher, refresh token encrypted by the app with `GOOGLE_TOKEN_KEY`), plus `classes.gcal_synced_*` snapshots so sync can tell whether NXD or Google Calendar changed a class |
| `20261206000005_sheet_music.sql` | Sheet music library: `sheet_music` pieces with permanent per-instrument codes (GTR-0001), `sheet_music_assignments`, `admin_duplicate_sheet_music()`, and the private `sheet-music` storage bucket (20 MB, PDF and audio). Families read only pieces and files assigned to their students |
| `20261206000006_student_portal.sql` | Student portal: families see only classes they are booked into (group timetable via `school_timetable()`, no Meet links); household owners edit their students (columns limited by trigger, consent time-stamped) and add learners only through `add_family_student()`; reschedule requests through `request_reschedule()` (notice, monthly allowance, teacher clash) with `reschedule_options()`; homework hand-in; UPI "I have paid" on invoices and `payment_instructions()`; trial and plan requests from the portal as leads; portal invites (`admin_create_portal_invite`, `peek_portal_invite`, `claim_portal_invite`); getting-started lessons for guitar, keyboard and vocals |
| `20261206000007_signup_instruments.sql` | Sign-up with several instruments (incl. music theory): `students.interested_program_ids` keeps every ticked instrument, the first is the main `program_id`; `private.link_account` reads the new `programs` list and still accepts the single `program` |
| `20261206000008_student_grades.sql` | Exam grade (`students.grade`) next to level; the grade and level choices live in `school_settings` key `student_levels` (public read, admin edit); families may set the grade on their own students |
| `20261206000009_lessons_library.sql` | One Lessons library: lessons can be text-only (`body`), PDF optional, `tags`, `sort_order`, instrument `any` (SNG codes); `sheet_music_plan_assignments` (plan or all students, resolved live); `sheet_music_progress` + `set_lesson_done`; `family_sheet_music()` and `admin_sheet_music_reach()`; moves the getting-started lessons into the library, assigns them to the Free plan and unpublishes the old courses |
| `20261208000010_lesson_doc_sources.sql` | `sheet_music_sources`: the Google Doc a lesson's text is copied from (admin only), for "Copy text from a Google Doc" and the library's "copy all waiting" button |
| `20261209000013_site_media.sql` | Website content tools: public `site-media` bucket for website photos (JPG/PNG/WebP, 5 MB, admin writes only, no listing), `admin_set_order()` to reorder teachers, showcase videos and Instagram posts in one statement, and audit triggers on `teachers`, `content_slots`, `site_content`, `media` and `posts` |
| `20261209000014_teaching_tools.sql` | Teaching tools: class notes become per student (`lesson_logs.student_id`, `feedback`, `sheet_music_id`; one per class and student; families read only their own students' notes, even in group classes), `homework.sheet_music_id` and `reviewed_at` (one practice task per class and student), `admin_save_class_note()` saves notes, practice (due at the next class unless a date is given) and hands out the library lesson in one step; audit triggers on `lesson_logs` and `homework` |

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
- A signed-in client can read their own profile and only the students on their account or in their family, with those students' months, payments, invoices, classes they are booked into, homework, recordings and exams. Group classes they are not in are visible only through `school_timetable()`, which leaves out the Meet link.
- Families write only through narrow paths: editing their students' own details (a trigger refuses status, plan, price and other admin columns), and the portal functions above. They cannot insert students or reschedule requests directly.
- Portal invites store only a SHA-256 hash of the token. The link `/invite/<token>` keeps the token in an http-only cookie so it survives sign-up; `claim_portal_invite()` then links the family, replacing the empty starter family that sign-up made (never one with classes, invoices or payments).
- Users can't change their own `role`; payments, invoices and subscriptions are written by admins only.
- Admin screens change several rows at once only through `admin_*` functions, which run with the caller's rights and raise `forbidden` for non-admins. Their named errors (`teacher_busy`, `invoice_not_open`…) are turned into plain messages in `src/lib/admin/schedule.ts`.
- `audit_log` gets a row (with before/after) for every insert, update or delete a signed-in user makes on students, families, notes, plans, coupons, subscriptions, invoices, payments, allocations, weekly slots, reschedule requests and settings, plus class and attendance changes. Imports with no signed-in user are not logged.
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

## Historical data

`scripts/legacy_import/build_backfill.py` turns the "Finances NXD" Google Sheet (exported as .xlsx) into a re-runnable SQL backfill plus a review list. Its output contains real student data, so it is written outside the repo and must never be committed.
