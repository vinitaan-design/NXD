#!/usr/bin/env python3
"""Build a one-off backfill of historical NXD records from the "Finances NXD" sheet.

Usage:
    python3 -I build_backfill.py <finances.xlsx> <out_dir>

Reads three tabs and writes, into <out_dir>:
  backfill.sql   one transaction that inserts students, notes, monthly records,
                 school payments and exam entries (re-runnable: keyed on legacy_key /
                 import_key, so a second run inserts nothing new)
  review.csv     everything the importer could not decide on its own
  summary.txt    counts

Only school income is imported from the bank tab. Personal and household rows,
and all debits, are skipped. The output contains real student data:
keep it out of git.
"""
import csv, datetime as dt, hashlib, re, sys, uuid, warnings, collections
from pathlib import Path

import openpyxl

warnings.filterwarnings("ignore")
NS = uuid.UUID("6f1d1f0e-6e78-4d1c-9a4e-6e5864000000")

# --------------------------------------------------------------------------- maps
PROGRAM_BY_SHEET = {
    "guitar - acoustic": "guitar-acoustic", "guitar - classical": "guitar-classical",
    "guitar - electric": "guitar-electric", "guitar": "guitar", "keyboard": "keyboard",
    "keys": "keyboard", "vocals": "vocals", "ukulele": "ukulele", "ukelele": "ukulele",
    "fitness - app": "fitness-app", "online app": "fitness-app", "fitness - group": "fitness-group",
    "group": "fitness-group", "fitness - live": "fitness-live", "live online": "fitness-live",
    "fitness": "fitness", "only meal plan": "meal-plan", "digital marketing": "digital-marketing",
    "public speaking": "public-speaking",
}
STATUS = {"active": "active", "inactive": "inactive", "recheck soon": "recheck",
          "payment pending": "payment_pending", "": "lead"}
TZ = {"EST": "America/New_York", "EDT": "America/New_York", "PDT": "America/Los_Angeles",
      "PST": "America/Los_Angeles", "AEDT": "Australia/Sydney", "OH": "America/New_York"}
SCHOOL_CATEGORIES = {"guitar", "fitness", "music", "vocals", "keyboard", "keys", "ukelele",
                     "digital marketing", "guitar keyboard", "consulting"}
NOT_A_PERSON = {"", "?", "testing razorpay", "temp student", "nxd", "refund", "other"}
PROGRAM_WORDS = {"guitar", "keys", "keyboard", "vocals", "fitness", "music", "ukulele",
                 "electric guitar", "guitar vocals", "public speaking"}


def sub_to_program(cat, sub):
    c, s = cat.strip().lower(), sub.strip().lower()
    if c == "fitness":
        if "group" in s: return "fitness-group"
        if "live" in s or "1on1" in s: return "fitness-live"
        if "app" in s or s == "online": return "fitness-app"
        if "consult" in s or "call" in s: return "consulting"
        return "fitness"
    if c in ("digital marketing", "consulting"): return "digital-marketing"
    if "public speaking" in s: return "public-speaking"
    if "acoustic" in s: return "guitar-acoustic"
    if "classical" in s: return "guitar-classical"
    if "electric" in s: return "guitar-electric"
    if "vocal" in s or s == "rsl" or c == "vocals": return "vocals"
    if "uke" in s or c == "ukelele": return "ukulele"
    if "key" in s or c in ("keyboard", "keys"): return "keyboard"
    return "guitar" if "guitar" in (c + s) else None


# --------------------------------------------------------------------------- helpers
def q(v):
    if v is None: return "null"
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, (int, float)): return repr(v)
    return "'" + str(v).replace("'", "''") + "'"


def num(v):
    if v in (None, ""): return None
    if isinstance(v, (int, float)): return float(v)
    s = str(v).replace(",", "").replace("₹", "").strip()
    try: return float(s)
    except ValueError: return None


def as_date(v):
    if isinstance(v, dt.datetime): return v.date()
    if isinstance(v, dt.date): return v
    if not v: return None
    for fmt in ("%d/%m/%Y", "%d-%b-%y", "%d %b %Y", "%d %B %Y", "%b %d %Y"):
        try: return dt.datetime.strptime(str(v).strip(), fmt).date()
        except ValueError: pass
    return None


def sid(key):
    return str(uuid.uuid5(NS, key))


def clean_phone(v):
    if v in (None, ""): return None
    s = re.sub(r"[\"'=]", "", str(v)).strip()
    return s or None


