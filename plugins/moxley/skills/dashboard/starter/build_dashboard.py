#!/usr/bin/env python3
"""This project's own dashboard page. It started as a copy of Moxley's standard dashboard, and from here
on it is yours: no Moxley update changes this file or the page it writes.

    python3 build_dashboard.py       writes dashboard.html beside this file

The Moxley home runs this file each time you open the page. It reads this project's CONTINUITY.md,
brief.md, folders and open tasks, and writes that one page. It uses nothing that does not come with
Python, contacts nothing, and has 5 seconds.

TO CHANGE THE PAGE, change this file, never dashboard.html, which is written again on every open.
  - Colors and sizes: MY_STYLES.
  - A box of your own: my_boxes().
  - The order of the parts, or a part you do not want: page_parts().
A number with no file behind it is left out. Never make one up.
"""
import html
import os
import re
from datetime import date, datetime, timedelta

# ================================================================ yours to change

# Your own styles. They come last, so they win. Example: .pk-title{color:#2f9e44}
MY_STYLES = """
"""


def my_boxes(d):
    """Your own boxes, under the project's name and above the rest. One box(...) for each:
        box("January sales goal", "$40,000", "from CONTINUITY.md")
    is a label, a big number or word, and a small line that says where it comes from. read(d["folder"],
    "outputs", "sales.csv") gives the text of a file in this project, or "" when it is not there."""
    return []


def page_parts(d):
    """The parts of the page, from the top down."""
    return [
        my_row(d),
        top_block(d),
        cards([purpose_card(d), next_move_card(d), getting_started_card(d), decisions_card(d), tasks_card(d),
               files_card("Latest files", d["outputs"], "outputs/", 'No files saved yet. To add one, tell Claude: "save this to the project".', True, d),
               files_card("Meetings", d["meetings"], "knowledge/meetings/", 'No meetings saved yet. To add one, tell Claude: "dissect this meeting".', True, d),
               files_card("Session log", d["updates"], "updates/", "Nothing here yet. Moxley adds a note each time it saves your work.", False, d)]),
    ]


# ================================================================ the pieces a page is made of

HERE = os.path.dirname(os.path.abspath(__file__))
PAGE = "dashboard.html"
KIT = "page-kit.css"             # Moxley's shared styles: the home names the folder of its current copy
KIT_ENV = "MOXLEY_PAGE_KIT"      # in this variable, and a copy saved beside this file stands in for it
SITE = "https://www.moxleyai.com/"
MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split()
SHOWN = {"ChiefOfStaff": "Chief of Staff"}
FIRST_ROWS, FIRST_TASKS, NEEDS = 3, 4, 3
NEW_DAYS, MOST_FILES, MOST_TASKS = 7, 5000, 200


def esc(s):
    return html.escape(str(s), quote=True)


def label(words):
    return '<div class="pk-label">%s</div>' % esc(words)


def source(words):
    return '<div class="src">%s</div>' % esc(words)


def box(name, number, line=""):
    return '<div class="pk-tile">%s<div class="pk-num">%s</div><div class="pk-sub">%s</div></div>' % (label(name), esc(number), esc(line))


def card(name, body, kind=""):
    return '<div class="card %s">%s%s</div>' % (kind, label(name), body)


def rows(items, first, total=None, mixed=False):
    """A list of ready rows. Past FIRST they wait behind a button that says how many there are."""
    out = "".join(r if i < first else r.replace("<li", "<li hidden data-rest", 1) for i, r in enumerate(items))
    if len(items) > first:
        total = len(items) if total is None else total
        words = "Show all %d" % total if total == len(items) else "Show %d of %d" % (len(items), total) if mixed \
            else "Show the %d newest" % len(items)
        out += '<li><button class="more" type="button">%s</button></li>' % words
    return '<ul class="list">%s</ul>' % out


def none(words):
    return '<ul class="list"><li class="none">%s</li></ul>' % esc(words)


# ================================================================ the parts

def my_row(d):
    mine = [b for b in my_boxes(d) if b]
    return '<div class="pk-frame"><div class="pk-tiles">%s</div></div>' % "".join(mine) if mine else ""


