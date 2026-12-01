#!/usr/bin/env python3
"""
Builds the IUS public course catalog snapshot from E-Campus.

Politeness and scope (checked against https://ecampus.ius.edu.ba/robots.txt):
  * Only public, robots-allowed pages are fetched: /syllabi (index) and /syllabus/<slug>.
  * Crawl-delay: 10 seconds between requests, as requested by robots.txt.
  * No authentication, no private systems (SIS, LMS).
  * Staff data is limited to what each public syllabus publishes for students in
    the staff member's professional role: name, academic title, institutional
    e-mail and office hours. Phone numbers and photos are NOT saved.

Usage:
  python3 scripts/ius/fetch_catalog.py index   OUT_DIR       # list of all syllabi
  python3 scripts/ius/fetch_catalog.py details OUT_DIR [N]   # fetch syllabus pages (resumable)
  python3 scripts/ius/fetch_catalog.py build   OUT_DIR JSON  # parse into the catalog JSON
  python3 scripts/ius/fetch_catalog.py curricula OUT_DIR JSON # first-cycle curricula (PDF) → JSON

Curricula come from https://www.ius.edu.ba/en/curricula (public PDFs; robots.txt allows /curriculum/).
"""
import html
import json
import os
import re
import sys
import time
import urllib.request
from datetime import date

BASE = "https://ecampus.ius.edu.ba"
UA = "AcademiaCatalogBot/0.1 (+independent student planner; respects robots.txt)"
DELAY = 10.0
_last = [0.0]


def get(url: str) -> str:
    wait = DELAY - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                _last[0] = time.time()
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001
            _last[0] = time.time()
            if attempt == 2:
                raise
            print(f"  retry after error: {e}", file=sys.stderr)
            time.sleep(DELAY * (attempt + 2))
    raise RuntimeError("unreachable")


def text(fragment: str) -> str:
    fragment = re.sub(r"(?s)<!--.*?-->", "", fragment)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", fragment))).strip()


def strip_noise(page: str) -> str:
    return re.sub(r"(?s)<!--.*?-->|<script.*?</script>|<style.*?</style>", "", page)


# ---------------------------------------------------------------- index
def parse_index(page: str):
    page = strip_noise(page)
    rows = []
    for tr in re.findall(r"(?s)<tr[^>]*>(.*?)</tr>", page):
        m = re.search(r'href="/syllabus/([^"?#]+)"[^>]*>(.*?)</a>', tr, re.S)
        if not m:
            continue
        tds = [text(td) for td in re.findall(r"(?s)<td[^>]*>(.*?)</td>", tr)]
        # Columns: title | holder | delivery | academic unit | ECTS  (holder intentionally discarded)
        rows.append(
            {
                "slug": m.group(1),
                "title_full": text(m.group(2)),
                "delivery": tds[2] if len(tds) > 2 else None,
                "academic_unit": tds[3] if len(tds) > 3 else None,
                "ects_listed": tds[4] if len(tds) > 4 else None,
            }
        )
    has_next = 'class="pager-next' in page or "next ›" in page
    return rows, has_next


def cmd_index(out: str):
    os.makedirs(out, exist_ok=True)
    allrows, page_no = [], 0
    while True:
        url = f"{BASE}/syllabi" + (f"?page={page_no}" if page_no else "")
        rows, has_next = parse_index(get(url))
        print(f"page {page_no}: {len(rows)} rows", flush=True)
        allrows.extend(rows)
        if not has_next or not rows:
            break
        page_no += 1
    seen, unique = set(), []
    for r in allrows:
        if r["slug"] not in seen:
            seen.add(r["slug"])
            unique.append(r)
    with open(os.path.join(out, "index.json"), "w") as f:
        json.dump({"fetched_at": date.today().isoformat(), "source": f"{BASE}/syllabi", "rows": unique}, f, indent=1)
    print(f"{len(unique)} syllabi indexed")


# ---------------------------------------------------------------- details
def is_first_cycle(row) -> bool:
    m = re.match(r"^[A-Z]{2,5}\s?(\d{3})", row["title_full"])
    return bool(m) and 100 <= int(m.group(1)) < 500


