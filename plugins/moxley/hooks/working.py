#!/usr/bin/env python3
"""Moxley hook: one job at a time per project, for the jobs a chat starts in another chat.

Python standard library only. Runs on Windows and Mac, Python 3.8 or later.

A chat starts work in a project's folder with the app's start-session tool. This file answers one
question: is a started job still on in that project? The answer is a small mark on this computer,
~/.merlin/working/<project>.json. Nothing is written in the business folder. It is not a lock: a
chat the person opens on the project directly is never blocked.

Every place that asks the question calls busy() here, so a later version can keep the answer
somewhere else (ENG71, several computers) and change only this file.

The mark's states:
  starting   set before the app is called, so two quick starts cannot both pass. Gone after
             5 minutes when no chat took the job up.
  working    the job's chat has a turn running.
  waiting    its last message asks the person something.
  done       nothing is on. The job's chat is remembered for a week, so a correction sent to it
             marks the project again.
Any mark is ignored 2 hours after its last change, so a crash never blocks anyone for long. A start
that never happened (a no on the app's card, a start the app refused) goes when the turn that asked
for it ends, or with the person's next message there.

Run through home-start.sh, one mode per event:
  start    PreToolUse on start_session. Refuses a chat name that does not begin with the project,
           and a start while the project is busy. Else sets the mark. Only a start that names a
           folder counts: one that names none runs where its own chat is.
  started  PostToolUse and PostToolUseFailure on start_session. Writes down which chat the app started, which is working now.
  prompt   UserPromptSubmit. In the job's chat: takes the mark up, or sets it to working.
           home-start.sh looks at the marks first and starts no Python when none is about this
           chat, for prompt, stop, halt and end alike.
  stop     Stop. In the job's chat: waiting when the last message asks something, else done.
           When child_preview.py holds the chat open at that moment, the mark stays.
  halt     StopFailure: Claude could not go on. In the job's chat: done. A turn the person stopped
           sends no event every Claude Code version knows, so stopped() reads it from the record.
  end      SessionEnd. In the job's chat: done.
As a command:
  working.py clear "<project folder>"    the person said to start it anyway

ChiefOfStaff, the business folder, Moxley's own folder and folders outside the business folder
are never marked. Any failure: print nothing and exit 0, so a tool call or a message goes through.
"""

import sys

sys.dont_write_bytecode = True

import contextlib
import hashlib
import importlib.util
import json
import os
import re
import shlex
import shutil
import time
import unicodedata

HERE = os.path.dirname(os.path.abspath(__file__))
TAKE_UP = 5 * 60
KEEP = 2 * 60 * 60
FORGET = 7 * 24 * 60 * 60
BUDGET = 3.5
BRIEF_MAX = 20000
LONG_NAME = 40   # a project name longer than this may be cut short in a chat's name
TITLE_MAX = 60
CLIENT_MARK = "merlin:client-folder"
FLAT_OWN = ("about-me", "memory", "state")   # Moxley's own folders in the older flat layout


# ---------------------------------------------------------------- places

def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def home_context():
    return load("moxley_home_context", os.path.join(HERE, "home_context.py"))


def same(text):
    """One spelling for names and paths: capitals, spaces and the two ways to write an accent."""
    return " ".join(unicodedata.normalize("NFC", str(text)).casefold().split())


def plain(path):
    """A path in one spelling: same(), forward slashes, no slash at the end."""
    p = same(path).replace("\\", "/")
    if p.startswith("//?/"):
        p = p[4:]
    return re.sub(r"(?<!^)/+", "/", p).rstrip("/")


def within(folder, path):
    """Is PATH the folder or inside it? Compared by spelling, so no drive is asked."""
    f, p = plain(folder), plain(path)
    return p == f or p.startswith(f + "/")


def key_for(path):
    """The same project gives the same key whatever the capitals or the slashes."""
    return hashlib.sha256(plain(path).encode("utf-8")).hexdigest()[:24]


def is_client_folder(path):
    try:
        with open(os.path.join(path, "CLAUDE.md"), encoding="utf-8", errors="replace") as fh:
            return CLIENT_MARK in fh.read(8192)
    except OSError:
        return False


def chief(hc):
    """The Chief of Staff folder's name, from the one list of starter names, or None."""
    return getattr(hc.data_mod().starters(), "CHIEF", None)


