"""Moxley home: drafts waiting for approval, for home_serve.py, and the command that registers one.

Python standard library only. Runs on Windows and Mac, Python 3.8 or later. home_serve.py loads
it by its path (importlib), as it loads home_data.py and home_posts.py. Run by itself, it is the
command a session uses to put something in front of the person in the drafts window in the home, over the
page it belongs to (drafts-popover 2026-12-09, drafts-modal 2026-12-09):

    python3 home_drafts.py add "<project folder>" --kind image|video|page --file <path>
                              [--file <path> ...] --title "<words>"
                              [--client "<linked entry name>"] [--draft-of <add-on id>]
                              [--group <id>] [--session "<session title>"]
    python3 home_drafts.py add "<project folder>" --kind page --file <page .html>
                              --url http://127.0.0.1:<port>/<path> --title "<words>"
    python3 home_drafts.py add "<project folder>" --kind post --file <post record .json>
                              [--file <post record .json> ...] --title "<words>"
                              [--session "<session title>"]
    python3 home_drafts.py post "<project folder>" --plat instagram|facebook|linkedin
                              --file <picture or video> [--file <path> ...] --words <.txt file>
                              --title "<words>" [--when "<YYYY-MM-DD HH:MM>"] [--account "<name>"]
    python3 home_drafts.py add "<project folder>" --kind email|text --file <draft .md>
                              --url http://127.0.0.1:<port>/ --title "<words>"
                              [--session "<session title>"]
    python3 home_drafts.py status "<project folder>" <draft id> draft|approved|not-approved|done|sent
    python3 home_drafts.py list "<any folder in the business folder>"

`add` writes one record and prints the part of the home address that opens it,
`#drafts/<project>/<draft id>`. The session puts that in place of everything from the `#` of the
address the moxley:home skill's address command prints, and opens it in the browser pane.

A draft is one JSON record per thing shown for approval, in
<project folder>/outputs/drafts/<draft id>.json:

    {"id": "<draft id, the file's own name>", "title": "<words>",
     "kind": "image"|"video"|"page"|"email"|"text"|"post",
     "files": ["<full path>", ...], "client": "<linked entry name>" (optional),
     "draft_of": "<add-on id>" (page drafts, optional), "made": "<ISO time>",
     "status": "draft"|"approved"|"not-approved"|"not-picked"|"done"|"sent", "note": "<words>" (optional),
     "group": "<group id>" (optional), "session": "<title of the session to answer in>" (optional),
     "url": "http://127.0.0.1:<port>/" (email and text drafts: the live preview that edits it)
            or "http://127.0.0.1:<port>/<path>" (page drafts, optional: where the page is served)}

The project folder may be any folder inside the business folder (drafts-window-all-assets
2026-12-28). One that is on no project list, such as a client's folder, keeps its records in its
own outputs/drafts/ all the same. The command adds it to draft-folders.json in the home's run-state
folder, which is how the home finds it, and its drafts carry its path from the business folder as
their project: "Clients \u00b7 120 Main St". The file is a list of paths below the business folder,
each checked again on every read: a real folder, never a link, never the HQ folder, and dropped
once it is on the project list.

A page draft that loads its own files (a deck with its pictures beside it) names the local address
that serves it with --url, and the home frames that address while it answers with the very bytes of
the file. Otherwise the home shows the file itself, locked down.

An email or text draft names one .md draft file and the address of the preview that edits it
(send-email's preview-server.mjs, draft-text's text-preview-server.mjs). The home shows that
preview in its drafts window; when the preview has stopped, the home shows the .md read-only
(drafts-modal 2026-12-09).

A post draft (ENG198, 2026-12-29) names post records, the .json files in a project's
outputs/post-previewer/posts/ (home_posts.py says what one holds): one record per platform. The
records of one post, whose names differ only in the platform, become one post with a button per
platform, so one draft can hold a week of posts. Nothing is copied: the pictures, the videos and
the words are read from where the record says, on every look. The marketing add-on's previewer
writes the records; `post` writes one without that add-on. It makes a new file only, and never
changes one that is there.

Options for one decision share a group (`add --group <id>`). When one of them is approved with
`status ... approved`, every other draft of that group in the same project that is still a draft
becomes "not-picked" in the same step, so it leaves the waiting list: once a draft is picked,
the remaining ones disappear (2026-12-08).

How a draft leaves the waiting list (drafts-done-button 2026-12-11). Only "draft" waits:
  approved, not-approved  the session records the person's answer with `status`
  not-picked              the other drafts of a group when one of them is approved
  done                    the person pressed Done in the drafts window (close(), through the
                          server's keyed __draft-done route), or a session ran `status ... done`
                          because the draft's task is finished. Done closes that one draft only;
                          the rest of its group keep waiting, because a group is sometimes a set
                          of separate items rather than rival options
  sent                    an email or text went out: send-email and draft-text run `status ... sent`
                          after a live send, and records() reports any email or text draft whose
                          .md frontmatter says `status: sent` as sent without writing anything, so
                          one sent outside those skills leaves the list too

Every file a record names must lie inside the business folder: a picture or video by its type
(home_posts.MEDIA_TYPES), at most MEDIA_LIMIT bytes; a page one .html file of at most
DRAFT_PAGE_LIMIT bytes, served under the same locked-down header as every home page. Nothing
in a record is trusted: every field is type checked and every path checked again on every
request, and no full path is ever sent to the page. The server writes one thing here: a waiting
draft's status, from "draft" to "done", through close(), and nothing else in the record. This
command writes only inside a project's own outputs/drafts/ folder, and, for a folder on no
project list, that folder's name in the run-state file home/draft-folders.json. No record is
ever deleted.
"""
import datetime
import importlib.util
import json
import os
import re
import sys
import time
import unicodedata
sys.path.insert(1, os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir, os.pardir, "lib"))
import safe_files  # noqa: E402  (the plugin's lib folder: saving and deleting while a sync program holds a file)