def cmd_details(out: str, limit: int | None, first_cycle_only: bool = False, priority: list[str] | None = None):
    idx = json.load(open(os.path.join(out, "index.json")))
    if first_cycle_only:
        idx["rows"] = [r for r in idx["rows"] if is_first_cycle(r)]
    if priority:
        # Fetch the named course codes first (e.g. courses a test or template depends on).
        wanted = [p.lower() for p in priority]
        idx["rows"].sort(key=lambda r: 0 if any(r["slug"].startswith(w + "-") for w in wanted) else 1)
    pages = os.path.join(out, "pages")
    os.makedirs(pages, exist_ok=True)
    done = 0
    for r in idx["rows"]:
        path = os.path.join(pages, r["slug"] + ".html")
        if os.path.exists(path):
            continue
        try:
            body = get(f"{BASE}/syllabus/{r['slug']}")
        except Exception as e:  # noqa: BLE001
            print(f"FAILED {r['slug']}: {e}", flush=True)
            continue
        with open(path, "w") as f:
            f.write(body)
        done += 1
        print(f"fetched {r['slug']} ({done})", flush=True)
        if limit and done >= limit:
            break


# ---------------------------------------------------------------- build
FIELDS = ["Academic Year", "Semester", "Course Code", "ECTS", "Prerequisites", "Weekly Hours", "Teaching Mode Delivery", "Cycle"]


def parse_syllabus(page: str) -> dict:
    page = strip_noise(page)
    lines = [re.sub(r"\s+", " ", l).strip() for l in html.unescape(re.sub(r"<[^>]+>", "\n", page)).split("\n") if l.strip()]
    info = {}
    for i, l in enumerate(lines[:400]):
        if l in FIELDS and l not in info and i + 1 < len(lines):
            info[l] = lines[i + 1]
    # Prerequisites may span several lines (codes separated by commas).
    if "Prerequisites" in info:
        i = lines.index("Prerequisites")
        pre = []
        for l in lines[i + 1 : i + 30]:
            if l in FIELDS or l in ("Prerequisite For",):
                break
            if l != ",":
                pre.append(l)
        info["Prerequisites"] = ", ".join(pre)
    comps = []
    sect = re.search(r'(?s)id="courseAssessment".*?(?:id="gradingsystem"|</section>)', page)
    if sect:
        # Split on every component block; markup differs slightly between syllabi.
        for item in re.split(r'<div[^>]*class="[^"]*criteria-item[^"]*"[^>]*>', sect.group(0))[1:]:
            pct = re.search(r'criteria-percent">\s*([\d.,]+)\s*%', item)
            qty = re.search(r'assestmentQty[^>]*>\s*x?(\d+)', item)
            name = re.search(r"(?s)<h5>(.*?)</h5>", item)
            if pct and name:
                comps.append({"name": text(name.group(1)), "weight": float(pct.group(1).replace(",", ".")), "quantity": int(qty.group(1)) if qty else 1})
    objectives = []
    if "Learning Outcomes" in lines:
        i = len(lines) - 1 - lines[::-1].index("Learning Outcomes")
        for l in lines[i + 1 : i + 40]:
            if l.startswith("Course Materials") or l == "Teaching Methods":
                break
            if not re.fullmatch(r"\d+", l) and not l.lower().startswith("after successful"):
                objectives.append(l)
    weeks = []
    # The table follows the last "Weekly Topics" heading and starts with "Week", "Topic".
    starts = [k for k in range(len(lines) - 1) if lines[k] == "Week" and lines[k + 1] == "Topic"]
    if starts:
        i = starts[-1]
        seg = lines[i : i + 200]
        for j, l in enumerate(seg):
            if re.fullmatch(r"\d{1,2}", l) and j + 1 < len(seg) and int(l) == len(weeks) + 1:
                topic = seg[j + 1] if seg[j + 1] != "📍" else (seg[j + 2] if j + 2 < len(seg) else "")
                weeks.append(topic)
            if len(weeks) >= 16:
                break
    return {
        "info": info,
        "components": comps,
        "learning_outcomes": objectives[:15],
        "weekly_topics": weeks,
        "sections": parse_sections(page),
        "staff": parse_staff(page),
        "office_hours": parse_office_hours(page),
        "textbooks": parse_textbooks(page),
    }


DAYS = {"monday": 1, "tuesday": 2, "wednesday": 3, "thursday": 4, "friday": 5, "saturday": 6, "sunday": 7}
SLOT_RE = re.compile(r"^(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$", re.I)
TYPE_MAP = {"course": "lecture", "lecture": "lecture", "tutorial": "tutorial", "lab": "lab", "laboratory": "lab", "seminar": "seminar"}
INST_EMAIL = re.compile(r"^[A-Za-z0-9._%+-]+@ius\.edu\.ba$")