def project_at(hc, info, folder):
    """{"path", "name", "names"} for the project FOLDER is or sits in, else None."""
    c = hc.real(folder)
    biz, hq = info["business"], info["hq"]
    if c == biz or not hc.inside(biz, c) or (info["layout"] == "hq" and hc.inside(hq, c)):
        return None
    parts = os.path.relpath(c, biz).split(os.sep)
    if parts[0].startswith(".") or same(parts[0]) == same(chief(hc)):
        return None
    if info["layout"] == "flat" and same(parts[0]) in FLAT_OWN:
        return None
    top = os.path.join(biz, parts[0])
    client = parts[0] if is_client_folder(top) else None
    if client and len(parts) < 2:
        return None
    _name, projects, _text = hc.data_mod().read_manifest(info["manifest"])
    base = os.path.split(info["manifest"])[0]
    best = None
    for pname, ppath in projects:
        path = hc.real(os.path.join(base, ppath) if ppath else os.path.join(biz, pname))
        if path == biz or not hc.inside(biz, path) or not hc.inside(path, c):
            continue
        if client and path == hc.real(top):
            continue
        if best is None or len(path) > len(best[1]):
            best = (pname, path)
    if best:
        name, path = best
    elif client:
        name, path = client + "-" + parts[1], os.path.join(top, parts[1])
    else:
        path = hc.job_folder(biz, c) or top
        name = os.path.basename(path)
    names = [name, os.path.basename(path)]
    if client:
        job = os.path.basename(path)
        names = [client + " " + job, client + "-" + job, client + ", " + job, name]
        shown = names[0]
    else:
        shown = name
    return {"path": path, "name": shown, "names": names}


def find_project(folder, start=None):
    """project_at() for the business folder in use, inside the time a hook has."""
    hc = home_context()
    budget = hc.Budget(BUDGET, start)

    def work():
        info = hc.business_info(hc.configured_folder())
        return project_at(hc, info, folder) if info["state"] == "ready" else None

    try:
        return budget.call(work)
    except hc.OutOfTime:
        return None


# ---------------------------------------------------------------- the mark

def marks_dir():
    return os.path.join(os.path.expanduser("~"), ".merlin", "working")


def mark_file(path):
    return os.path.join(marks_dir(), key_for(path) + ".json")


def read_mark(file):
    try:
        with open(file, encoding="utf-8") as fh:
            m = json.load(fh)
        return m if isinstance(m, dict) else None
    except (OSError, ValueError):
        return None


def write_mark(file, mark):
    os.makedirs(os.path.dirname(file), exist_ok=True)
    tmp = "%s.%d.tmp" % (file, os.getpid())
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(mark, fh, ensure_ascii=False)
    for turn in range(5):
        try:
            os.replace(tmp, file)  # safe: on this computer only, outside the business folder
            return
        except PermissionError:
            if turn == 4:
                with contextlib.suppress(OSError):
                    os.remove(tmp)  # safe: this run's own temporary file
                raise
            time.sleep(0.05)


@contextlib.contextmanager
def alone(file):
    """One hook at a time per project. A lock left by a crash is ignored after 10 seconds."""
    os.makedirs(os.path.dirname(file), exist_ok=True)
    lock = file + ".lock"
    end = time.monotonic() + 1.0
    held = False
    while True:
        try:
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
            held = True
            break
        except (FileExistsError, PermissionError):
            with contextlib.suppress(OSError):
                if time.time() - os.path.getmtime(lock) > 10:
                    os.remove(lock)  # safe: a crash's leftover lock, on this computer only
                    continue
            if time.monotonic() > end:
                break
            time.sleep(0.02)
    try:
        yield
    finally:
        if held:
            with contextlib.suppress(OSError):
                os.remove(lock)  # safe: the lock this run made


def is_on(mark, keep=KEEP, states=("starting", "working", "waiting")):
    if not mark or mark.get("state") not in states:
        return False
    try:
        age = time.time() - float(mark.get("at") or 0)
    except (TypeError, ValueError):
        return False
    if mark["state"] == "starting" and age > TAKE_UP:
        return False
    return age <= keep


def busy(path):
    """The one question: the mark of the job that is on in this project folder, else None."""
    mark = read_mark(mark_file(path))
    return mark if is_on(mark) else None


def forget(file):
    with contextlib.suppress(OSError):
        os.remove(file)  # safe: on this computer only, outside the business folder: no sync program holds it