def top_block(d):
    """Up to four numbers, then what needs you or the next move."""
    t, tiles = d["tasks"], []
    if t["found"]:
        old = next((x["date"] for x in t["first"] if x["date"]), None)
        tiles.append(box("Priority 1 tasks", t["p1"], "none right now" if not t["p1"] else "oldest from " + short(old) if old else ""))
        tiles.append(box("Open tasks", t["open"], "%s added in the last 7 days" % (t["added"] or "none")))
    if d["days"] is not None:
        n = d["days"]
        tiles.append(box("Last update", "Today" if not n else many(n, "day"), ("since " if n else "") + short(d["updated"])))
    f = d["outputs"]
    if f["exists"] and (f["added"] or not f["cut"]):
        tiles.append(box("New files", "%d%s" % (f["added"], "+" if f["cut"] else ""), "in the last 7 days"))
    needs, ask = "", '<button class="nextbtn" type="button" data-act="open_claude" hidden>Open %s in Claude &rarr;</button>' % esc(d["shown"])
    if t["first"]:
        more = t["p1"] - len(t["first"])
        needs = '<div class="needs"><div class="pk-needs-head"><span class="pk-pill">%d %s you</span><h2>What needs you</h2></div><ol>%s</ol>%s%s</div>' % (
            t["p1"], "needs" if t["p1"] == 1 else "need",
            "".join('<li title="%s">%s</li>' % (esc(plain(x["title"])), esc(plain(x["title"]))) for x in t["first"]),
            source("%d more in Open tasks below" % more) if more > 0 else "", ask)
    elif d["next_move"]:
        needs = '<div class="needs"><div class="pk-needs-head"><h2>Next move</h2></div><p class="move">%s</p>%s%s</div>' % (
            esc(plain(d["next_move"])), source("from CONTINUITY.md"), ask)
    inside = ('<div class="pk-tiles">%s</div>' % "".join(tiles) if tiles else "") + needs
    return '<div class="pk-frame">%s</div>' % inside if inside else ""


def cards(parts):
    return '<div class="cards">%s</div>' % "".join(p for p in parts if p)


def purpose_card(d):
    b = d["brief"]
    if not any(b.values()):
        return ""
    lines = "".join("<dt>%s</dt><dd>%s</dd>" % (esc(k), esc(plain(v))) for k, v in
                    (("Use it for", b["does"]), ("Not for", b["not_for"]), ("Rule", b["rule"])) if v)
    return card("What this project is for", ('<p class="purpose">%s</p>' % esc(plain(b["purpose"])) if b["purpose"] else "")
                + ("<dl>%s</dl>" % lines if lines else "") + source("from brief.md"), "wide ov")


def next_move_card(d):
    """Only when the top block shows the priority 1 tasks, or there is no next move to show."""
    if d["next_move"] and not d["tasks"]["first"]:
        return ""
    said = '<p class="move">%s</p>' % esc(plain(d["next_move"])) if d["next_move"] else \
        '<p class="move none">No next move yet. It shows up here once Moxley saves your work.</p>'
    when = "" if d["days"] is None else " · %s (%s)" % (ago(d["days"]), short(d["updated"]))
    return card("Next move", said + source("from CONTINUITY.md" + when), "wide nx")


def is_new(d):
    return not (d["decisions"] or d["tasks"]["open"] or d["outputs"]["count"] or d["meetings"]["count"] or d["updates"]["count"])


def getting_started_card(d):
    """A new project shows this one list in place of five empty boxes."""
    if not is_new(d):
        return ""
    says = (("add a task", "puts a task on this project"), ("dissect this meeting", "after a call, lists every ask"),
            ("save this to the project", "keeps a finished file here"))
    return card("Getting started · tell Claude", "<ol>%s</ol>" % "".join(
        "<li><b>&quot;%s&quot;</b> <span>%s</span></li>" % (esc(a), esc(b)) for a, b in says)
        + source("shows until anything is saved in this project"), "wide gs")


def decisions_card(d):
    if is_new(d):
        return ""
    body = rows(["<li><span>%s</span></li>" % esc(plain(x)) for x in d["decisions"]], 99) if d["decisions"] else \
        none("No decisions yet. They show up here as Moxley saves them.")
    return card("Recent decisions", body + source("from CONTINUITY.md"))


def tasks_card(d):
    if is_new(d):
        return ""
    t = d["tasks"]
    items = ['<li class="task">%s<span>%s</span></li>' % (
        '<span class="pk-pill%s">Priority %s</span>' % ("" if x["priority"] == "P1" else " info", x["priority"][1]) if x["priority"] else "",
        esc(plain(x["title"]))) for x in t["lines"]]
    body = rows(items, FIRST_TASKS, t["open"], True) if items else none('No open tasks. To add one, tell Claude: "add a task".')
    return card("Open tasks · %d" % t["open"], body + source("from " + t["file"]))