def _table_rows(fragment: str):
    for row in re.findall(r"(?s)<tr>(.*?)</tr>", fragment):
        cells = [text(c) for c in re.findall(r"(?s)<td[^>]*>(.*?)</td>", row)]
        if cells:
            yield cells


def parse_sections(page: str):
    m = re.search(r'(?s)id="courseSchedule".*?</table>', page)
    if not m:
        return []
    out: dict[tuple, dict] = {}
    for cells in _table_rows(m.group(0)):
        if len(cells) < 4:
            continue
        name, kind = cells[0].strip(), TYPE_MAP.get(cells[1].strip().lower())
        sec = re.search(r"\.(\d+)$", name)
        if not kind or not sec:
            continue
        slots = []
        for day_cell, venue in ((cells[2], cells[3]), (cells[4] if len(cells) > 4 else "-", cells[5] if len(cells) > 5 else "-")):
            t = SLOT_RE.match(day_cell.strip())
            if not t:
                continue
            start, end = f"{int(t.group(2)):02d}:{t.group(3)}", f"{int(t.group(4)):02d}:{t.group(5)}"
            if end <= start:
                continue
            v = venue.strip()
            slots.append({"weekday": DAYS[t.group(1).lower()], "start": start, "end": end, "venue": None if v in ("", "-") else v[:120]})
        if slots:
            key = (kind, sec.group(1))
            entry = out.setdefault(key, {"kind": kind, "section": sec.group(1), "slots": []})
            for sl in slots:
                if sl not in entry["slots"]:
                    entry["slots"].append(sl)
    order = {"lecture": 0, "tutorial": 1, "lab": 2, "seminar": 3}
    return sorted(out.values(), key=lambda e: (order[e["kind"]], int(e["section"])))


def _info_value(card: str, label: str):
    m = re.search(rf'(?s)info-item-label">\s*{re.escape(label)}\s*</div>\s*<div class="info-item-value">(.*?)</div>', card)
    if not m:
        return None
    v = text(m.group(1))
    return None if v in ("", "-") else v


def parse_staff(page: str):
    # Comments are stripped before parsing, so anchor on the lecturer card's markup.
    m = re.search(r'(?s)info-card-title">((?:(?!</h4>).)*)</h4>\s*<p class="info-card-subtitle">\s*Course Lecturer\s*</p>(.*?)id="courseObjectives"', page)
    if not m:
        return []
    card = m.group(2)
    staff = []
    name = m
    if name and text(name.group(1)) not in ("", "-"):
        email = _info_value(card, "Email")
        staff.append({"name": text(name.group(1))[:120], "role": "lecturer", "title": (_info_value(card, "Position") or "")[:80] or None, "email": email if email and INST_EMAIL.match(email) else None})
    assistants = _info_value(card, "Assistant(s)")
    emails = [e for e in re.split(r"[,;\s]+", _info_value(card, "Assistant E-mail") or "") if INST_EMAIL.match(e)]
    if assistants:
        for i, a in enumerate([x.strip() for x in re.split(r",|;|/| and ", assistants) if x.strip() and x.strip() != "-"]):
            staff.append({"name": a[:120], "role": "assistant", "title": None, "email": emails[i] if i < len(emails) else None})
    return staff


def parse_office_hours(page: str):
    m = re.search(r'(?s)id="courseOfficeHours".*?(?:</table>|id="courseAssessment")', page)
    if not m:
        return []
    out = []
    for cells in _table_rows(m.group(0)):
        if len(cells) >= 3 and cells[0].lower() in DAYS and re.match(r"^\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}$", cells[1]):
            out.append({"day": cells[0].capitalize(), "time": re.sub(r"\s+", "", cells[1]).replace("-", "–"), "office": None if cells[2] in ("", "-") else cells[2][:80]})
    return out[:10]


def parse_textbooks(page: str):
    m = re.search(r'(?s)Required Textbook\s*</h5>\s*<p>(.*?)</p>', page)
    books = []
    if m:
        t = text(m.group(1))
        if t and t not in ("-", "N/A"):
            books.append(t[:300])
    return books