HERE = os.path.dirname(os.path.abspath(__file__))

DRAFTS_DIR = ("outputs", "drafts")
DRAFT_ID = re.compile(r"\A[a-z0-9][a-z0-9-]{0,79}\Z")
ADDON_ID = re.compile(r"\A[a-z][a-z0-9-]{0,39}\Z")
KINDS = ("image", "video", "page", "email", "text", "post")
LIVE_KINDS = ("email", "text")   # shown through a live preview on this computer
PAGE_URL = re.compile(r"\Ahttp://127\.0\.0\.1:([0-9]{2,5})/[A-Za-z0-9._~!$&()*+,;=:@%/-]{0,400}\Z")
PREVIEW_URL = re.compile(r"\Ahttp://127\.0\.0\.1:([0-9]{2,5})/\Z")
SESSION_MAX = 80
MD_LIMIT = 1024 * 1024   # bytes: the most an email or text draft .md may hold
STATUSES = ("draft", "approved", "not-approved", "not-picked", "done", "sent")
SENT_LINE = re.compile(r"\Astatus[ \t]*:[ \t]*[\"']?sent[\"']?[ \t]*\Z", re.IGNORECASE)
# <post>-<platform>, then the way it shows, then a number when the name was taken
POST_NAME = re.compile(r"\A(.+?)-(?:instagram|facebook|linkedin)(?:-(?:reel|feed45|feed11|single|square|doc))?(?:-[0-9]{1,2})?\Z")
DAY = re.compile(r"\A([0-9]{4})-([0-9]{2})-([0-9]{2})(?!\d)")
GROUP_ID = re.compile(r"\A[a-z0-9][a-z0-9-]{0,59}\Z")
MAX_RECORDS = 2000    # records read across every project, the newest names first
MAX_FOLDERS = 200     # folders off the project list
FOLDERS_FILE = ("home", "draft-folders.json")   # in the run-state folder
FOLDERS_BYTES = 256 * 1024
LOCK_WAIT = 5.0       # seconds an add waits for another add to finish with that file
LOCK_STALE = 30.0     # seconds after which a lock left by a stopped run is taken over
LABEL_JOIN = " \u00b7 "
WORKING = ("outputs", "updates", "emails", "knowledge", "setup", "memory")   # folders inside a project, never one
MAX_FILES = 40
TITLE_MAX = 120
NOTE_MAX = 400
MEDIA_LIMIT = 200 * 1024 * 1024   # bytes: the most one picture or video may hold
DRAFT_PAGE_LIMIT = 32 * 1024 * 1024   # bytes: the most a page draft may hold (every other page: home_data.PAGE_LIMIT)