def files_card(name, f, folder, empty, counted, d):
    if is_new(d):
        return ""
    items = ['<li><span>%s</span><span class="r">%s</span></li>' % (esc(n), esc(short(day))) for n, day in f["newest"]]
    return card(name + (" · %d" % f["count"] if counted else ""),
                (rows(items, FIRST_ROWS, f["count"]) if items else none(empty)) + source("from " + folder))


# ================================================================ words and dates

def plain(s):
    s = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", str(s or ""))
    s = re.sub(r"(\*\*|__)(.+?)\1", r"\2", s)
    return re.sub(r"^#+\s*", "", re.sub(r"`([^`]+)`", r"\1", s)).strip()


def many(n, word):
    return "%d %s%s" % (n, word, "" if n == 1 else "s")


def short(day):
    m = re.match(r"\d{4}-(\d\d)-(\d\d)", day or "")
    return "%s %d" % (MONTHS[int(m.group(1)) - 1], int(m.group(2))) if m else ""


def ago(n):
    return "updated today" if n == 0 else "updated yesterday" if n == 1 else "updated %d days ago" % n


def status_line(t):
    """The one sentence under the name. The project's card in the home says it too."""
    n, p1 = t["open"], t["p1"]
    if not t["found"]:
        return "No task list yet."
    if not n:
        return "No open tasks."
    first = "1 open task." if n == 1 else "%d open tasks." % n
    if not p1:
        return first + (" It is not priority 1." if n == 1 else " None is priority 1.")
    if p1 == n:
        return first + (" It is priority 1." if n == 1 else " All are priority 1.")
    return first + (" 1 is priority 1." if p1 == 1 else " %d are priority 1." % p1)


# ================================================================ reading the project's files

def read(*parts):
    """The text of one file, or "" when it is not there."""
    try:
        with open(os.path.join(*parts), "rb") as f:
            return f.read(4 * 1024 * 1024).decode("utf-8", "replace").replace("\r\n", "\n")
    except (OSError, ValueError):
        return ""


def saved_day(path):
    try:
        return date.fromtimestamp(os.stat(path).st_mtime).isoformat()
    except (OSError, ValueError, OverflowError):
        return None


def sections(text):
    """[(heading in small letters, [its lines])] for each ## heading."""
    out = []
    for line in text.split("\n"):
        if line.startswith("## "):
            out.append((" ".join(re.sub(r"[^a-z ]+", " ", line[3:].lower()).split()), []))
        elif out:
            out[-1][1].append(line)
    return out


def section(secs, test):
    return next((body for head, body in secs if test(head)), [])


MARK = re.compile(r"^(?:[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)")


def first_line(body):
    for line in body:
        s = line.strip()
        if s and not s.startswith(("#", "<!--")) and s not in ("---", "***") and not re.match(r"\**Last updated", s, re.I):
            return MARK.sub("", s)
    return ""


def first_paragraph(body):
    out = []
    for line in body:
        s = line.strip()
        if not s or s.startswith("#"):
            if out:
                break
        else:
            out.append(s)
    return "\n".join(out)


def brief(project):
    """What the project is for, from brief.md."""
    text = read(project, "brief.md")
    secs = sections(text)

    def value(s):
        s = re.sub(r"\*\*(.+?)\*\*", r"\1", s or "").strip()
        if not s or re.match(r"(?:not decided yet\.?|tbd\.?|n/?a\.?|none\.?|-+|<[^>]*>|\[[^\]]*\])\Z", s, re.I):
            return ""
        return s if len(s) <= 240 else s[:239].rstrip() + "…"
    m = re.search(r"^(?:[-*+][ \t]+)?\**[ \t]*Purpose[ \t]*(?::[ \t]*\**|\**[ \t]*:)[ \t]*(.*)$", text.split("\n## ")[0], re.I | re.M)
    return {"purpose": value(m.group(1)) if m else value(first_line(section(secs, lambda h: h == "purpose"))),
            "does": value(first_line(section(secs, lambda h: h.startswith("what it does")))),
            "not_for": value(first_line(section(secs, lambda h: h.startswith("what it is not")))),
            "rule": value(first_line(section(secs, lambda h: h.startswith("rules"))))}