def cmd_build(out: str, json_out: str):
    idx = json.load(open(os.path.join(out, "index.json")))
    pages = os.path.join(out, "pages")
    courses = []
    for r in idx["rows"]:
        m = re.match(r"^([A-Z]{2,5})\s?(\d{3}[A-Z0-9-]*)\s+(.*)$", r["title_full"])
        code = f"{m.group(1)}{m.group(2)}" if m else r["slug"].split("-")[0].upper()
        title = m.group(3) if m else r["title_full"]
        c = {
            "slug": r["slug"],
            "code": code,
            "title": title,
            "academic_unit": r["academic_unit"],
            "delivery": r["delivery"],
            "ects": float(r["ects_listed"]) if r["ects_listed"] and re.fullmatch(r"[\d.]+", r["ects_listed"]) else None,
            "source_url": f"{BASE}/syllabus/{r['slug']}",
        }
        path = os.path.join(pages, r["slug"] + ".html")
        if os.path.exists(path):
            d = parse_syllabus(open(path).read())
            info = d["info"]
            c.update(
                {
                    "academic_year": info.get("Academic Year"),
                    "semester": info.get("Semester"),
                    "prerequisites": [p.strip() for p in (info.get("Prerequisites") or "").split(",") if p.strip() and p.strip().lower() != "none"],
                    "weekly_hours": info.get("Weekly Hours"),
                    "cycle": info.get("Cycle"),
                    "components": d["components"],
                    "learning_outcomes": d["learning_outcomes"],
                    "weekly_topics": d["weekly_topics"],
                    "sections": d["sections"],
                    "staff": d["staff"],
                    "office_hours": d["office_hours"],
                    "textbooks": d["textbooks"],
                    "retrieved_at": date.fromtimestamp(os.path.getmtime(path)).isoformat(),
                }
            )
        courses.append(c)
    snapshot = {
        "university": "ius",
        "source": idx["source"],
        "index_fetched_at": idx["fetched_at"],
        "notice": "Public syllabus metadata from IUS E-Campus. Not an official IUS product. Staff data limited to name, title, institutional e-mail and office hours as published on each syllabus; phone numbers and photos are not stored.",
        "courses": courses,
    }
    with open(json_out, "w") as f:
        json.dump(snapshot, f, ensure_ascii=False, indent=1)
    with_details = sum(1 for c in courses if "components" in c)
    print(f"{len(courses)} courses, {with_details} with syllabus details → {json_out}")


# ---------------------------------------------------------------- curricula
WWW = "https://www.ius.edu.ba"
ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6, "VII": 7, "VIII": 8, "IX": 9, "X": 10}
ONE_CODE = r"[A-Z]{2,5}\s?\d{3}(?:-\d+)?"
# A course code, alternatives such as "CS103/ENS213", or an elective placeholder ("xxx", "PSYXXX").
CODE_RE = rf"(?:{ONE_CODE}(?:\s?/\s?{ONE_CODE})*|[A-Z]{{2,5}}X{{3}}|xxx|XXX)"


def list_curricula(page: str):
    page = strip_noise(page)
    out = []
    for m in re.finditer(r'<a[^>]+href="(/curriculum/[^"?]+\.pdf)[^"]*"[^>]*>(.*?)</a>', page, re.S):
        href, label = html.unescape(m.group(1)), text(m.group(2))
        name = href.rsplit("/", 1)[1]
        if "I_Cycle" not in name or "II_Cycle" in name or "III_Cycle" in name or name.startswith("Minor"):
            continue
        out.append({"href": href, "label": label})
    return out


def parse_row(chunk: str):
    chunk = chunk.strip()
    m = re.match(rf"^({CODE_RE})\s*([A-Za-z(].+?)\s*$", chunk)
    if not m:
        return None
    raw = m.group(1).replace(" ", "")
    placeholder = raw.lower() == "xxx" or raw.upper().endswith("XXX")
    codes = [] if placeholder else raw.split("/")
    code = None if placeholder else codes[0]
    rest = m.group(2)
    nums = re.findall(r"(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])", rest)
    if not nums:
        return None
    ects = float(nums[-1])
    title = re.split(r"\s{2,}", rest)[0].strip()
    return {"code": code, "alternatives": codes[1:], "title": title, "ects": ects, "elective": placeholder or "elective" in title.lower()}