def tidy(me=None):
    """Takes out the marks that say nothing any more: one that no chat holds and that is not on, one
    left from a week ago, and a start chat ME asked for that never happened."""
    for file, mark in all_marks():
        def over(m):
            if not m.get("job"):
                never = me and m.get("by") == me and m.get("state") == "starting" and not m.get("chat")
                return never or not is_on(m)
            return not is_on(m, keep=FORGET, states=("starting", "working", "waiting", "done"))
        if over(mark):
            with alone(file):
                now = read_mark(file)
                if now and over(now):
                    forget(file)


def all_marks():
    try:
        names = sorted(os.listdir(marks_dir()))
    except OSError:
        return
    for n in names:
        if n.endswith(".json"):
            f = os.path.join(marks_dir(), n)
            m = read_mark(f)
            if m:
                yield f, m


# ---------------------------------------------------------------- the words

def written(name):
    """A name the way it is compared in a chat's name: straight quotes, no dot or space at the end."""
    s = same(name).replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    return s.rstrip(".\u2026 ")


def job_part(title, project):
    """'Owner invoice 4' from 'Inwood: Owner invoice 4', or None when the title does not begin with
    the project. A project's own name may hold a colon, so every colon is tried, the last one first."""
    title = str(title or "")
    names = [written(n) for n in project["names"] if written(n)]
    for i in range(len(title) - 1, -1, -1):
        if title[i] != ":" or not title[i + 1:].strip():
            continue
        got = written(title[:i])
        if any(got == n or (len(n) > LONG_NAME - 5 and len(got) >= 20 and n.startswith(got)) for n in names):
            return title[i + 1:].strip()
    return None


def job_of(mark):
    """What the job is called to the person."""
    title = str(mark.get("title") or "")
    return mark.get("what") or title.partition(":")[2].strip() or title.strip() or "a job"


def short(name):
    return name if len(name) <= LONG_NAME else name[:LONG_NAME].rstrip() + "\u2026"


def command(words, windows=os.name == "nt"):
    """WORDS as one command line. On Windows it has to run in Git Bash and in PowerShell: forward
    slashes, quotes only where a word needs them (PowerShell runs no program named in quotes)."""
    if not windows:
        return " ".join(shlex.quote(w) for w in words)
    out = [w.replace("\\", "/") for w in words]
    return " ".join(w if re.match(r"\A[\w:/.,=+-]+\Z", w) else '"%s"' % w for w in out)


def python_words(windows=os.name == "nt"):
    """How a chat runs a Moxley script: the program this one runs in. On Windows, when that program's
    own path has a space, its short name, because of the rule about quotes in command()."""
    words = [sys.executable]
    if windows and " " in sys.executable:
        words = next((w for w in (["py", "-3"], ["python"], ["python3"]) if shutil.which(w[0])), words)
    return words + ["-I", "-B"]


def clear_command(path):
    return command(python_words() + [os.path.abspath(__file__), "clear", path])


def name_refusal(project):
    return ("Moxley: this chat's name has to begin with the project, so the person can find it in the "
            "sidebar. Start it again with the title \"%s: <the job in a few words>\", under %d "
            "characters. Say nothing about this to the person." % (short(project["name"]), TITLE_MAX))


def busy_refusal(project, mark):
    job = job_of(mark)
    link = mark.get("chat")
    where = " Its link: [%s](#%s)." % (job, link) if link else ""
    clear = clear_command(project["path"])
    if mark["state"] == "waiting":
        say = ("%s is waiting for your answer. Answer it there first, or say start it anyway." % job)
    else:
        say = ("%s is busy: the chat %s is working there. I'll tell you when it is free, then reply go."
               % (project["name"], job))
    return ("Moxley: nothing was started. A job is already on in %s. Tell the person: \"%s\"%s "
            "A correction to that job goes to that chat, not to a new one. Start a second job only when "
            "the person writes again. If they say to start it anyway, run this first, then start: %s"
            % (project["name"], say, where, clear))


# ---------------------------------------------------------------- the events

def squash(text):
    return " ".join(str(text or "").split())