def norm(s):
    return re.sub(r"[^a-z ]", "", s.lower()).strip()


def parse_name(label):
    """'Akshay S M - 11 June 2024 (Manu)' -> name, guardian, first_contact, tz, program hint."""
    raw = re.sub(r"\s+", " ", label).strip()
    s, guardian, hint, tz, contact = raw, None, None, None, None
    m = re.search(r"\s+-\s+(\d{1,2} \w+ \d{4}|\w+ \d{1,2} \d{4})", s)
    if m:
        contact = as_date(m.group(1)); s = (s[:m.start()] + s[m.end():]).strip()
    for par in re.findall(r"\(([^)]*)\)", s):
        p = par.strip()
        if p.lower() in PROGRAM_WORDS: hint = p.lower()
        elif re.search(r"recheck|started|restart|\d", p, re.I): pass
        elif p.lower() in ("canada",): pass
        else: guardian = p
    s = re.sub(r"\([^)]*\)", "", s).strip()
    m = re.search(r"\b(EST|EDT|PDT|PST|AEDT|OH)\b", s)
    if m:
        tz = TZ[m.group(1)]; s = (s[:m.start()] + s[m.end():]).strip()
    for w in ("Fitness", "Guitar", "Public Speaking", "Electric Guitar", "Ukulele", "Keyboard"):
        if s.endswith(" " + w):
            hint = hint or w.lower(); s = s[: -len(w)].strip()
    s = re.sub(r"\s+\d.*$", "", s).strip()   # trailing dates like '15 Sep Started'
    return s or raw, guardian, contact, tz, hint