def files_in(folder, now):
    """The newest files in a folder, how many there are, and how many were made in the last 7 days. This
    page's own folder is left out, so the page never counts itself."""
    out = {"exists": os.path.isdir(folder), "count": 0, "added": 0, "cut": False, "newest": []}
    since, seen = now.timestamp() - NEW_DAYS * 86400, []
    for at, folders, names in os.walk(folder):
        folders[:] = sorted(n for n in folders if not n.startswith(".") and os.path.join(at, n) != HERE)
        for n in names:
            if n.startswith(".") or n.lower() in ("desktop.ini", "thumbs.db", "ehthumbs.db", "icon\r"):
                continue
            if out["count"] >= MOST_FILES:
                out["cut"] = True
                break
            out["count"] += 1
            try:
                st = os.stat(os.path.join(at, n))
            except (OSError, ValueError):
                continue
            made = getattr(st, "st_birthtime", None) or (st.st_ctime if os.name == "nt" else st.st_mtime)
            out["added"] += made >= since
            seen.append((-st.st_mtime, os.path.join(at, n), n))
        if out["cut"]:
            break
    out["newest"] = [(n, date.fromtimestamp(-t).isoformat()) for t, _path, n in sorted(seen)[:5]]
    return out


# ================================================================ reading the open tasks

def unquote(s):
    s = re.sub(r"\s+#.*$", "", s).strip()
    return s[1:-1] if len(s) > 1 and s[0] == s[-1] and s[0] in "\"'" else s


def settings_file(project):
    """Moxley's settings file (manifest.yaml): in a folder beside this project, or one of the folders above."""
    at = os.path.dirname(project)
    for _ in range(4):
        try:
            names = sorted(os.listdir(at))
        except OSError:
            names = []
        for path in [os.path.join(at, n, "manifest.yaml") for n in names if not n.startswith(".")]:
            if re.search(r"^kind:\s*[\"']?merlin-hq[\"']?\s*(#.*)?$", read(path), re.M):
                return path
        if os.path.isfile(os.path.join(at, "manifest.yaml")):
            return os.path.join(at, "manifest.yaml")
        at = os.path.split(at)[0]
    return None


def project_names(settings):
    """{real folder: name} for each project the settings file lists."""
    out, name, inside = {}, None, False
    for line in read(settings).split("\n"):
        if re.match(r"\S", line) and not line.startswith(("-", "#")):
            inside = line.startswith("projects:")
        if not inside:
            continue
        body = line.strip().lstrip("-").strip().strip("{}")
        for part in body.split(",") if "{" in line else [body]:
            k, _, v = part.partition(":")
            if k.strip() == "name":
                name = unquote(v)
            elif k.strip() == "path" and name:
                out[os.path.realpath(os.path.join(os.path.dirname(settings), unquote(v)))] = name
    return out


TASK = re.compile(r"^- \[ \]\s*(?:((?:T|[A-Z]{2,3})\d+)(?![\w-])\s*)?(?:\[([^\]]+)\]\s*)?(?:\((\d{4}-\d\d-\d\d)\)\s*)?((?:\{[^}]*\}\s*)*)(.*)$")


def task_title(rest):
    """What the task is, in one short line: its bold title, else its first sentence."""
    b = re.match(r"\*\*(.+?)\*\*", rest)
    s = re.sub(r"\*\*(.+?)\*\*", r"\1", b.group(1) if b else rest).replace("`", "").strip()
    if not b:
        s = re.split(r"(?<=[a-z0-9)'\"])[.?!](?=\s+[A-Z(`'\"])", s)[0]
    s = s.rstrip(" .:;,")
    if len(s) <= 90:
        return s or "(no title)"
    for m in re.finditer(r":\s|;\s| --\s| —\s| \(", s):
        head = s[:m.start()].rstrip(" ,")
        if len(head) > 90:
            break
        if len(head) >= 25 and len(head.split()) >= 4:
            return head
    cut = s[:91].rfind(" ")
    return s[:cut if cut > 40 else 90].rstrip(" ,;:(") + "…"