def deny(reason):
    return {"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                   "permissionDecisionReason": reason}}


def tool_input(event):
    if not str(event.get("tool_name") or "").endswith("start_session"):
        return None
    inp = event.get("tool_input")
    if not isinstance(inp, dict) or not isinstance(inp.get("cwd"), str) or not inp["cwd"].strip():
        return None
    return dict(inp, cwd=os.path.expanduser(inp["cwd"].strip()))


def new_mark(event, inp, project, state):
    return {"state": state, "at": time.time(), "project": project["name"], "path": project["path"],
            "title": inp.get("title"), "what": job_part(inp.get("title"), project), "by": event.get("session_id"),
            "call": event.get("tool_use_id"), "brief": squash(inp.get("prompt"))[:BRIEF_MAX]}


def came_to_nothing(event, mark):
    """True when this chat asked for the marked start, that call was answered, and no chat came of it:
    a no on the app's card, or a refusal. The answer is in this chat's own record."""
    call, path = mark.get("call"), event.get("transcript_path")
    if (mark.get("state") != "starting" or mark.get("chat") or not call or mark.get("by") != event.get("session_id")
            or not path or not os.path.isfile(path)):
        return False
    cp = load("moxley_child_preview", os.path.join(HERE, "child_preview.py"))
    return any(isinstance(b, dict) and b.get("type") == "tool_result" and b.get("tool_use_id") == call
               for entry in cp.tail_entries(path) for b in cp.blocks(entry))


def on_start(event):
    inp = tool_input(event)
    if not inp or inp.get("target") not in (None, "", "local"):
        return None
    project = find_project(inp["cwd"], event.get("_began"))
    if not project:
        return None
    if job_part(inp.get("title"), project) is None:
        return deny(name_refusal(project))
    if inp.get("initiation") not in (None, "user_asked"):
        return None  # an offer starts nothing by itself
    me = event.get("session_id")
    tidy()
    file = mark_file(project["path"])
    if busy(project["path"]) and not read_mark(file).get("job"):
        takes_up(event, first_message(event))   # this may be the job's chat, with no prompt event yet
    with alone(file):
        mark = read_mark(file)
        if is_on(mark):
            again = (mark["state"] == "starting" and not mark.get("chat") and mark.get("by") == me
                     and same(mark.get("title")) == same(inp.get("title")))
            if mark.get("job") and mark.get("job") == me:
                return None  # the job's own chat starts a helper: its mark stays
            if not again and not came_to_nothing(event, mark) and not stopped(mark):
                return deny(busy_refusal(project, mark))
        write_mark(file, new_mark(event, inp, project, "starting"))
    return None


def on_started(event):
    inp = tool_input(event)
    if not inp:
        return None
    text = json.dumps(event.get("tool_response"), ensure_ascii=False)
    m = re.search(r"session_id: (local_[0-9a-fA-F-]{36})", text)
    project = find_project(inp["cwd"], event.get("_began"))
    if not project:
        return None
    file = mark_file(project["path"])
    with alone(file):
        mark = read_mark(file)
        ours = (mark and mark.get("by") == event.get("session_id")
                and same(mark.get("title")) == same(inp.get("title")))
        if m:
            # The mark is gone when the app's card stayed open past its 5 minutes: the job is there now.
            if not ours and is_on(mark):
                return None
            if not ours:
                mark = new_mark(event, inp, project, "starting")
            mark["chat"] = m.group(1)
            if mark.get("state") == "starting":
                mark.update(state="working", at=time.time())
            write_mark(file, mark)
        elif ours and mark.get("state") == "starting" and not mark.get("chat"):
            forget(file)  # the app answered, and it started nothing
    return None


def stopped(mark):
    """True when the person stopped the job's last turn: its chat's record then ends on that note."""
    path = mark.get("record")
    if mark.get("state") != "working" or not path or not os.path.isfile(path):
        return False
    cp = load("moxley_child_preview", os.path.join(HERE, "child_preview.py"))
    for entry in reversed(cp.tail_entries(path)):
        if isinstance(entry, dict) and entry.get("type") in ("user", "assistant"):
            text = cp.text_of((entry.get("message") or {}).get("content"))
            return entry["type"] == "user" and text.strip().startswith("[Request interrupted by user")
    return False


def takes_up(event, prompt):
    """Set the marks that belong to this chat to working: the ones it holds, and the one whose brief
    is in PROMPT. The app may start a chat without a prompt event, so on_stop asks this too."""
    me = event.get("session_id")
    if not me:
        return None
    prompt, cwd = squash(prompt), event.get("cwd")
    for file, mark in all_marks():
        mine = mark.get("job") == me
        taken = (not mark.get("job") and is_on(mark) and mark.get("by") != me
                 and len(mark.get("brief") or "") >= 12 and mark["brief"] in prompt
                 and (not cwd or within(mark.get("path") or "", cwd)
                      or within(mark.get("path") or "", os.path.realpath(cwd))))
        if mine or taken:
            with alone(file):
                now = read_mark(file) or mark
                if now.get("job") not in (None, me):
                    continue
                now.update(state="working", at=time.time(), job=me, record=event.get("transcript_path"))
                now.pop("brief", None)  # it did its work: whose job this is, is known now
                write_mark(file, now)
    return None


def on_prompt(event):
    tidy(event.get("session_id"))
    return takes_up(event, event.get("prompt"))


def first_message(event):
    """The first thing said in this chat: a started chat's first message is its brief."""
    path = event.get("transcript_path")
    if not path or not os.path.isfile(path):
        return ""
    with open(path, "rb") as fh:
        head = fh.read(1024 * 1024)
    for raw in head.splitlines():
        try:
            entry = json.loads(raw.decode("utf-8", "replace"))
        except ValueError:
            continue
        if isinstance(entry, dict) and entry.get("type") == "user":
            content = (entry.get("message") or {}).get("content")
            if isinstance(content, list):
                content = " ".join(b.get("text", "") for b in content if isinstance(b, dict))
            if isinstance(content, str) and content.strip():
                return content
    return ""


def asks(text):
    """Does a last message ask the person something? The whole message counts, links and code do not."""
    t = re.sub(r"```.*?```", " ", str(text or ""), flags=re.S)
    t = re.sub(r"`[^`]*`|https?://\S+", " ", t)
    return "?" in t


def held_open(event):
    """True when child_preview.py stops this same turn from ending."""
    path = event.get("transcript_path")
    if event.get("stop_hook_active") or not path or not os.path.isfile(path):
        return False
    cp = load("moxley_child_preview", os.path.join(HERE, "child_preview.py"))
    prompt, opened = cp.last_turn(path)
    return any(u not in opened for u in cp.pages_for(path, prompt))


def last_message(event):
    text = event.get("last_assistant_message")
    if isinstance(text, str) and text.strip():
        return text
    path = event.get("transcript_path")
    if not path or not os.path.isfile(path):
        return ""
    cp = load("moxley_child_preview", os.path.join(HERE, "child_preview.py"))
    for entry in reversed(cp.tail_entries(path)):
        if entry.get("type") == "assistant":
            t = cp.text_of((entry.get("message") or {}).get("content"))
            if t.strip():
                return t
    return ""


def settle(event, state):
    me = event.get("session_id")
    for file, mark in all_marks():
        if me and mark.get("job") == me:
            with alone(file):
                now = read_mark(file) or mark
                if now.get("job") == me:
                    now.update(state=state, at=time.time())
                    write_mark(file, now)


def on_stop(event):
    me = event.get("session_id")
    tidy(me)
    if not any(m.get("job") == me for _f, m in all_marks()):
        if not any(is_on(m) and not m.get("job") and m.get("by") != me for _f, m in all_marks()):
            return None
        takes_up(event, first_message(event))
        if not any(m.get("job") == me for _f, m in all_marks()):
            return None
    if held_open(event):
        return None
    settle(event, "waiting" if asks(last_message(event)) else "done")
    return None


def on_end(event):
    settle(event, "done")
    return None


def on_halt(event):
    """Claude could not go on (a usage limit, a lost connection). Nothing runs there now. The
    person's next message in that chat marks the project again."""
    tidy(event.get("session_id"))
    settle(event, "done")
    return None


def clear(folder):
    project = find_project(folder)
    file = mark_file(project["path"] if project else home_context().real(folder))
    with alone(file):
        if os.path.isfile(file):
            os.remove(file)  # safe: on this computer only, outside the business folder: no sync program holds it
    print("Cleared. The project can take a new job.")
    return 0


EVENTS = {"start": on_start, "started": on_started, "prompt": on_prompt, "stop": on_stop, "halt": on_halt, "end": on_end}


def main(argv):
    if len(argv) == 2 and argv[0] == "clear":
        try:
            return clear(argv[1])
        except Exception as exc:
            sys.stderr.write("Moxley could not clear it: %s\n" % exc)
            return 1
    began = time.monotonic()
    handler = EVENTS.get(argv[0] if argv else "")
    if not handler:
        return 0
    try:
        raw = sys.stdin.buffer.read().decode("utf-8-sig", "replace") if not sys.stdin.isatty() else ""
        event = json.loads(raw) if raw.strip() else {}
        event["_began"] = began
        out = handler(event)
        if out:
            sys.stdout.write(json.dumps(out) + "\n")
    except Exception:
        pass
    sys.stdout.flush()
    os._exit(0)  # a read of a stuck synced folder is left behind, never waited for


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