def parse_curriculum_text(t: str):
    lines = t.split("\n")
    header = " ".join(l.strip() for l in lines[:6] if l.strip())
    year = re.search(r"Academic Year:\s*(\d{4})\s*[-–]\s*(\d{4})", header)
    program = re.search(r"Curriculum\s*-\s*(.+?)(?:\s{2,}|Academic Year|$)", header)
    semesters: dict[int, list] = {}
    pair = None  # (left semester, right semester, split column)
    for l in lines:
        hs = re.findall(r"Semester\s+([IVX]+)\b", l)
        if len(hs) >= 1 and "Total" not in l:
            nums = [ROMAN.get(h) for h in hs]
            pair = (nums[0], nums[1] if len(nums) > 1 else None, l.find("Semester", l.find("Semester") + 1) if len(nums) > 1 else None)
            continue
        if l.strip().startswith("Code") and pair:
            idx = [m.start() for m in re.finditer(r"\bCode\b", l)]
            if len(idx) > 1:
                pair = (pair[0], pair[1], idx[1])
            continue
        # Elective pool tables ("Table 1: …") and the footer end the semester grid.
        if re.match(r"^\s*Table \d+\s*:", l) or "Abbreviations" in l:
            pair = None
            continue
        if not pair or ("Semester Total" in l and not re.search(CODE_RE, l)):
            continue
        left_sem, right_sem, split = pair
        parts = [(left_sem, l[:split] if split else l)]
        if split and right_sem:
            parts.append((right_sem, l[split:]))
        for sem, chunk in parts:
            row = parse_row(chunk)
            if row and sem:
                semesters.setdefault(sem, []).append(row)
    # Cross-check against the PDF's own "Semester Total = N" figures, in reading order.
    declared = [int(x) for x in re.findall(r"Semester Total\s*=\s*(\d+)", t)]
    warnings = []
    for i, sem in enumerate(sorted(semesters)):
        got = sum(c["ects"] for c in semesters[sem])
        if i < len(declared) and abs(got - declared[i]) > 0.01:
            warnings.append(f"Semester {sem}: parsed {got:g} ECTS but the PDF declares {declared[i]}")
    total = re.search(r"Total Credits Required for Graduation\s+(\d+)", t)
    applies = re.search(r"applicable to students who entered the freshman class in the year (\d{4})", t)
    return {
        "program_title": program.group(1).strip() if program else None,
        "academic_year": f"{year.group(1)}/{year.group(2)}" if year else None,
        "total_ects": int(total.group(1)) if total else None,
        "applies_from_intake": applies.group(1) if applies else None,
        "semesters": [{"number": k, "courses": v, "ects": sum(c["ects"] for c in v)} for k, v in sorted(semesters.items())],
        "parse_warnings": warnings,
    }


def cmd_curricula(out: str, json_out: str):
    import subprocess

    os.makedirs(os.path.join(out, "curricula"), exist_ok=True)
    listing = get(f"{WWW}/en/curricula")
    items = list_curricula(listing)
    results = []
    for it in items:
        name = it["href"].rsplit("/", 1)[1]
        pdf = os.path.join(out, "curricula", name)
        if not os.path.exists(pdf):
            data = None
            url = WWW + urllib.request.quote(it["href"])
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            time.sleep(3)
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = r.read()
            except Exception as e:  # noqa: BLE001
                print(f"FAILED {name}: {e}", flush=True)
                continue
            open(pdf, "wb").write(data)
        txt = subprocess.run(["pdftotext", "-layout", pdf, "-"], capture_output=True, text=True).stdout
        parsed = parse_curriculum_text(txt)
        historical = "BEFORE" in name or "BETWEEN" in name or re.search(r"_AY_\d{4}", name) is not None
        double = "DOUBLE" in name
        partner = name.split("-IUS")[0].split("_IUS")[0] if double else None
        results.append(
            {
                "file": name,
                "label": it["label"],
                "source_url": WWW + it["href"],
                "historical": bool(historical),
                "double_degree": double,
                "partner": partner,
                **parsed,
            }
        )
        print(f"{name}: {sum(len(s['courses']) for s in parsed['semesters'])} courses in {len(parsed['semesters'])} semesters", flush=True)
    with open(json_out, "w") as f:
        json.dump({"source": f"{WWW}/en/curricula", "fetched_at": date.today().isoformat(), "curricula": results}, f, ensure_ascii=False, indent=1)


# ---------------------------------------------------------------- publish
CURRENT_YEAR = "2026/2027"