# --------------------------------------------------------------------------- main
def main(xlsx, out_dir):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    wb = openpyxl.load_workbook(xlsx, data_only=True)
    sql, review = [], []
    students = {}          # legacy_key -> dict
    counts = collections.Counter()

    # ---- 1. client list -> students, notes, months
    ws = wb["Client  Lead List"]
    rows = list(ws.iter_rows(values_only=True))
    head = [str(h).strip() if h is not None else "" for h in rows[0]]
    col = {h: i for i, h in enumerate(head)}
    month_cols = [(i, h) for i, h in enumerate(rows[0]) if isinstance(h, dt.datetime)]
    for n, r in enumerate(rows[1:], start=2):
        label = (r[0] or "").strip() if isinstance(r[0], str) else (str(r[0]) if r[0] else "")
        if not label: continue
        name, guardian, contact, tz, _ = parse_name(label)
        key = f"sheet:{n}"
        prog = PROGRAM_BY_SHEET.get(str(r[col["Program"]] or "").strip().lower())
        status_raw = str(r[col["Current Status"]] or "").strip().lower()
        email = r[col["email / IG"]]
        email = str(email).strip() if email else None
        insta = None
        if email and "@" not in email or (email and email.startswith("@")):
            insta, email = email, None
        cpm = num(r[col["Classes per month"]])
        st = dict(id=sid(key), key=key, full_name=name, guardian=guardian, email=email, insta=insta,
                  phone=clean_phone(r[col["Contact Number"]]),
                  location=(str(r[col["Location (India/Other)"]]).strip() if r[col["Location (India/Other)"]] else None),
                  tz=tz, program=prog, status=STATUS.get(status_raw, "lead"),
                  first_contact=as_date(r[col["Date of First Contact"]]) or contact,
                  recheck=as_date(r[col["Re-Check Date"]]),
                  fee=num(r[col["Fee per class"]]), cpm=cpm, monthly=num(r[col["Monthly Fee Due"]]),
                  source="sheet_import", label=label, review=[])
        if cpm and cpm > 31: st["review"].append(f"classes per month = {cpm:g}"); st["cpm"] = None
        if not prog: st["review"].append(f"unknown program '{r[col['Program']]}'")
        students[key] = st
        counts["students_from_sheet"] += 1
        sheet_name_note = f"Name in sheet: {label}" if label != name else None
        comment = r[col["Comments"]]
        extra = [f"{h}: {r[col[h]]}" for h in ("Amount Due", "Total fees due", "Advance Received", "Annual Fee", "Re-Check")
                 if h in col and r[col[h]] not in (None, "", 0)]
        body = "\n".join(x for x in [sheet_name_note, str(comment).strip() if comment else None, *extra] if x)
        if body:
            sql.append(f"insert into public.student_notes (id, student_id, body) values "
                       f"({q(sid(key + ':note'))}, {q(st['id'])}, {q(body)}) on conflict (id) do nothing;")
            counts["notes"] += 1
        for i, h in month_cols:
            v = r[i]
            if v in (None, ""): continue
            a = num(v)
            sql.append(f"insert into public.student_months (student_id, month, amount_inr, note) values "
                       f"({q(st['id'])}, {q(h.date().isoformat())}, {q(a)}, {q(None if a is not None else str(v).strip())}) "
                       f"on conflict (student_id, month) do nothing;")
            counts["month_records"] += 1

    # duplicate names in the sheet
    byname = collections.defaultdict(list)
    for st in students.values(): byname[norm(st["full_name"])].append(st)
    for lst in byname.values():
        if len(lst) > 1:
            for st in lst: st["review"].append("same name appears more than once in the client sheet")

    # ---- households: students who share a parent are one family
    parent = {}
    def find(k):
        parent.setdefault(k, k)
        while parent[k] != k:
            parent[k] = parent[parent[k]]; k = parent[k]
        return k
    def union(a, b): parent[find(a)] = find(b)
    by_guardian = collections.defaultdict(list)
    for st in students.values():
        find(st["key"])
        if st["guardian"]: by_guardian[norm(st["guardian"])].append(st["key"])
    for keys in by_guardian.values():
        for k in keys[1:]: union(keys[0], k)
    # a parent who is also a student ('Monisha Fernando', 'Majula Divya (Monisha)')
    for g, keys in by_guardian.items():
        for st in students.values():
            if g and g in norm(st["full_name"]).split(): union(st["key"], keys[0])

    # ---- name matching
    def candidates(label):
        p = norm(re.sub(r"\(.*?\)", "", label))
        inner = [norm(x) for x in re.findall(r"\(([^)]*)\)", label)]
        if not p: return []
        sts = list(students.values())
        g = lambda s: norm(s["guardian"]) if s["guardian"] else None
        first = lambda s: norm(s["full_name"]).split()[:1]
        tiers = [
            # exact name as cleaned, or exactly as written in the sheet
            lambda s: norm(s["full_name"]) == p or norm(s["label"]) == p,
            # single word: a student's first name, any part of their name, or their parent
            lambda s: " " not in p and (first(s) == [p] or p in norm(s["full_name"]).split() or g(s) == p),
            # 'Sarin ( Riya )': payer is the parent, bracket is the child
            lambda s: bool(inner) and g(s) == p,
            # 'Isha Arun Madhu' -> 'Isha Arun'; 'Diya Ishani Vipin' -> 'Diya (Vipin)'
            lambda s: " " in p and (p.startswith(norm(s["full_name"]) + " ")
                                    or (first(s) == p.split()[:1] and g(s) in p.split())),
        ]
        for test in tiers:
            hits = [s for s in sts if test(s)]
            # a bracket on the payer ('Diya (Sarin)') must agree with the student's parent
            if inner:
                hits = [s for s in hits if not g(s) or g(s) in inner or norm(s["full_name"]) in inner]
            if hits: return hits
        return []

    prog_cat = lambda slug: "fitness" if slug and (slug.startswith("fitness") or slug == "meal-plan") else ("music" if slug and slug not in ("digital-marketing", "public-speaking", "consulting") else "other")

    def match(label, slug):
        """Returns (hits, guessed). guessed=True when siblings were told apart only by program."""
        hits = candidates(label)
        if len(hits) > 1 and slug:
            narrowed = [s for s in hits if prog_cat(s["program"]) == prog_cat(slug)]
            if narrowed: hits = narrowed
        if len(hits) > 1:
            exact = [s for s in hits if s["program"] == slug]
            if len(exact) == 1: return exact, True
        return hits, False

    # ---- 2. bank tab -> payments
    ws = wb["SBI Payments Received"]
    occ = collections.Counter()
    bank_only = {}
    for n, r in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        cat = str(r[0] or "").strip()
        credit = num(r[8])
        if cat.lower() not in SCHOOL_CATEGORIES:
            continue
        if not credit:
            counts["skipped_school_debits"] += 1; continue
        d = as_date(r[3]) or as_date(r[4])
        if not d:
            review.append(["payment", f"bank row {n}", "", "could not read the date", str(r[3])]); continue
        payer = re.sub(r"[?>]", "", str(r[2] or "")).strip()
        slug = sub_to_program(cat, str(r[1] or ""))
        base = f"{d}|{r[6]}|{credit}|{r[5]}"
        occ[base] += 1
        ikey = "sbi:" + hashlib.sha1(f"{base}|{occ[base]}".encode()).hexdigest()[:20]
        student_id, household_key, needs_review, why = None, None, False, None
        allocs = []   # (student, amount, estimated)
        if norm(payer) in NOT_A_PERSON:
            needs_review, why = True, "no client name on this bank row"
        else:
            hits, guessed = match(payer, slug)
            everyone = candidates(payer)
            # Treat several matches as one family only when the payer is a parent named in
            # the sheet ('Vipin' for Diya and Avni). Same first name alone ('Abhishek') is not enough.
            is_family = len(everyone) > 1 and any(h["guardian"] and norm(h["guardian"]) == norm(payer) for h in everyone)
            if is_family:
                for h in everyone[1:]: union(everyone[0]["key"], h["key"])
            if len(hits) == 1 and not guessed:
                allocs = [(hits[0], credit, False)]
            elif hits and (is_family or len(hits) == 1):
                fam = everyone if is_family else hits
                fee_hit = [h for h in fam if h["monthly"] and abs(h["monthly"] - credit) < 1]
                if len(fee_hit) == 1:
                    allocs = [(fee_hit[0], credit, True)]
                else:
                    w = [h["monthly"] or 0 for h in fam]
                    if not sum(w): w = [1] * len(fam)
                    shares = [round(credit * x / sum(w), 2) for x in w]
                    shares[-1] = round(credit - sum(shares[:-1]), 2)
                    allocs = [(h, a, True) for h, a in zip(fam, shares) if a]
                needs_review, why = True, "family payment, split estimated: " + "; ".join(f"{h['label']} ₹{a:,.0f}" for h, a, _ in allocs)
            elif hits:
                needs_review, why = True, "name matches different people: " + "; ".join(h["label"] for h in hits)
            else:
                k = "bank:" + norm(payer)
                if k not in bank_only:
                    bank_only[k] = dict(id=sid(k), key=k, full_name=payer, guardian=None, email=None, insta=None,
                                        phone=None, location=None, tz=None, program=slug, status="inactive",
                                        first_contact=d, recheck=None, fee=None, cpm=None, monthly=None,
                                        source="bank_import", label=payer,
                                        review=["only found in the bank statement (not in the client sheet)"])
                    find(k)
                allocs = [(bank_only[k], credit, False)]
                counts["payments_to_bank_only_students"] += 1
        if len(allocs) == 1: student_id = allocs[0][0]["id"]
        if allocs: household_key = allocs[0][0]["key"]
        pay_id = sid(ikey)
        if why:
            review.append(["payment", f"bank row {n}", payer, why, f"{d} ₹{credit:,.0f} {r[5]}"])
        sql.append(
            "insert into public.payments (id, household_id, student_id, program_id, paid_on, amount_inr, status, method, source, "
            "bank_account, bank_ref, payer_label, description, import_key, needs_review) values ("
            f"{q(pay_id)}, {{HH:{household_key}}}, {q(student_id)}, (select id from public.programs where slug = {q(slug)}), {q(d.isoformat())}, {q(credit)}, "
            f"'succeeded', 'bank_transfer', 'bank_import', 'SBI', {q(r[6])}, {q(payer or None)}, {q(r[5])}, {q(ikey)}, {q(needs_review)}) "
            "on conflict (import_key) do nothing;")
        for h, a, est in allocs:
            sql.append("insert into public.payment_allocations (payment_id, student_id, program_id, amount_inr, is_estimated) values ("
                       f"{q(pay_id)}, {q(h['id'])}, (select id from public.programs where slug = {q(slug if len(allocs) == 1 else (h['program'] or slug))}), "
                       f"{q(a)}, {q(est)}) on conflict (payment_id, student_id, program_id) do nothing;")
            counts["allocations"] += 1
            counts["allocations_estimated"] += 1 if est else 0
        counts["payments"] += 1
        counts["payments_total_inr"] += credit
        counts["payments_linked"] += 1 if allocs else 0

    # ---- 3. RSL exams
    ws = wb["RSL Exam"]
    for n, r in enumerate(ws.iter_rows(min_row=2, values_only=True), start=2):
        if not r[0] or not r[2]: continue
        name = str(r[2]).strip()
        hits = [h for h in match(name, "vocals" if str(r[0]).lower() == "vocals" else "guitar")[0] if prog_cat(h["program"]) == "music"]
        stid = hits[0]["id"] if len(hits) == 1 else None
        if not stid:
            review.append(["exam", f"RSL row {n}", name, "no single matching student" if not hits else "several matching students", f"{r[0]} {r[1]}"])
        sm = as_date(r[11])
        sql.append(
            "insert into public.exam_entries (student_id, student_name, board, subject, grade, session_month, fee_inr, payment_ref, "
            "booked_on, submit_by, video_status, upload_status, result, score, certificate_received, paid, import_key) values ("
            f"{q(stid)}, {q(name)}, 'RSL', {q(str(r[0]).strip())}, {q(str(r[1]).strip())}, {q(sm.replace(day=1).isoformat() if sm else None)}, "
            f"{q(num(r[3]))}, {q(r[4])}, {q(as_date(r[5]).isoformat() if as_date(r[5]) else None)}, "
            f"{q(as_date(r[6]).isoformat() if as_date(r[6]) else None)}, {q(r[7])}, {q(r[8])}, {q(r[9])}, {q(num(r[12]))}, "
            f"{q(None if r[13] is None else str(r[13]).lower() == 'yes')}, {q(None if r[10] is None else str(r[10]).lower() == 'yes')}, "
            f"{q('rsl:' + str(n))}) on conflict (import_key) do nothing;")
        counts["exam_entries"] += 1

    # ---- students go first in the file
    all_students = list(students.values()) + list(bank_only.values())
    groups = collections.defaultdict(list)
    for st in all_students: groups[find(st["key"])].append(st)
    hh_id, st_sql = {}, []
    for root, members in groups.items():
        hk = "hh:" + root
        hid = sid(hk)
        for m in members: hh_id[m["key"]] = hid
        g = next((m["guardian"] for m in members if m["guardian"]), None)
        name = (g or members[0]["full_name"]) + (" family" if len(members) > 1 else "")
        st_sql.append(f"insert into public.households (id, name, legacy_key) values ({q(hid)}, {q(name)}, {q(hk)}) on conflict (legacy_key) do nothing;")
        counts["households"] += 1
        counts["households_with_2plus"] += 1 if len(members) > 1 else 0
        if len(members) > 1:
            review.append(["household", hk, name, "grouped as one family", "; ".join(m["label"] for m in members)])
    for st in all_students:
        st_sql.append(
            "insert into public.students (id, household_id, full_name, guardian_name, contact_email, contact_phone, instagram, location, timezone, "
            "program_id, status, first_contact_on, recheck_on, fee_per_class_inr, classes_per_month, monthly_fee_inr, source, "
            "legacy_key, needs_review) values ("
            f"{q(st['id'])}, {q(hh_id[st['key']])}, {q(st['full_name'])}, {q(st['guardian'])}, {q(st['email'])}, {q(st['phone'])}, {q(st['insta'])}, "
            f"{q(st['location'])}, {q(st['tz'] or 'Asia/Kolkata')}, (select id from public.programs where slug = {q(st['program'])}), "
            f"{q(st['status'])}, {q(st['first_contact'].isoformat() if st['first_contact'] else None)}, "
            f"{q(st['recheck'].isoformat() if st['recheck'] else None)}, {q(st['fee'])}, {q(st['cpm'])}, {q(st['monthly'])}, "
            f"{q(st['source'])}, {q(st['key'])}, {q(bool(st['review']))}) on conflict (legacy_key) do nothing;")
        for why in st["review"]:
            review.append(["student", st["key"], st["label"], why, ""])
    counts["students_from_bank_only"] = len(bank_only)

    sql = [re.sub(r"\{HH:([^}]*)\}", lambda m: q(hh_id.get(m.group(1))) if m.group(1) != "None" else "null", x) for x in sql]
    (out / "backfill.sql").write_text(
        "-- Generated by scripts/legacy_import/build_backfill.py. Contains personal data: do not commit.\n"
        "begin;\n" + "\n".join(st_sql + sql) + "\ncommit;\n")
    with open(out / "review.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["kind", "where", "name", "issue", "details"]); w.writerows(review)
    pays = [s for s in sql if s.startswith("insert into public.payments")]
    summary = "\n".join(f"{k}: {v:,.0f}" if isinstance(v, float) else f"{k}: {v}" for k, v in sorted(counts.items()))
    summary += f"\nreview_items: {len(review)}\n"
    (out / "summary.txt").write_text(summary)
    print(summary)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