def open_tasks(settings, name, names, project, now):
    """This project's open tasks: the ones its [Tag] names in the business's one list, or its own TASKS.md
    where each project keeps its own."""
    text = read(settings) if settings else ""
    own = re.search(r"^\s+state:\s*active\b", text, re.M)
    m = re.search(r"^\s+frozen_ledger:\s*(\S.*)$", text, re.M)
    home = os.path.dirname(settings) if settings else project
    path = os.path.join(project, "TASKS.md") if own else os.path.join(home, *unquote(m.group(1)).split("/")) if m \
        else next((p for p in (os.path.join(home, "live", "TASKS.md"), os.path.join(home, "TASKS.md")) if os.path.isfile(p)), "")
    known, out, on = set(n.lower() for n in names), [], True
    for line in (read(path) if path else "").split("\n"):
        if line.startswith("## "):
            on = line[3:].strip() in ("Active", "Waiting On", "Upcoming")
        t = TASK.match(line) if on else None
        if not t:
            continue
        tag = (t.group(2) or "").lower()
        if tag != name.lower() and not (own and tag not in known):
            continue
        p = re.search(r"\{(P[123])\}", t.group(4) or "")
        out.append({"date": t.group(3) or "", "priority": p.group(1) if p else "", "title": task_title(t.group(5).strip())})
    p1 = [t for t in out if t["priority"] == "P1"]
    since = (now - timedelta(days=NEW_DAYS)).strftime("%Y-%m-%d")
    return {"found": bool(path and os.path.isfile(path)), "open": len(out), "p1": len(p1), "file": os.path.basename(path) or "TASKS.md",
            "added": sum(1 for t in out if t["date"] > since),
            "first": sorted(p1, key=lambda t: t["date"] or "9999")[:NEEDS],
            "lines": sorted(out, key=lambda t: t["priority"] or "P4")[:MOST_TASKS]}


# ================================================================ the page

def project_folder():
    """The project this file sits in: the folder above outputs/."""
    up = HERE
    while os.path.split(up)[1] and os.path.split(up)[1] != "outputs":
        up = os.path.split(up)[0]
    project = os.path.split(up if os.path.split(up)[1] else HERE)[0]
    settings = settings_file(os.path.realpath(project))
    return project, settings, project_names(settings) if settings else {}


def gather(now):
    """Everything the page shows, read once."""
    project, settings, names = project_folder()
    name = names.get(os.path.realpath(project)) or os.path.basename(project)
    notes = read(project, "CONTINUITY.md")
    secs = sections(notes)
    days = re.findall(r"Last updated:?\**:?\s*\**\s*(\d{4}-\d\d-\d\d)", notes, re.I)
    updated = max(days) if days else saved_day(os.path.join(project, "CONTINUITY.md")) if notes else None
    try:
        since = max(0, (now.date() - datetime.strptime(updated, "%Y-%m-%d").date()).days) if updated else None
    except ValueError:
        updated, since = None, None
    dec = section(secs, lambda h: "decision" in h)
    items = [MARK.sub("", l.strip()) for l in dec if MARK.match(l)] or [re.sub(r"^#+\s*", "", l.strip()) for l in dec if re.match(r"###\s+\S", l)]
    return {"folder": project, "name": name, "shown": SHOWN.get(name, name), "now": now, "updated": updated, "days": since,
            "next_move": first_paragraph(section(secs, lambda h: "next move" in h or "first move" in h)),
            "decisions": [x for x in items if x][:5], "brief": brief(project),
            "tasks": open_tasks(settings, name, names.values(), project, now),
            "outputs": files_in(os.path.join(project, "outputs"), now),
            "meetings": files_in(os.path.join(project, "knowledge", "meetings"), now),
            "updates": files_in(os.path.join(project, "updates"), now)}


def moxley_file(name):
    """A style file of Moxley's: the home's current copy, else the one saved beside this file."""
    folder = os.environ.get(KIT_ENV)
    text = (read(folder, name) if folder else "") or read(HERE, name)
    return "" if "</style" in text.lower() else text