def norm_year(y):
    m = re.match(r"(\d{4})\s*[-/–]\s*(\d{4})", y or "")
    return f"{m.group(1)}/{m.group(2)}" if m else None


def cmd_publish(out: str, public_dir: str):
    """Writes the app-facing, versioned catalog + curricula snapshots (validated data only)."""
    full = json.load(open(os.path.join(out, "catalog-full.json")))
    cur = json.load(open(os.path.join(out, "curricula.json")))
    by_code: dict[str, dict] = {}
    for c in full["courses"]:
        e = by_code.setdefault(c["code"], {"code": c["code"], "title": c["title"], "ects": c.get("ects"), "unit": c.get("academic_unit"), "syllabi": []})
        if "components" not in c:
            status = "not_retrieved"
        else:
            total = round(sum(x["weight"] for x in c["components"]), 2)
            year = norm_year(c.get("academic_year"))
            if not c["components"] or abs(total - 100) > 0.01:
                status = "incomplete"
            elif year is None or year < CURRENT_YEAR:
                status = "historical"
            else:
                status = "current"
        e["syllabi"].append(
            {
                "slug": c["slug"],
                "url": c["source_url"],
                "academic_year": norm_year(c.get("academic_year")),
                "semester": c.get("semester") if c.get("semester") not in (None, "-") else None,
                "retrieved_at": c.get("retrieved_at"),
                "status": status,
                "components": c.get("components", []),
                "prerequisites": c.get("prerequisites", []),
                "weekly_hours": c.get("weekly_hours"),
                "learning_outcomes": c.get("learning_outcomes", []),
                "weekly_topics": c.get("weekly_topics", []),
                "sections": c.get("sections", []),
                "staff": c.get("staff", []),
                "office_hours": c.get("office_hours", []),
                "textbooks": c.get("textbooks", []),
            }
        )
    rank = {"current": 0, "historical": 1, "incomplete": 2, "not_retrieved": 3}
    courses = []
    for e in by_code.values():
        e["syllabi"].sort(key=lambda x: (rank[x["status"]], -int((x["academic_year"] or "0000/0000")[:4])))
        courses.append(e)
    courses.sort(key=lambda e: e["code"])
    valid, unparsed = [], []
    for c in cur["curricula"]:
        n = len(c["semesters"])
        tot = sum(sm["ects"] for sm in c["semesters"])
        ok = n >= 8 and not c["parse_warnings"] and c["total_ects"] and abs(tot - c["total_ects"]) < 0.01
        meta = {k: c[k] for k in ("file", "label", "source_url", "historical", "double_degree", "partner", "program_title", "academic_year", "total_ects", "applies_from_intake")}
        meta["id"] = c["file"].removesuffix(".pdf").replace(" ", "")
        (valid.append({**meta, "semesters": c["semesters"]}) if ok else unparsed.append(meta))
    os.makedirs(public_dir, exist_ok=True)
    stamp = date.today().isoformat()
    head = {"university": "ius", "generated_at": stamp, "current_academic_year": CURRENT_YEAR, "notice": full["notice"]}
    json.dump({**head, "source": full["source"], "courses": courses}, open(os.path.join(public_dir, "catalog.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    json.dump({**head, "source": cur["source"], "curricula": valid, "unparsed": unparsed}, open(os.path.join(public_dir, "curricula.json"), "w"), ensure_ascii=False, separators=(",", ":"))
    counts = {k: sum(1 for c in courses for sy in c["syllabi"] if sy["status"] == k) for k in rank}
    print(f"{len(courses)} course codes; syllabi by status {counts}; {len(valid)} curricula validated, {len(unparsed)} need manual import")


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    cmd, out = sys.argv[1], sys.argv[2]
    if cmd == "index":
        cmd_index(out)
    elif cmd == "details":
        args = [a for a in sys.argv[3:] if not a.startswith("--")]
        prio = next((a.split("=", 1)[1].split(",") for a in sys.argv[3:] if a.startswith("--priority=")), None)
        cmd_details(out, int(args[0]) if args else None, "--first-cycle" in sys.argv, prio)
    elif cmd == "build":
        cmd_build(out, sys.argv[3])
    elif cmd == "publish":
        cmd_publish(out, sys.argv[3])
    elif cmd == "curricula":
        cmd_curricula(out, sys.argv[3])
    else:
        print(__doc__)
        sys.exit(1)