def _load(name):
    spec = importlib.util.spec_from_file_location("merlin_" + name, os.path.join(HERE, name + ".py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


_cache = {}


def mods():
    """(home_data, home_posts), loaded once."""
    if not _cache:
        _cache["hd"] = _load("home_data")
        _cache["hp"] = _load("home_posts")
    return _cache["hd"], _cache["hp"]


def _text(v, limit):
    if not isinstance(v, str):
        return ""
    v = "".join(c for c in v if ord(c) >= 32 and ord(c) != 127).strip()
    return v[:limit]


# ---------------------------------------------------------------- projects

def project_rows(business, hd, hp):
    """(business real path, [(project name, real folder)]) of the manifest's own projects, in
    manifest order, by the same rules as home_posts.projects."""
    layout, biz, hq, _clash = hd.find_layout(hp._real(business))
    dp = hd.data_paths(layout, hq)
    _name, rows, _text_ = hd.read_manifest(dp["manifest"])
    base = os.path.split(dp["manifest"])[0] if dp["manifest"] else biz
    biz_real = hp._real(biz)
    out, seen, paths = [], set(), set()
    for pname, ppath in rows or []:
        if not isinstance(pname, str) or not pname or pname in seen:
            continue
        seen.add(pname)
        path = hp._real(os.path.join(base, ppath)) if ppath else hp._real(os.path.join(biz, pname))
        if path == biz_real or not hp._inside(biz_real, path) or not os.path.isdir(path):
            continue
        if path in paths:
            continue
        paths.add(path)
        out.append((pname, path))
        if len(out) >= hp.MAX_PROJECTS:
            break
    return biz_real, out


# ---------------------------------------------------------------- folders off the project list

def folders_file(business, hd, hp):
    """(the path of draft-folders.json, the real HQ folder or None in the flat layout) or (None, None)."""
    layout, _biz, hq, _clash = hd.find_layout(hp._real(business))
    state = hd.data_paths(layout, hq).get("run_state")
    return (os.path.join(state, *FOLDERS_FILE), hp._real(hq) if layout == "hq" else None) if state else (None, None)


def label_of(biz, folder):
    """The name an unlisted folder's drafts carry: its path below the business folder."""
    return LABEL_JOIN.join(os.path.relpath(folder, biz).replace("\\", "/").split("/"))


def on_disk(biz, folder):
    """FOLDER, a real path inside BIZ, spelled the way the disk spells it. A Mac and Windows open
    jobs/oak and Jobs/Oak as one folder, and its drafts must not land under two names."""
    cur = biz
    rel = os.path.relpath(folder, biz)
    for part in [] if rel == "." else rel.split(os.sep):
        try:
            names = os.listdir(cur)
        except OSError:
            names = [part]
        if part not in names:
            want = unicodedata.normalize("NFC", part).casefold()
            for n in names:
                try:
                    if unicodedata.normalize("NFC", n).casefold() == want and os.path.samefile(os.path.join(cur, n), os.path.join(cur, part)):
                        part = n
                        break
                except OSError:
                    continue
        cur = os.path.join(cur, part)
    return cur


def folders_list(path):
    """The paths draft-folders.json lists, as written: [] with no file, None when it does not read as a list."""
    try:
        if not os.path.lexists(path):
            return []
        if os.path.islink(path) or os.path.getsize(path) > FOLDERS_BYTES:
            return None
        with open(path, encoding="utf-8") as fh:
            doc = json.load(fh)
    except (OSError, ValueError):
        return None
    rows = doc.get("folders") if isinstance(doc, dict) else None
    return [r for r in rows if isinstance(r, str) and r][:MAX_FOLDERS] if isinstance(rows, list) else None


def read_folders(path):
    """folders_list, with [] for a file that does not read."""
    return folders_list(path) or []


def unlisted_rows(business, rows, hd, hp):
    """[(label, real folder)] of draft-folders.json, each checked again: every level a real folder,
    not a link, not hidden; not the HQ folder or inside it; not a listed project or inside one;
    and no label a project or an earlier folder already has. ROWS are the listed projects."""
    path, hq = folders_file(business, hd, hp)
    if not path:
        return []
    biz = hp._real(business)
    out, labels, listed = [], set(n for n, _p in rows), None
    for rel in read_folders(path):
        folder = hp.plain_dir(biz, rel.split("/"))
        if not folder:
            continue
        if listed is None:
            listed = [on_disk(biz, p) for _n, p in rows]
        folder = on_disk(biz, folder)
        if (hq and hp._inside(hq, folder)) or any(hp._inside(p, folder) for p in listed):
            continue
        label = label_of(biz, folder)
        if label in labels:
            continue
        labels.add(label)
        out.append((label, folder))
    return out


def all_rows(business, hd, hp):
    """(business real path, [(name, real folder, listed)]): the listed projects, then the others."""
    biz, rows = project_rows(business, hd, hp)
    return biz, [(n, p, True) for n, p in rows] + [(n, p, False) for n, p in unlisted_rows(biz, rows, hd, hp)]


def place_for_folder(business, folder, hd, hp):
    """(name, real folder, listed) a draft of FOLDER belongs to: the deepest listed project it lies
    in, or FOLDER itself, cut above its first working folder (Jobs/Oak/outputs/images is
    Jobs/Oak). Raises SystemExit with plain words for a folder that may hold no drafts."""
    biz, rows = project_rows(business, hd, hp)
    f = hp._real(folder)
    if hp._inside(biz, f):
        f = on_disk(biz, f)
        best = max(((len(p), n, p) for n, p in rows if hp._inside(on_disk(biz, p), f)), default=None)
        if best:
            return best[1], best[2], True
        parts = os.path.relpath(f, biz).split(os.sep)
        cut = next((i for i, p in enumerate(parts) if p.lower() in WORKING), len(parts))
        if cut < len(parts) and hp.plain_dir(biz, parts):
            f = os.path.join(biz, *parts[:cut])
    why = None
    _path, hq = folders_file(business, hd, hp)
    if hp.same(f, biz):
        why = "it is the business folder itself. Name the project's or the client's folder"
    elif not hp._inside(biz, f):
        why = "it is outside the business folder"
    elif hq and hp._inside(hq, f):
        why = "it is Moxley's own HQ folder"
    elif not hp.plain_dir(biz, os.path.relpath(f, biz).replace("\\", "/").split("/")):
        why = "it is not a folder there, or a hidden one"
    if why:
        raise SystemExit("Moxley drafts: %s is not inside a project: %s." % (folder, why))
    label = label_of(biz, f)
    if label in [n for n, _p in rows]:
        raise SystemExit("Moxley drafts: %s is not inside a project: a project on the project list is already "
                         "called %s." % (folder, label))
    if any(n == label and p != f for n, p in unlisted_rows(biz, rows, hd, hp)):
        raise SystemExit("Moxley drafts: %s is not inside a project: another folder's drafts already carry the "
                         "name %s." % (folder, label))
    return label, f, False


def take_lock(path):
    """The lock file for PATH, made by this run alone, or None after LOCK_WAIT seconds."""
    lock, end = path + ".lock", time.time() + LOCK_WAIT
    while True:
        try:
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
            return lock
        except FileExistsError:
            try:
                if time.time() - os.stat(lock).st_mtime > LOCK_STALE:
                    safe_files.remove_quietly(lock)
                    continue
            except OSError:
                pass
        except PermissionError:   # Windows: the lock is on its way out
            pass
        if time.time() >= end:
            return None
        time.sleep(0.05)


def keep_folder(business, folder, hd, hp):
    """Put FOLDER on draft-folders.json, under a lock. An entry that became a listed project, or
    was never a safe path, is dropped. One that is missing for now (a folder still syncing) stays."""
    biz, rows = project_rows(business, hd, hp)
    path, _hq = folders_file(business, hd, hp)
    if folder in [p for _n, p in unlisted_rows(biz, rows, hd, hp)]:
        return
    state = os.path.dirname(path)
    try:
        os.makedirs(state, exist_ok=True)
        if not os.access(state, os.W_OK):
            raise PermissionError(state)
    except OSError:
        raise SystemExit("Moxley drafts: the folder %s cannot be written to, so no draft was registered." % state)
    lock = take_lock(path)
    if not lock:
        raise SystemExit("Moxley drafts: another draft is being registered. Run the same command again.")
    try:
        old = folders_list(path)
        if old is None:
            raise SystemExit("Moxley drafts: %s does not read as Moxley's list of folders. Nothing was changed." % path)
        good = [os.path.relpath(p, biz).replace("\\", "/") for _n, p in unlisted_rows(biz, rows, hd, hp)]
        gone = [r for r in dict.fromkeys(old) if r not in good and all(hp.part_ok(p) for p in r.split("/"))
                and not os.path.lexists(os.path.join(biz, *r.split("/")))]
        new = os.path.relpath(folder, biz).replace("\\", "/")
        if new not in good:
            if len(good) >= MAX_FOLDERS:
                raise SystemExit("Moxley drafts: %d folders off the project list hold drafts, which is the most "
                                 "it keeps. Put this folder on the project list first." % MAX_FOLDERS)
            good.append(new)
        keep = good + gone[:MAX_FOLDERS - len(good)]
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({"folders": keep}, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
        safe_files.replace_file(tmp, path)
    finally:
        safe_files.remove_quietly(lock)


# ---------------------------------------------------------------- records

def clean(doc, stem):
    """The record's fields, type checked, or None when it is not a usable draft."""
    if not isinstance(doc, dict):
        return None
    did, kind = doc.get("id"), doc.get("kind")
    if not isinstance(did, str) or did != stem or not DRAFT_ID.match(did):
        return None
    if kind not in KINDS:
        return None
    files = doc.get("files")
    if not isinstance(files, list) or not files or len(files) > MAX_FILES \
            or any(not isinstance(f, str) for f in files):
        return None
    if kind in ("page",) + LIVE_KINDS and len(files) != 1:
        return None
    port_of = page_port if kind == "page" else preview_port
    url = doc.get("url") if isinstance(doc.get("url"), str) and port_of(doc["url"]) else None
    if kind in LIVE_KINDS and not url:
        return None
    title = _text(doc.get("title"), TITLE_MAX) or did
    status = doc.get("status") if doc.get("status") in STATUSES else "draft"
    client = _text(doc.get("client"), 40) or None
    draft_of = doc.get("draft_of") if isinstance(doc.get("draft_of"), str) and ADDON_ID.match(doc["draft_of"]) else None
    made = _text(doc.get("made"), 40)
    group = doc.get("group") if isinstance(doc.get("group"), str) and GROUP_ID.match(doc["group"]) else None
    return {"group": group, "id": did, "kind": kind, "files": list(files), "title": title, "status": status,
            "client": client, "draft_of": draft_of, "made": made, "note": _text(doc.get("note"), NOTE_MAX),
            "session": _text(doc.get("session"), SESSION_MAX) or None, "url": url if kind in ("page",) + LIVE_KINDS else None}


def preview_port(url, pattern=PREVIEW_URL):
    """The port of a live preview address http://127.0.0.1:<port>/, or None."""
    m = pattern.match(url or "")
    if not m:
        return None
    port = int(m.group(1))
    return port if 1024 <= port <= 65535 else None


def page_port(url):
    """The port of a page draft's own address http://127.0.0.1:<port>/<path>, or None: no query,
    no #, on this computer only."""
    return preview_port(url, PAGE_URL)


def file_check(rec, n, biz, hd, hp):
    """(real path, stat, content type) of file N of a record, or None when it fails a check."""
    if not isinstance(n, int) or n < 0 or n >= len(rec["files"]):
        return None
    path = rec["files"][n]
    if rec["kind"] == "page":
        found = hp.checked_file(path, biz, (".html", ".htm"), DRAFT_PAGE_LIMIT)
        return (found[0], found[1], "text/html") if found else None
    if rec["kind"] in LIVE_KINDS:
        found = hp.checked_file(path, biz, (".md",), MD_LIMIT)
        return (found[0], found[1], "text/markdown") if found else None
    if rec["kind"] == "post":
        if hp.record_at(path, biz) is None:
            return None
        found = hp.checked_file(path, biz, (".json",), hp.RECORD_BYTES)
        return (found[0], found[1], "application/json") if found else None
    exts = hp.IMAGE_TYPES if rec["kind"] == "image" else hp.VIDEO_TYPES
    found = hp.checked_file(path, biz, tuple(exts), MEDIA_LIMIT)
    if not found:
        return None
    return found[0], found[1], hp.MEDIA_TYPES[os.path.splitext(found[0])[1].lower()]


def day_label(when, stem):
    """("Fri 1/1", the date) of a post, from its time or its name, or ("", "")."""
    for text in (when, stem):
        m = DAY.match(text or "")
        if m:
            try:
                d = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
            except ValueError:
                continue
            return "%s %d/%d" % (("Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun")[d.weekday()], d.month, d.day), m.group(0)
    return "", ""


def draft_posts(rec, biz, fid, quote, hp):
    """[{"label", "versions": [...]}]: what the drafts window shows of a post draft, in the order
    its records were named. A version holds what card_posts gives for a card, media addresses of
    this draft instead. A record that is gone or does not read is a version with only a problem."""
    base = "/h/%s/draft/%s/%s/media" % (fid, quote(rec["project"], safe=""), quote(rec["id"], safe=""))
    posts, by_stem = [], {}
    for f, path in enumerate(rec["files"]):
        name = os.path.basename(path)[:-5] if path.lower().endswith(".json") else os.path.basename(path)
        m = POST_NAME.match(name)
        stem = m.group(1) if m else name
        r = hp.record_at(path, biz)
        if r is None:
            v = {"id": name[:160], "plat": None, "problem": "The post's file is gone or does not read: " + os.path.basename(path)[:160]}
        else:
            w = hp.read_words(r, biz)
            ok, bad = hp.media_list(r, biz)
            problems = ([w["problem"]] if w["problem"] else []) + ["picture or video not found: " + b for b in bad]
            v = {"id": r["id"], "plat": r["plat"], "surf": r["surf"], "when": r["when"], "account": r["account"],
                 "card": r["card"], "text": w["text"], "firstComment": w["firstComment"], "problem": "; ".join(problems) or None,
                 "media": [{"url": "%s/%d/%d" % (base, f, n), "video": ctype.startswith("video/"), "name": os.path.basename(p)}
                           for n, p, _st, ctype in ok]}
        at = by_stem.get(stem)
        if at is None or v["plat"] in [x["plat"] for x in posts[at]["versions"]]:
            at = by_stem[stem] = len(posts)
            label, day = day_label(r["when"] if r else "", stem)
            posts.append({"label": label, "day": day, "stem": stem, "versions": []})
        posts[at]["versions"].append(v)
    days = [p["label"] for p in posts]
    for i, p in enumerate(posts):
        if not p["label"]:
            p["label"] = "Post %d" % (i + 1)
        elif days.count(p["label"]) > 1:   # two posts on one day
            p["label"] += " \u00b7 %d" % (days[:i].count(days[i]) + 1)
        order = {plat: n for n, plat in enumerate(hp.PLAT_ORDER)}
        p["versions"].sort(key=lambda v: order.get(v["plat"], 9))
        del p["day"], p["stem"]
    return posts


def post_media(rec, f, n, biz, hp):
    """(real path, lstat, type) of picture or video N of record F of a post draft, or None."""
    if rec["kind"] != "post" or not 0 <= f < len(rec["files"]):
        return None
    r = hp.record_at(rec["files"][f], biz)
    if r is None or not 0 <= n < len(r["media"]):
        return None
    found = hp.checked_file(r["media"][n], biz, tuple(hp.MEDIA_TYPES))
    return (found[0], found[1], hp.MEDIA_TYPES[os.path.splitext(found[0])[1].lower()]) if found else None


def md_sent(rec, biz, hd, hp):
    """True when an email or text draft's .md opens with a frontmatter block holding `status: sent`.
    The file goes through every check of the /view route; any failure reads as not sent."""
    if rec["kind"] not in LIVE_KINDS:
        return False
    found = file_check(rec, 0, biz, hd, hp)
    data = hp.read_checked(found[0], found[1], MD_LIMIT) if found else None
    if data is None:
        return False
    lines = data.decode("utf-8", "replace").lstrip("\ufeff").splitlines()
    if not lines or lines[0].strip() != "---":
        return False
    for line in lines[1:200]:
        if line.strip() == "---":
            return False
        if SENT_LINE.match(line.strip()):
            return True
    return False


def records(business, hd=None, hp=None):
    """(business real path, [record]) for every usable draft of the business folder's projects and
    of the folders on draft-folders.json, newest first. Each record carries "project" (its name),
    "folder" (its real folder) and "listed" (False for a folder off the project list)."""
    if hd is None or hp is None:
        hd, hp = mods()
    biz, rows = all_rows(business, hd, hp)
    out, found_names = [], []
    for pname, project, listed in rows:
        folder = hp.plain_dir(project, DRAFTS_DIR)
        if not folder:
            continue
        try:
            names = os.listdir(folder)
        except OSError:
            continue
        found_names += [(n, pname, project, listed, folder) for n in names if n.endswith(".json") and hp.part_ok(n)]
    # a record's name opens with its date, so the old finished drafts fall off the end, never a new one
    found_names.sort(key=lambda r: r[0], reverse=True)
    for n, pname, project, listed, folder in found_names[:MAX_RECORDS]:
        found = hp.checked_file(os.path.join(folder, n), project, (".json",), hp.RECORD_BYTES)
        data = hp.read_checked(found[0], found[1], hp.RECORD_BYTES) if found else None
        if data is None:
            continue
        try:
            rec = clean(json.loads(data.decode("utf-8")), n[:-5])
        except Exception:  # a record that does not read as one is skipped, never a failure
            continue
        if rec is None:
            continue
        rec["project"] = pname
        rec["folder"] = project
        rec["listed"] = listed
        if rec["status"] == "draft" and md_sent(rec, biz, hd, hp):
            rec["status"] = "sent"   # sent outside the skills: closed, nothing written
        out.append(rec)
    out.sort(key=lambda r: (r["made"], r["project"], r["id"]), reverse=True)
    return biz, out


def find(business, project, did, hd=None, hp=None):
    """(business real path, the record of PROJECT's draft DID) or (business, None)."""
    biz, recs = records(business, hd, hp)
    for r in recs:
        if r["project"] == project and r["id"] == did:
            return biz, r
    return biz, None


def close(business, project, did, hd=None, hp=None):
    """The home's Done button: PROJECT's waiting draft DID becomes "done". Only the status field
    changes; every other field is written back as it was read. Raises home_posts.Refused
    (404 no such draft on the project list, 409 not waiting). Returns {"ok", "id", "status"}."""
    if hd is None or hp is None:
        hd, hp = mods()
    if not isinstance(did, str) or not DRAFT_ID.match(did) or not isinstance(project, str) or not project:
        raise hp.Refused(404, "That draft is not there.")
    _biz, rec = find(business, project, did, hd, hp)
    if rec is None:
        raise hp.Refused(404, "That draft is not there.")
    found = hp.checked_file(os.path.join(rec["folder"], *DRAFTS_DIR, did + ".json"), rec["folder"],
                            (".json",), hp.RECORD_BYTES)
    data = hp.read_checked(found[0], found[1], hp.RECORD_BYTES) if found else None
    try:
        doc = json.loads(data.decode("utf-8")) if data is not None else None
    except ValueError:
        doc = None
    now = clean(doc, did)
    if now is None:
        raise hp.Refused(404, "That draft is not there.")
    if now["status"] != "draft" or rec["status"] != "draft":
        raise hp.Refused(409, "That draft is no longer waiting.", {"status": rec["status"]})
    doc["status"] = "done"
    write_record(found[0], doc)
    return {"ok": True, "id": did, "status": "done"}


def public(rec, biz, fid, quote, hd=None, hp=None):
    """What the page may know of one draft: no full path, only addresses on this server."""
    if hd is None or hp is None:
        hd, hp = mods()
    base = "/h/%s/draft/%s/%s" % (fid, quote(rec["project"], safe=""), quote(rec["id"], safe=""))
    items = []
    if rec["kind"] == "post":   # one address for the whole draft: what is missing is said inside it
        items = [{"n": 0, "name": "%d post file%s" % (len(rec["files"]), "" if len(rec["files"]) == 1 else "s"),
                  "ok": True, "type": "application/json", "url": base + "/posts.json"}]
    for n in range(len(rec["files"]) if rec["kind"] != "post" else 0):
        ok = file_check(rec, n, biz, hd, hp)
        items.append({"n": n, "name": os.path.basename(rec["files"][n])[:120], "ok": bool(ok),
                      "type": ok[2] if ok else None,
                      "url": (base + ("/page" if rec["kind"] == "page" else "/view" if rec["kind"] in LIVE_KINDS
                                      else "/media/%d" % n)) if ok else None})
    return {"project": rec["project"], "id": rec["id"], "kind": rec["kind"], "title": rec["title"],
            "status": rec["status"], "client": rec["client"], "draft_of": rec["draft_of"], "group": rec["group"],
            "made": rec["made"], "note": rec["note"], "files": items,
            "session": rec.get("session"), "preview": rec.get("url"),
            "alive": (base + "/alive") if rec["kind"] in LIVE_KINDS or rec.get("url") else None,
            "listed": rec.get("listed", True)}


# ---------------------------------------------------------------- the command

def business_of(folder, hd):
    """The business folder FOLDER lies in: the nearest folder upward with a Moxley manifest (an HQ
    folder's parent, or a flat one), else the one ~/.merlin/instance.json names."""
    cur = os.path.realpath(os.path.abspath(folder))
    while True:
        layout, biz, hq, _clash = hd.find_layout(cur)
        if layout in ("hq", "flat"):
            return biz
        up = os.path.dirname(cur)
        if up == cur:
            break
        cur = up
    try:
        with open(os.path.join(os.path.expanduser("~"), ".merlin", "instance.json"), encoding="utf-8") as fh:
            root = json.load(fh).get("data_root")
        if isinstance(root, str) and os.path.isdir(os.path.expanduser(root)):
            return os.path.realpath(os.path.expanduser(root))
    except (OSError, ValueError):
        pass
    return None


def slug(words):
    s = re.sub(r"[^a-z0-9]+", "-", words.lower()).strip("-")
    return s[:50].strip("-") or "draft"


def fragment(project, did):
    from urllib.parse import quote
    return "#drafts/%s/%s" % (quote(project, safe=""), quote(did, safe=""))


def write_record(path, rec):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(rec, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    safe_files.replace_file(tmp, path)


def cmd_add(folder, opts, now=None):
    hd, hp = mods()
    biz = business_of(folder, hd)
    if not biz:
        raise SystemExit("Moxley drafts: no business folder found for %s." % folder)
    pname, pfolder, listed = place_for_folder(biz, folder, hd, hp)
    kind = opts.get("kind")
    if kind not in KINDS:
        raise SystemExit("Moxley drafts: --kind must be image, video, page, email, text or post.")
    title = _text(opts.get("title"), TITLE_MAX)
    if not title:
        raise SystemExit("Moxley drafts: --title is needed.")
    files = [os.path.realpath(os.path.abspath(os.path.expanduser(f))) for f in opts.get("files") or []]
    if not files:
        raise SystemExit("Moxley drafts: at least one --file is needed.")
    if kind == "page" and len(files) != 1:
        raise SystemExit("Moxley drafts: a page draft names exactly one .html file.")
    if kind in LIVE_KINDS:
        if len(files) != 1:
            raise SystemExit("Moxley drafts: an %s draft names exactly one .md draft file." % kind)
        if not preview_port(opts.get("url")):
            raise SystemExit("Moxley drafts: an %s draft needs --url, the preview's address, such as "
                             "http://127.0.0.1:5604/." % kind)
    elif opts.get("url") and kind != "page":
        raise SystemExit("Moxley drafts: --url is only for page, email and text drafts.")
    elif opts.get("url") and not page_port(opts["url"]):
        raise SystemExit("Moxley drafts: a page draft's --url is the local address that serves it, such as "
                         "http://127.0.0.1:5720/index.html, with no ? and no # in it.")
    if len(files) > MAX_FILES:
        raise SystemExit("Moxley drafts: one draft names at most %d files." % MAX_FILES)
    rec = {"id": "x", "kind": kind, "files": files}
    if kind == "post":
        for path in files:
            post = hp.record_at(path, hp._real(biz))
            if post is None:
                raise SystemExit("Moxley drafts: %s is not a post record: name a .json file in a project's "
                                 "outputs/post-previewer/posts/ folder." % path)
            if not hp.media_list(post, hp._real(biz))[0]:
                raise SystemExit("Moxley drafts: the post %s has no picture or video that can be shown. Each must lie "
                                 "inside the business folder, not hidden and not a link." % post["id"])
            if not hp.words_file(post, hp._real(biz)):
                raise SystemExit("Moxley drafts: the words file of the post %s is not there: %s." % (post["id"], post["text"]["file"]))
    for n in range(len(files)):
        if not file_check(rec, n, hp._real(biz), hd, hp):
            raise SystemExit("Moxley drafts: %s cannot be shown: it must be a %s file inside the business "
                             "folder, not hidden, not a link, and not too large." % (files[n], {
                                 "image": "picture (.jpg, .jpeg, .png or .webp)",
                                 "video": "video (.mp4, .m4v, .mov or .webm)",
                                 "page": ".html", "email": ".md draft", "text": ".md draft",
                                 "post": "post record"}[kind]))
    if not listed:
        keep_folder(biz, pfolder, hd, hp)
    out_dir = os.path.join(pfolder, *DRAFTS_DIR)
    os.makedirs(out_dir, exist_ok=True)
    when = now or datetime.datetime.now().astimezone()
    base = when.strftime("%Y-%m-%d") + "-" + slug(title)
    did, i = base[:80].rstrip("-"), 2
    while os.path.exists(os.path.join(out_dir, did + ".json")):
        did = ("%s-%d" % (base[:76].rstrip("-"), i))
        i += 1
    doc = {"id": did, "title": title, "kind": kind, "files": files,
           "made": when.isoformat(timespec="seconds"), "status": "draft"}
    if opts.get("client"):
        doc["client"] = _text(opts["client"], 40)
    if opts.get("draft_of"):
        if not ADDON_ID.match(opts["draft_of"]):
            raise SystemExit("Moxley drafts: --draft-of must be an add-on id such as marketing.")
        doc["draft_of"] = opts["draft_of"]
    if opts.get("note"):
        doc["note"] = _text(opts["note"], NOTE_MAX)
    if opts.get("session"):
        doc["session"] = _text(opts["session"], SESSION_MAX)
    if opts.get("url"):
        doc["url"] = opts["url"]
    if opts.get("group"):
        if not GROUP_ID.match(opts["group"]):
            raise SystemExit("Moxley drafts: --group must be short lower-case words joined by dashes, such as ad-01-options.")
        doc["group"] = opts["group"]
    path = os.path.join(out_dir, did + ".json")
    write_record(path, doc)
    return pname, did, path


def cmd_post(folder, opts, now=None):
    """Write one post record (home_posts.clean_record's shape) for a project, as the marketing
    add-on's previewer would. A new file only. Returns (the project's name, its path)."""
    hd, hp = mods()
    biz = business_of(folder, hd)
    if not biz:
        raise SystemExit("Moxley drafts: no business folder found for %s." % folder)
    pname, pfolder, _listed = place_for_folder(biz, folder, hd, hp)
    real, plat = hp._real(biz), opts.get("plat")
    if plat not in hp.PLATFORMS:
        raise SystemExit("Moxley drafts: --plat must be instagram, facebook or linkedin.")
    title = _text(opts.get("title"), TITLE_MAX)
    if not title:
        raise SystemExit("Moxley drafts: --title is needed.")
    files = [os.path.realpath(os.path.abspath(os.path.expanduser(f))) for f in opts.get("files") or []]
    if not files or len(files) > hp.MAX_MEDIA:
        raise SystemExit("Moxley drafts: a post names 1 to %d pictures or videos with --file." % hp.MAX_MEDIA)
    for path in files:
        if not hp.checked_file(path, real, tuple(hp.MEDIA_TYPES), MEDIA_LIMIT):
            raise SystemExit("Moxley drafts: %s cannot be shown: it must be a picture (.jpg, .jpeg, .png or .webp) or a "
                             "video (.mp4, .m4v, .mov or .webm) inside the business folder, not hidden, not a link, and "
                             "not too large." % path)
    words = os.path.realpath(os.path.abspath(os.path.expanduser(opts.get("words") or "")))
    if not opts.get("words") or not hp.checked_file(words, real, (".txt",), hp.WORDS_BYTES):
        raise SystemExit("Moxley drafts: --words names one .txt file with the post's words, inside the business folder.")
    video = any(os.path.splitext(f)[1].lower() in hp.VIDEO_TYPES for f in files)
    surf = opts.get("surf") or ("single" if plat == "linkedin" else "reel" if video else "feed45")
    if surf not in hp.PLATFORMS[plat]:
        raise SystemExit("Moxley drafts: --surf for %s must be one of: %s." % (plat, ", ".join(hp.PLATFORMS[plat])))
    when = now or datetime.datetime.now().astimezone()
    set_for = _text(opts.get("when"), hp.WHEN_MAX)
    m = DAY.match(set_for)
    base = "%s-%s-%s-%s" % (m.group(0) if m else when.strftime("%Y-%m-%d"), slug(title), plat, surf)
    out_dir = pfolder
    for part in hp.RECORDS_DIR:
        out_dir = os.path.join(out_dir, part)
        os.makedirs(out_dir, exist_ok=True)
    if hp.plain_dir(pfolder, hp.RECORDS_DIR) is None:
        raise SystemExit("Moxley drafts: %s is not a plain folder, so no post was written." % out_dir)
    pid, i = base, 2
    while os.path.lexists(os.path.join(out_dir, pid + ".json")):
        pid, i = "%s-%d" % (base, i), i + 1
    doc = {"id": pid, "plat": plat, "surf": surf, "media": files, "text": {"kind": "plain", "file": words},
           "when": set_for, "account": _text(opts.get("account"), 60), "first_comment": False,
           "added": when.strftime("%Y-%m-%dT%H:%M:%S%z")}
    path = os.path.join(out_dir, pid + ".json")
    write_record(path, doc)
    return pname, path


def cmd_status(folder, did, status):
    hd, hp = mods()
    if status not in STATUSES:
        raise SystemExit("Moxley drafts: the status must be draft, approved, not-approved, done or sent.")
    if not DRAFT_ID.match(did or ""):
        raise SystemExit("Moxley drafts: %r is not a draft id." % did)
    biz = business_of(folder, hd)
    if not biz:
        raise SystemExit("Moxley drafts: no business folder found for %s." % folder)
    proj = place_for_folder(biz, folder, hd, hp)
    path = os.path.join(proj[1], *DRAFTS_DIR, did + ".json")
    try:
        with open(path, encoding="utf-8") as fh:
            doc = json.load(fh)
    except (OSError, ValueError):
        raise SystemExit("Moxley drafts: no draft %s in %s." % (did, proj[0]))
    rec = clean(doc, did)
    if rec is None:
        raise SystemExit("Moxley drafts: %s does not read as a draft record." % path)
    doc["status"] = status
    write_record(path, doc)
    others = []
    if status == "approved" and rec["group"]:
        folder = os.path.join(proj[1], *DRAFTS_DIR)
        for n in sorted(os.listdir(folder)):
            if not n.endswith(".json") or n == did + ".json" or not hp.part_ok(n):
                continue
            op = os.path.join(folder, n)
            try:
                with open(op, encoding="utf-8") as fh:
                    od = json.load(fh)
            except (OSError, ValueError):
                continue
            orec = clean(od, n[:-5])
            if orec and orec["group"] == rec["group"] and orec["status"] == "draft":
                od["status"] = "not-picked"
                write_record(op, od)
                others.append(orec["id"])
    return proj[0], did, others


def parse(argv):
    opts, files, pos, i = {}, [], [], 0
    flags = {"--group": "group", "--kind": "kind", "--title": "title", "--client": "client", "--draft-of": "draft_of", "--note": "note",
             "--session": "session", "--url": "url", "--plat": "plat", "--surf": "surf", "--words": "words",
             "--when": "when", "--account": "account"}
    while i < len(argv):
        a = argv[i]
        if a == "--file" and i + 1 < len(argv):
            files.append(argv[i + 1])
            i += 2
        elif a in flags and i + 1 < len(argv):
            opts[flags[a]] = argv[i + 1]
            i += 2
        else:
            pos.append(a)
            i += 1
    opts["files"] = files
    return pos, opts


USAGE = ('usage: home_drafts.py add "<project folder>" --kind image|video|page --file <path> [--file <path>] '
         '--title "<words>" [--client "<name>"] [--draft-of <add-on id>] [--group <id>] [--note "<words>"] '
         '[--session "<session title>"]\n'
         '       home_drafts.py add "<project folder>" --kind email|text --file <draft .md> '
         '--url http://127.0.0.1:<port>/ --title "<words>" [--session "<session title>"]\n'
         '       home_drafts.py add "<project folder>" --kind post --file <post record .json> [--file <post record .json>] '
         '--title "<words>" [--session "<session title>"]\n'
         '       home_drafts.py post "<project folder>" --plat instagram|facebook|linkedin --file <picture or video> '
         '[--file <path>] --words <.txt file> --title "<words>" [--when "<YYYY-MM-DD HH:MM>"] [--account "<name>"] '
         '[--surf reel|feed45|feed11|single|square|doc]\n'
         '       home_drafts.py status "<project folder>" <draft id> draft|approved|not-approved|done|sent\n'
         '       home_drafts.py list "<folder>"')


def main(argv):
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8")
        except (AttributeError, ValueError):
            pass
    if not argv or argv[0] not in ("add", "post", "status", "list"):
        print(USAGE, file=sys.stderr)
        return 2
    pos, opts = parse(argv[1:])
    try:
        if argv[0] == "add":
            if len(pos) != 1:
                print(USAGE, file=sys.stderr)
                return 2
            pname, did, path = cmd_add(pos[0], opts)
            print("Draft saved: %s" % path)
            print("Open it in the Moxley home: %s" % fragment(pname, did))
            return 0
        if argv[0] == "post":
            if len(pos) != 1:
                print(USAGE, file=sys.stderr)
                return 2
            _name, path = cmd_post(pos[0], opts)
            print("Post saved: %s" % path)
            print("Show it: add ... --kind post --file \"%s\"" % path)
            return 0
        if argv[0] == "status":
            if len(pos) != 3:
                print(USAGE, file=sys.stderr)
                return 2
            pname, did, others = cmd_status(pos[0], pos[1], pos[2])
            print("Draft %s in %s is now %s." % (did, pname, pos[2]))
            if others:
                print("Not picked, so off the waiting list: %s" % ", ".join(others))
            return 0
        if len(pos) != 1:
            print(USAGE, file=sys.stderr)
            return 2
        hd, hp = mods()
        biz = business_of(pos[0], hd)
        if not biz:
            raise SystemExit("Moxley drafts: no business folder found for %s." % pos[0])
        _b, recs = records(biz, hd, hp)
        for r in recs:
            print("%s  %-12s %-6s %s  %s" % (r["made"][:16], r["status"], r["kind"], fragment(r["project"], r["id"]), r["title"]))
        if not recs:
            print("No drafts.")
        return 0
    except SystemExit as exc:
        print(str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