STYLES = """
:root{color-scheme:dark;--ground:#060b16;--surface:#0d182b;--raised:#15233c;--wash:rgba(165,194,255,.12);--info-edge:rgba(165,194,255,.35);
  --edge:linear-gradient(135deg,#b9e84b,#a5c2ff)}
html[data-mode="light"]{color-scheme:light;--ground:#f2f5fa;--surface:#ffffff;--raised:#f6fbe9;--wash:rgba(47,91,183,.08);--info-edge:rgba(47,91,183,.32);
  --edge:linear-gradient(135deg,#9cc93a,#2f5bb7)}
*{box-sizing:border-box}
html{scrollbar-width:thin;scrollbar-color:var(--pk-rule) transparent}
body{background:var(--ground);color:var(--pk-ink);font:400 13.5px/1.55 var(--pk-ui);-webkit-font-smoothing:antialiased}
.pk-frame{margin-top:20px}
.pk-tile .pk-label,.card>.pk-label{font-weight:500;font-size:10px;line-height:1.4}
.src{font:400 10.5px/1.5 var(--pk-label);color:var(--pk-faint);letter-spacing:.02em;overflow-wrap:anywhere}
.needs{display:flex;flex-direction:column;min-width:0;padding:14px 16px 16px;border-radius:12px;border:1px solid var(--pk-card-edge);background:var(--pk-card-bg);box-shadow:var(--pk-card-light)}
.needs ol{list-style:none;margin:0;padding:0;counter-reset:n}
.needs li{counter-increment:n;position:relative;padding:9px 0 9px 30px;border-top:1px solid var(--pk-rule-soft);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.needs li:first-child{border-top:0}
.needs li::before{content:counter(n);position:absolute;left:0;top:9px;width:20px;height:20px;border-radius:6px;border:1px solid var(--pk-rule);font:400 10.5px/19px var(--pk-label);text-align:center;color:var(--pk-faint)}
.pk-needs-head h2{margin:0;font:600 15px/1.4 var(--pk-ui);letter-spacing:-.01em}
.pk-pill{font-weight:500}
.pk-pill.info{border-color:var(--info-edge);color:var(--pk-where)}
.move{margin:0;overflow-wrap:anywhere;white-space:pre-line}
.needs .move{margin:0 0 6px;color:var(--pk-muted)}
.nextbtn{align-self:flex-start;display:inline-flex;align-items:center;height:34px;margin-top:14px;padding:0 14px;border-radius:8px;font:600 13px/1 var(--pk-ui);color:var(--pk-ink);cursor:pointer;
  border:1.5px solid transparent;background:linear-gradient(var(--raised),var(--raised)) padding-box,var(--edge) border-box;box-shadow:0 4px 14px -6px rgba(47,91,183,.45)}
.nextbtn[hidden],li[hidden]{display:none!important}
.cards{display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));margin-top:28px}
.card{background:var(--surface);border:1px solid var(--pk-rule-soft);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:10px;min-width:0}
.card.wide{grid-column:1/-1}
.card.nx{border:1.5px solid transparent;background:linear-gradient(var(--surface),var(--surface)) padding-box,var(--edge) border-box}
.card.ov{border-radius:16px;background:radial-gradient(120% 90% at 100% 0%,var(--wash),transparent 60%),radial-gradient(80% 70% at 0% 100%,rgba(185,232,75,.10),transparent 60%),var(--surface)}
.purpose{margin:0;font:600 18px/1.4 var(--pk-ui);letter-spacing:-.02em;overflow-wrap:anywhere}
.card dl{display:grid;grid-template-columns:auto 1fr;gap:6px 14px;margin:0}
.card dt{font:500 10px/1.9 var(--pk-label);letter-spacing:.12em;text-transform:uppercase;color:var(--pk-faint)}
.card dd{margin:0;color:var(--pk-muted);overflow-wrap:anywhere}
.gs ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:8px}
.gs b{font-weight:600}.gs span,.none{color:var(--pk-muted)}
.list{list-style:none;margin:6px 0 0;padding:0}
.list li{display:flex;gap:10px;align-items:baseline;padding:9px 0;border-top:1px solid var(--pk-rule-soft);font-size:13px;overflow-wrap:anywhere}
.list li:first-child{border-top:0}
.list li>span{min-width:0}
.list li.task{align-items:center}
.list .pk-pill{flex:none}
.list .r{margin-left:auto;color:var(--pk-faint);font:400 11px/1.4 var(--pk-label);white-space:nowrap}
.more{padding:0;border:0;background:none;color:var(--pk-where);font:500 13px/1.4 var(--pk-ui);cursor:pointer}
.more:hover{text-decoration:underline}
:focus-visible{outline:2px solid var(--pk-focus);outline-offset:2px}
"""

# The look (dark or light) and the three buttons come from the Moxley home. Opened on its own, the page
# follows the computer's look and shows no buttons.
SCRIPT = """
(function () {
  var h = document.documentElement, q = new URLSearchParams(location.search), home = null;
  function look(l) { if (l === 'light' || l === 'dark') h.setAttribute('data-mode', l); }
  if (q.get('merlin-home') === '1') look(q.get('look'));
  else if (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches) look('light');
  window.addEventListener('message', function (e) {
    if (window.parent === window || e.source !== window.parent || !/^http:\\/\\/127\\.0\\.0\\.1(:\\d{1,5})?$/.test(e.origin)) return;
    var d = e.data;
    if (!d || typeof d !== 'object' || d.type !== 'merlin-home' || d.v !== 1) return;
    look(d.look);
    if (!Array.isArray(d.buttons)) return;
    home = e.origin;
    [].forEach.call(document.querySelectorAll('[data-act]'), function (b) { b.hidden = d.buttons.indexOf(b.getAttribute('data-act')) < 0; });
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'), m = e.target.closest('.more');
    if (b && home) window.parent.postMessage({ type: 'moxley-page', v: 1, act: b.getAttribute('data-act') }, { targetOrigin: home, includeUserActivation: true });
    if (!m) return;
    var open = m.getAttribute('aria-expanded') !== 'true';
    [].forEach.call(m.closest('ul').querySelectorAll('[data-rest]'), function (li) { li.hidden = !open; });
    m.setAttribute('aria-expanded', String(open));
    if (open) m.setAttribute('data-words', m.textContent);
    m.textContent = open ? 'Show less' : m.getAttribute('data-words');
  });
  /* Shown on a later day than it was written: the line under the name says so. */
  var n = new Date(), two = function (x) { return (x < 10 ? '0' : '') + x; }, f = document.getElementById('facts');
  if (n.getFullYear() + '-' + two(n.getMonth() + 1) + '-' + two(n.getDate()) > f.getAttribute('data-day')) f.textContent = f.getAttribute('data-old');
})();
"""

BUTTONS = (("open_claude", '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/>', "Open in Claude"),
           ("open_folder", '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>', "Folder"),
           ("tasks", '<path d="m4 7 2 2 3-3M4 16l2 2 3-3M13 8h7M13 17h7"/>', "Tasks"))


def whole_page(d):
    kit = moxley_file(KIT)
    if ".pk-col" not in kit:
        raise SystemExit("%s is missing: looked in %s and beside this script. The page was not changed." % (KIT, KIT_ENV))
    fonts = "\n".join(m for m in re.findall(r"@font-face\{[^}]*\}", moxley_file("fonts.css")) if re.search(r"font-family:'(Inter|JetBrains Mono)'", m))
    now, line = d["now"], status_line(d["tasks"])
    clock = "%d:%02d %s" % (now.hour % 12 or 12, now.minute, "AM" if now.hour < 12 else "PM")
    stamp = "%s, %s" % (short(now.strftime("%Y-%m-%d")), clock)
    facts = "Project%s · numbers read today at %s" % (" · " + ago(d["days"]) if d["days"] is not None else "", clock)
    acts = "".join('<button class="pk-btn%s" type="button" data-act="%s" hidden><svg viewBox="0 0 24 24" aria-hidden="true">%s</svg>%s</button>'
                   % ("" if i else " pk-main", act, icon, words) for i, (act, icon, words) in enumerate(BUTTONS))
    return """<!doctype html>
<html lang="en" data-mode="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="moxley-status" content="%s">
<title>%s</title>
<style>
%s
%s
%s
%s</style>
</head>
<body class="pk-page">
<div class="pk-col">
<header class="pk-head"><div><h1 class="pk-title">%s</h1><p class="pk-meta" id="facts" data-day="%s" data-old="Project · numbers read %s">%s</p></div><div class="pk-acts">%s</div></header>
<p class="pk-status">%s</p>
%s
<footer class="pk-foot"><span class="pk-logo" role="img" aria-label="Moxley"></span><span class="pk-foot-read">Read from the %s folder · %s</span><a href="%sguides" target="_blank" rel="noopener">Guides</a><a href="%scontact?ask=support" target="_blank" rel="noopener">Report a problem</a></footer>
</div>
<script>%s</script>
</body>
</html>
""" % (esc(line), esc(d["shown"]), fonts, kit, STYLES, MY_STYLES, esc(d["shown"]), now.strftime("%Y-%m-%d"), stamp, esc(facts), acts,
       esc(line), "\n".join(p for p in page_parts(d) if p), esc(d["shown"]), stamp, SITE, SITE, SCRIPT)


def main():
    page = whole_page(gather(datetime.now())).encode("utf-8")
    with open(os.path.join(HERE, PAGE), "wb") as f:
        f.write(page)


if __name__ == "__main__":
    main()
