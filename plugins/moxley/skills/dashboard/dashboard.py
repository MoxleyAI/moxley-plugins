#!/usr/bin/env python3
"""dashboard.py: a project's own dashboard page, kept in the project's folder so no update replaces it.

    python3 -I -B dashboard.py status   [--project P]          what each project has now
    python3 -I -B dashboard.py start     --project P           copy the starter page into the project
    python3 -I -B dashboard.py start     --project P --replace --yes   the same, over a page that is there
    python3 -I -B dashboard.py connect   --project P [--yes]   connect the page to Open dashboard
    python3 -I -B dashboard.py save      --project P           keep the current version, before a change
    python3 -I -B dashboard.py build     --project P           run the page's script and check the page
    python3 -I -B dashboard.py undo      --project P           put the version before the last change back
    python3 -I -B dashboard.py standard  --project P [--yes]   back to Moxley's standard dashboard
    python3 -I -B dashboard.py diff      --project P           what Moxley changed in the starter since
    python3 -I -B dashboard.py keep      --project P           keep the page; stop saying a newer one exists
    python3 -I -B dashboard.py take-new  --project P --yes     save the page, then start from the new starter

    --project P       a project's name, or a folder in it (default: the folder this runs in)
    --page, --build   for connect: another page, and its script, inside the project's folder
    --business DIR    the business folder (default: the one in Moxley's own record)
    --yes             the user said yes to exactly what this command showed without it
    --json            print one JSON object instead of plain lines

WHAT LIVES WHERE. The page, its script and its earlier versions sit in <Project>/outputs/dashboard/.
Two lines in the project's entry of the settings file (`dashboard:`, `dashboard_build:`) connect them.
What a page started from is recorded in Moxley's run state (dashboards-record.json, and a copy of that
starter in dashboard-starters/). No update writes to any of these.

WHO DECIDES. The settings file changes, and a page is replaced, only with --yes. Without it the
command writes nothing there, prints what would change and prints the question to ask.

Never deletes a user file: a page that is replaced or undone is saved in earlier/ first. Python 3.8 or
later, standard library only.
"""
import argparse
import datetime
import difflib
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SKILLS = os.path.normpath(os.path.join(HERE, os.pardir))
ROOT = os.path.normpath(os.path.join(HERE, os.pardir, os.pardir))      # the plugin's folder
for _p in (os.path.join(ROOT, 'lib'), os.path.join(SKILLS, 'home'), os.path.join(SKILLS, 'setup', 'scripts'),
           os.path.join(SKILLS, 'project-setup', 'scripts')):
    if _p not in sys.path:
        sys.path.insert(1, _p)
import adopt  # noqa: E402  (project-setup's reader and writer of the settings file)
import forms  # noqa: E402  (setup's record of the user's own copies: the same normaliser and notice)
import home_data as hd  # noqa: E402  (the home's own checks, so a page that passes here shows there)
import safe_files  # noqa: E402

STARTER = os.path.join(HERE, 'starter', 'build_dashboard.py')
SHELL = os.path.join(SKILLS, 'home', 'shell')
KIT_FILES = ('page-kit.css', 'fonts.css')
KIT_ENV = 'MOXLEY_PAGE_KIT'
FOLDER = 'outputs/dashboard'
PAGE = FOLDER + '/dashboard.html'
SCRIPT = FOLDER + '/build_dashboard.py'
KEYS = ('dashboard', 'dashboard_build')
EARLIER = 'earlier'
USED = '.put-back'           # in a saved version that undo does not offer again
SAVE_LIMIT = 5 * 1024 * 1024
BUILD_SECONDS = 20
RECORD = 'dashboards-record.json'
STARTERS = 'dashboard-starters'
PENDING = 'dashboard:'       # the name of a dashboard in setup's list of newer built-in versions
ADDONS = {'construction': 'the construction add-on', 'marketing': 'the marketing add-on',
          'training': 'the training add-on'}


class Stop(Exception):
    pass


# ------------------------------------------------------------------ the project

class Project:
    """One project of the business folder, with its two settings lines as they are now."""

    def __init__(self, business, name, path, manifest, state):
        self.business, self.name, self.path = business, name, path
        self.manifest, self.state = manifest, state
        self.read()

    def read(self):
        _n, _rows, text = hd.read_manifest(self.manifest)
        self.page = hd.project_fields(text, KEYS[0], lower=False).get(self.name)
        self.script = hd.project_fields(text, KEYS[1], lower=False).get(self.name)

    def at(self, rel):
        return os.path.join(self.path, *rel.split('/'))

    @property
    def page_ok(self):
        return bool(self.page and hd._page_file_stat(self.path, self.page))

    @property
    def script_ok(self):
        return bool(self.page_ok and self.script and hd._page_file_stat(self.path, self.script, '.py'))

    @property
    def made(self):
        """True when the project's own dashboard folder holds a page or a script, connected or not."""
        return os.path.lexists(self.at(PAGE)) or os.path.lexists(self.at(SCRIPT))

    def files(self):
        """(page, script or None) the commands work on: the connected ones, else the ones in the
        dashboard folder, else None."""
        if self.page_ok:
            return self.page, self.script if self.script_ok else None
        if os.path.isfile(self.at(PAGE)) or os.path.isfile(self.at(SCRIPT)):
            return PAGE, SCRIPT if os.path.isfile(self.at(SCRIPT)) else None
        return None


def folder_places(business):
    """(business folder, settings file, run-state folder), or Stop in plain words."""
    try:
        business = forms.business_folder(business)
        _about, state = forms.places(business)
    except forms.Stop as exc:
        raise Stop(str(exc))
    layout, biz, hq, _clash = hd.find_layout(hd._real(business))
    return biz, hd.data_paths(layout, hq)['manifest'], state


def all_projects(business):
    biz, manifest, state = folder_places(business)
    _name, rows, _text = hd.read_manifest(manifest)
    return biz, [Project(biz, n, p, manifest, state) for n, p in hd.listed_projects(biz, manifest, rows)]


def find_project(business, wanted):
    biz, rows = all_projects(business)
    given = (wanted or '').strip()
    if given:
        low = given.lower()
        for test in (lambda p: p.name == given, lambda p: p.name.lower() == low,
                     lambda p: (hd.shown_name(p.name) or '').lower() == low):
            hit = [p for p in rows if test(p)]
            if len(hit) == 1:
                return hit[0]
    here = hd._real(os.path.expanduser(given) if given else os.getcwd())
    best = None
    for p in rows:
        real = hd._real(p.path)
        if hd._inside(real, here) and (best is None or len(real) > len(best[0])):
            best = (real, p)
    if best:
        return best[1]
    names = ', '.join(p.name for p in rows) or 'none yet'
    raise Stop('%s is not a project on Moxley\'s list. The projects are: %s. Nothing was written.'
               % (('"%s"' % given) if given else 'The folder this chat is open on', names))


def owner(p):
    """The add-on whose own page this project opens, or None. A page of the project's own wins over a tab."""
    if os.path.isfile(os.path.join(p.path, 'job.json')):
        return 'construction'
    if p.page_ok:
        return None
    home = hd.read_home(p.business, job_seconds=0)
    pid = hd.page_id(p.path)
    pages = dict(home['home_pages'])
    pages.update(home['own_pages'])
    for aid, page in pages.items():
        if page.get('project') == pid:
            return aid
    tab = next((r['home_tab'] for r in home['projects'] if r['id'] == pid), None)
    lit = any(a.get('id') == tab and a.get('state') == 'activated' for a in home['addons'])
    return tab if tab and (lit or tab in pages) else None


def refuse_addon(p):
    aid = owner(p)
    if aid:
        raise Stop('The dashboard of %s belongs to %s, not to this skill. Hand over to that add-on. '
                   'Nothing was written.' % (p.name, ADDONS.get(aid, 'the %s add-on' % aid)))


def must_write(p):
    for d in (p.path, os.path.dirname(p.manifest)):
        if not os.access(d, os.W_OK):
            raise Stop('Moxley cannot write in %s right now, so nothing was changed.' % d)


# ------------------------------------------------------------------ the two settings lines

def scalar(v):
    return v if re.match(r'\A[A-Za-z0-9_][A-Za-z0-9_./()+ -]*\Z', v) and not v.endswith(' ') else '"%s"' % v


def lines_for(page, script):
    return ['%s: %s' % (k, scalar(v)) for k, v in zip(KEYS, (page, script)) if v]


def rel_value(folder, given, ext, pathmod=os.path):
    """GIVEN (a path inside FOLDER, whole or relative, in the computer's own form) as the settings file
    writes it: relative to the project's folder, with forward slashes."""
    v = (given or '').strip()
    if not v or '"' in v or '\n' in v:
        raise Stop('%r is not a file name Moxley can write in its settings. Nothing was written.' % given)
    if pathmod.isabs(v):
        try:
            v = pathmod.relpath(v, folder)
        except ValueError:       # another drive on Windows
            v = '..'
    rel = v.replace('\\', '/')
    parts = rel.split('/')
    if ':' in rel or any(x in ('', '.', '..') for x in parts) or not rel.lower().endswith(ext):
        raise Stop('%s is not a %s file inside the project\'s folder. Nothing was written.' % (given, ext))
    return rel


def split_flow(body):
    """The parts of an inline entry's {a: b, c: d}, split at the commas outside quotes."""
    out, cur, quote = [], '', None
    for ch in body:
        if quote:
            quote = None if ch == quote else quote
        elif ch in '"\'':
            quote = ch
        elif ch == ',':
            out.append(cur)
            cur = ''
            continue
        cur += ch
    return out + [cur] if cur.strip() else out


def entry_of(lines, name, manifest):
    """(first line, line after the last, indent of the entry's keys) of the project's entry."""
    i = adopt.projects_line(lines)
    if i is None:
        raise Stop('Moxley\'s settings file (%s) has no list of projects. Nothing was written.' % manifest)
    if adopt.strip_comment(adopt.PROJECTS_RE.match(lines[i]).group('rest')).strip():
        raise Stop('The list of projects in Moxley\'s settings file (%s) is written on one line. Write it as '
                   'one project per line, then run this again. Nothing was written.' % manifest)
    end = adopt.block_end(lines, i)
    dash = re.compile(r'^(\s*)-(\s+|$)')
    first = next((dash.match(l) for l in lines[i + 1:end + 1] if dash.match(l)), None)
    starts = [j for j in range(i + 1, end + 1) if first and dash.match(lines[j]) and dash.match(lines[j]).group(1) == first.group(1)]
    hits = []
    for n, j in enumerate(starts):
        stop = starts[n + 1] if n + 1 < len(starts) else end + 1
        while stop > j + 1 and (not lines[stop - 1].strip() or lines[stop - 1].lstrip().startswith('#')):
            stop -= 1
        got = adopt.registered(['projects:\n'] + [l if l.endswith('\n') else l + '\n' for l in lines[j:stop]], manifest)
        if got and got[0]['name'] == name:
            m = dash.match(lines[j])
            indent = len(m.group(0).rstrip('\r\n'))
            if not lines[j][m.end():].strip():       # a dash alone, its keys on the lines below
                below = next((l for l in lines[j + 1:stop] if l.strip() and not l.lstrip().startswith('#')), None)
                indent = len(below) - len(below.lstrip()) if below else indent + 1
            hits.append((j, stop, indent))
    if len(hits) != 1:
        raise Stop('Moxley\'s settings file (%s) lists %s %s. Nothing was written.'
                   % (manifest, name, 'more than once' if hits else 'in a form this cannot change'))
    return hits[0]


def set_lines(lines, name, values, manifest):
    """LINES with the project's two settings lines set to VALUES ({key: value or None, which takes the
    line out}). Every other byte stays as it was."""
    lines = list(lines)
    j, stop, indent = entry_of(lines, name, manifest)
    nl = '\r\n' if lines[j].endswith('\r\n') else '\n'
    raw = lines[j].rstrip('\r\n')
    flow = re.match(r'^(\s*-\s+\{)(.*)(\}\s*(?:#.*)?)$', raw)
    if flow:
        parts = split_flow(flow.group(2))
        for key, value in values.items():
            at = [n for n, x in enumerate(parts) if x.partition(':')[0].strip() == key]
            new = ' %s: %s' % (key, scalar(value)) if value else None
            if at:
                parts[at[0]:at[0] + 1] = [new] if new else []
            elif new:
                parts.append(new)
        lines[j] = flow.group(1) + ','.join(parts) + flow.group(3) + lines[j][len(raw):]
        return lines
    if '{' in adopt.strip_comment(raw)[:indent + 1]:
        raise Stop('The entry of %s in Moxley\'s settings file (%s) is written in a form this cannot change. '
                   'Nothing was written.' % (name, manifest))
    bare = adopt.strip_comment(raw).strip()[1:].strip()
    if bare and ':' not in bare and any(values.values()):
        lines[j] = raw[:indent] + 'name: ' + raw[indent:] + lines[j][len(raw):]
    pad = ' ' * indent
    for key, value in values.items():
        at = [k for k in range(j, stop)
              if re.match(r'%s\s*:' % key, lines[k][indent:]) and (k == j or not lines[k][:indent].strip())]
        new = '%s%s: %s%s' % (pad, key, scalar(value), nl) if value else None
        if at and at[0] != j:
            old = lines[at[0]]
            if new and adopt.unquote(adopt.strip_comment(old.strip().partition(':')[2])) == value:
                continue
            lines[at[0]:at[0] + 1] = [new] if new else []
            stop += 0 if new else -1
        elif new:
            if not lines[stop - 1].endswith('\n'):
                lines[stop - 1] += nl
            lines[stop:stop] = [new]
            stop += 1
    return lines


def write_lines(p, values):
    """Change the project's settings lines, after reading the new text back the way the home reads it."""
    must_write(p)
    try:
        old = adopt.read_lines(p.manifest)
    except adopt.Refusal as exc:
        raise Stop(str(exc))
    new = ''.join(set_lines(old, p.name, values, p.manifest))
    text = ''.join(old)
    if new == text:
        return False

    def rest(t):
        """What the home reads from T, minus the two lines this changes."""
        name, rows = hd.fallback_name(t), hd.fallback_projects(t)
        data = hd._yaml_load(t)
        if data is not None:
            rows = [r.get('name') if isinstance(r, dict) else r for r in data.get('projects') or []]
        return [name, rows] + [sorted((n, v) for n, v in hd.project_fields(t, key, lower=False).items()
                                      if key not in KEYS or n != p.name) for key in ('path', 'home', 'label') + KEYS]
    if any(hd.project_fields(new, k, lower=False).get(p.name) != v for k, v in values.items()) or rest(new) != rest(text):
        raise Stop('Moxley could not change its settings file (%s) safely, because of how the entry of %s is '
                   'written. Nothing was written.' % (p.manifest, p.name))
    adopt.write_atomic(p.manifest, new)
    p.read()
    return True


# ------------------------------------------------------------------ writing and running

def read_bytes(path):
    try:
        with open(path, 'rb') as f:
            return f.read()
    except OSError:
        return None


def write_file(path, data):
    """Put DATA in place of PATH, whole or not at all."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = '%s.tmp-%d' % (path, os.getpid())
    with open(tmp, 'wb') as f:
        f.write(data)
    safe_files.replace_file(tmp, path)


def starter_text():
    return forms.normal_text(read_bytes(STARTER) or b'')


def starter_hash():
    return forms.file_digest(STARTER)


def run_script(p, page, script):
    """Run the page's script as the home does, and check the page. A run that fails, or leaves a page the
    home would refuse, puts the last page back. Returns None, or why it failed."""
    path, target = p.at(script), p.at(page)
    before = read_bytes(target)
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')
    env[KIT_ENV] = SHELL
    try:
        r = subprocess.run([sys.executable, '-I', '-B', '-X', 'utf8', path], cwd=os.path.dirname(path), env=env,
                           stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=BUILD_SECONDS)
        why = None if r.returncode == 0 else r.stdout.decode('utf-8', 'replace').strip()[-1500:] or 'it stopped with an error'
    except subprocess.TimeoutExpired:
        why = 'it ran longer than %d seconds' % BUILD_SECONDS
    except OSError as exc:
        why = str(exc)
    if why is None:
        after = read_bytes(target)
        if not after:
            why = 'it wrote no page'
        elif len(after) > hd.PAGE_LIMIT:
            why = 'the page is larger than 1 MB, the most the home shows'
    if why and before is not None and read_bytes(target) != before:
        write_file(target, before)
    return why


# ------------------------------------------------------------------ earlier versions

def current_files(p, page, script):
    """{name: path} of what a saved version holds: everything in the project's own dashboard folder but the
    copies of Moxley's styles, or, for a page kept somewhere else, the page and its script."""
    folder = os.path.dirname(p.at(page))
    names = [os.path.basename(p.at(page))]
    if page == PAGE:
        names = [n for n in sorted(os.listdir(folder)) if n not in KIT_FILES] if os.path.isdir(folder) else []
    out = {}
    for n in names:
        path = os.path.join(folder, n)
        if os.path.isfile(path) and not hd.is_system_file(n) and '.tmp-' not in n and os.path.getsize(path) <= SAVE_LIMIT:
            out[n] = path
    if script and os.path.isfile(p.at(script)):
        out.setdefault(os.path.basename(p.at(script)), p.at(script))
    return out


def versions(p, page):
    """The saved versions, oldest first, that undo may still put back."""
    base = os.path.join(os.path.dirname(p.at(page)), EARLIER)
    try:
        names = sorted(n for n in os.listdir(base) if re.match(r'\d{4}-\d\d-\d\d_\d{6}', n))
    except OSError:
        return []
    return [os.path.join(base, n) for n in names if os.path.isdir(os.path.join(base, n))
            and not os.path.exists(os.path.join(base, n, USED))]


def same_source(version, now, page, script):
    """True when VERSION holds what the project has now. A page its script writes is not compared: it says
    when it was made, so it differs after every run."""
    skip = {USED} | ({os.path.basename(page)} if script else set())
    names = set(n for n in os.listdir(version) if not hd.is_system_file(n)) - skip
    return names == set(now) - skip and all(read_bytes(os.path.join(version, n)) == read_bytes(now[n]) for n in names)


def save_version(p, page, script, undone=False):
    """Copy the current files to earlier/<date and time>/. Returns the folder, or None when the newest saved
    version already holds them. UNDONE marks a version undo itself put away."""
    now = current_files(p, page, script)
    if not now:
        return None
    kept = versions(p, page)
    if not undone and kept and same_source(kept[-1], now, page, script):
        return None
    base = os.path.join(os.path.dirname(p.at(page)), EARLIER)
    stamp = datetime.datetime.now().strftime('%Y-%m-%d_%H%M%S')
    n, folder = 1, os.path.join(base, stamp)
    while os.path.lexists(folder):
        n += 1
        folder = os.path.join(base, '%s-%02d' % (stamp, n))
    os.makedirs(folder)
    if undone:
        write_file(os.path.join(folder, USED), b'')
    for name, path in now.items():
        write_file(os.path.join(folder, name), read_bytes(path) or b'')
    return folder


# ------------------------------------------------------------------ what a page started from

def read_record(state):
    try:
        with open(os.path.join(state, RECORD), encoding='utf-8') as f:
            data = json.load(f)
        return data if isinstance(data, dict) and isinstance(data.get('dashboards'), dict) else {'dashboards': {}}
    except (OSError, ValueError):
        return {'dashboards': {}}


def base_path(state, digest):
    return os.path.join(state, STARTERS, digest[:16] + '.py')


def remember(p):
    """The project's page starts from, or was compared with, today's starter."""
    digest = starter_hash()
    if not os.path.isfile(base_path(p.state, digest)):
        write_file(base_path(p.state, digest), starter_text().encode('utf-8'))
    record = read_record(p.state)
    record['schema'] = 1
    record['dashboards'][p.name] = {'script': SCRIPT, 'starter_hash': digest, 'version': forms.plugin_version()}
    forms.write_atomic(os.path.join(p.state, RECORD), json.dumps(record, indent=2, sort_keys=True) + '\n')
    forms.drop_pending(p.state, PENDING + p.name)


def newer_for(p, record=None):
    """'newer' or 'same' for a connected page that began as Moxley's starter, else None."""
    entry = (record or read_record(p.state))['dashboards'].get(p.name)
    if not isinstance(entry, dict) or p.script != entry.get('script') or not p.script_ok:
        return None
    return 'same' if entry.get('starter_hash') == starter_hash() else 'newer'


def notices(business):
    """One row for each project page that began as Moxley's starter: setup's forms.py adds them to its list
    of newer built-in versions, so a user hears about layouts and dashboards in one notice."""
    out = []
    _biz, rows = all_projects(business)
    for p in rows:
        state = newer_for(p)
        if state:
            out.append({'name': PENDING + p.name, 'state': state, 'copy': p.at(p.script), 'built_in': starter_hash(),
                        'words': 'the dashboard of %s' % hd.shown_name(p.name)})
    return out


# ------------------------------------------------------------------ the commands

def command(p, words):
    return 'python3 -I -B "%s" %s --project "%s"' % (os.path.abspath(__file__), words, p.name)


def ask(result, lines, question, what, then):
    result['ask_first'] = question
    result['then'] = then
    lines += ['ASK FIRST. Nothing below has been done. Show the user this, word for word:'] + ['    ' + w for w in what]
    lines += ['Then ask: "%s"' % question, 'Only after their yes, run: %s' % then]


def ask_connect(p, page, script, result, lines):
    new = lines_for(page, script)
    old = lines_for(p.page, p.script)
    what = new if not old else ['now:'] + old + ['new:'] + new
    result['settings_lines'] = new
    extra = '' if (page, script) == (PAGE, SCRIPT) else ' --page "%s"%s' % (page, ' --build "%s"' % script if script else '')
    ask(result, lines, 'May I %s your Moxley settings file, so Open dashboard shows this page?'
        % ('change these lines in' if old else 'add %s to' % ('these two lines' if len(new) == 2 else 'this line')),
        what, command(p, 'connect --yes') + extra)


def cmd_status(a):
    if a.project is None:
        try:
            rows = [find_project(a.business, None)]
        except Stop:
            _biz, rows = all_projects(a.business)
    else:
        rows = [find_project(a.business, a.project)]
    out, lines = [], []
    for p in rows:
        aid, files = owner(p), p.files()
        row = {'project': p.name, 'folder': p.path, 'page': p.at(files[0]) if files else None,
               'script': p.at(files[1]) if files and files[1] else None, 'newer_starter': newer_for(p) == 'newer',
               'earlier_versions': len(versions(p, files[0])) if files else 0}
        if aid:
            row.update(state='addon', addon=aid)
            say = 'its dashboard belongs to %s; hand over to it' % ADDONS.get(aid, 'the %s add-on' % aid)
        elif p.page_ok:
            row['state'] = 'own'
            say = 'has its own page, connected to Open dashboard: %s' % p.at(p.page)
            say += '. Change it in its script: %s' % row['script'] if row['script'] else '. It has no script: change the page itself'
            if row['newer_starter']:
                say += '. A newer version of Moxley\'s own dashboard exists'
        elif p.page:
            row['state'] = 'broken'
            say = 'its settings name a page that is missing or cannot be shown (%s), so it shows the standard dashboard' % p.page
        elif files:
            row['state'] = 'not-connected'
            say = 'shows the standard dashboard. A page of its own is there and not connected: %s' % row['page']
        else:
            row['state'] = 'standard'
            say = 'shows Moxley\'s standard dashboard, which Moxley draws itself. There is no file of it to change: run start'
        out.append(row)
        lines.append('%s: %s.' % (p.name, say))
    return {'projects': out}, lines


def cmd_start(a):
    p = find_project(a.business, a.project)
    refuse_addon(p)
    result, lines = {'project': p.name}, []
    files = p.files()
    if files and not a.replace:
        result.update(state='own' if p.page_ok else 'not-connected', page=p.at(files[0]), written=False)
        lines.append('%s already has a page of its own: %s. Nothing was written.' % (p.name, p.at(files[0])))
        if p.page_ok:
            lines += ['To change it: %s, then change %s, then %s.'
                      % (command(p, 'save'), p.at(files[1] or files[0]), command(p, 'build')),
                      'For a new page in its place, ask the user first. Then: %s' % command(p, 'start --replace --yes')]
        else:
            lines += ['It is not connected to Open dashboard. Ask the user: use this page again, or start again from '
                      'Moxley\'s standard one? Starting again keeps this one in %s/.' % EARLIER,
                      'Use it again: %s' % command(p, 'connect'), 'Start again: %s' % command(p, 'start --replace --yes')]
        return result, lines
    if files and not a.yes:
        ask(result, lines, 'Replace the dashboard of %s with a new one? The old one stays saved.' % hd.shown_name(p.name),
            ['The page you have now: %s' % p.at(files[0])], command(p, 'start --replace --yes'))
        return result, lines
    must_write(p)
    folder = p.at(FOLDER)
    if os.path.realpath(folder) != os.path.join(os.path.realpath(p.path), *FOLDER.split('/')):
        raise Stop('%s leads somewhere outside the project\'s folder. Nothing was written.' % folder)
    before = dict((r, read_bytes(p.at(r))) for r in (PAGE, SCRIPT))
    saved = save_version(p, PAGE, SCRIPT) if any(v is not None for v in before.values()) else None
    for name in KIT_FILES:
        write_file(p.at(FOLDER + '/' + name), read_bytes(os.path.join(SHELL, name)) or b'')
    write_file(p.at(SCRIPT), starter_text().encode('utf-8'))
    why = run_script(p, PAGE, SCRIPT)
    if why:
        for r, data in before.items():
            if data is not None:
                write_file(p.at(r), data)
            elif os.path.lexists(p.at(r)):
                safe_files.drop(p.at(r))
        raise Stop('The starter page could not be made: %s. The project is as it was.' % why)
    save_version(p, PAGE, SCRIPT)      # the untouched starter, so the first change can be undone too
    remember(p)
    result.update(state='made', written=True, page=p.at(PAGE), script=p.at(SCRIPT), saved=saved)
    lines.append('Made a page for %s that looks like its standard dashboard.' % p.name)
    lines += ['  the page:   %s' % p.at(PAGE), '  its script: %s' % p.at(SCRIPT)]
    if saved:
        lines.append('  the page that was there: %s' % saved)
    if (p.page, p.script) != (PAGE, SCRIPT):
        lines.append('Open dashboard does not show it yet.')
        ask_connect(p, PAGE, SCRIPT, result, lines)
    lines.append('Every change goes in the script, never in the page: the script writes the page again each time it is opened.')
    return result, lines


def cmd_connect(a):
    p = find_project(a.business, a.project)
    if os.path.isfile(os.path.join(p.path, 'job.json')):
        refuse_addon(p)
    if a.page:
        page = rel_value(hd._real(p.path), a.page, '.html')
        script = rel_value(hd._real(p.path), a.build, '.py') if a.build else None
    elif a.build:
        raise Stop('--build needs --page beside it. Nothing was written.')
    else:
        page, script = PAGE, SCRIPT if os.path.isfile(p.at(SCRIPT)) else None
    for rel, ext in ((page, '.html'), (script, '.py')):
        if rel and not hd._page_file_stat(p.path, rel, ext):
            raise Stop('The home cannot use %s: it must be a %s file of at most 1 MB inside the folder of %s, with '
                       'no hidden folder on the way. Nothing was written.' % (p.at(rel), ext, p.name))
    result, lines = {'project': p.name, 'page': p.at(page), 'script': p.at(script) if script else None}, []
    if (p.page, p.script) == (page, script):
        result.update(state='own', changed=False)
        return result, ['%s is already connected to this page. Nothing was written.' % p.name]
    if not a.yes:
        ask_connect(p, page, script, result, lines)
        return result, lines
    write_lines(p, {KEYS[0]: page, KEYS[1]: script})
    result.update(state='own', changed=True, settings_lines=lines_for(page, script))
    lines.append('Connected. Open dashboard now shows %s for %s.' % (p.at(page), p.name))
    if script:
        lines.append('The first time the user opens it, a bar above the page asks to refresh it by itself. They click '
                     'Refresh automatically once. That click is theirs: never do it for them.')
    return result, lines


def need_files(p):
    files = p.files()
    if not files:
        raise Stop('%s has no dashboard page of its own. It shows Moxley\'s standard one. Nothing was written.' % p.name)
    return files


def cmd_save(a):
    p = find_project(a.business, a.project)
    page, script = need_files(p)
    must_write(p)
    folder = save_version(p, page, script)
    said = 'Saved the current version in %s. Make the change now.' % folder if folder else \
        'The current version is already saved. Make the change now.'
    return {'project': p.name, 'saved': folder, 'change': p.at(script or page)}, \
        [said, 'Change this file: %s' % p.at(script or page)]


def cmd_build(a):
    p = find_project(a.business, a.project)
    page, script = need_files(p)
    if not script:
        return {'project': p.name, 'page': p.at(page), 'built': False}, \
            ['This page has no script. It shows as it is: %s' % p.at(page)]
    must_write(p)
    why = run_script(p, page, script)
    if why:
        raise Stop('The script did not make a page, so the last good page is still there. It said:\n%s' % why)
    return {'project': p.name, 'page': p.at(page), 'built': True}, ['The page is made: %s' % p.at(page)]


def cmd_undo(a):
    p = find_project(a.business, a.project)
    page, script = need_files(p)
    now = current_files(p, page, script)
    back = next((v for v in reversed(versions(p, page)) if not same_source(v, now, page, script)), None)
    if back is None:
        raise Stop('There is no earlier version of the dashboard of %s to put back. Nothing was written.' % p.name)
    must_write(p)
    away = save_version(p, page, script, undone=True)
    names = sorted(n for n in os.listdir(back) if n != USED and not hd.is_system_file(n))
    folder = os.path.dirname(p.at(page))
    for n in names:
        write_file(now.get(n) or os.path.join(folder, n), read_bytes(os.path.join(back, n)) or b'')
    write_file(os.path.join(back, USED), b'')
    left = sorted(set(now) - set(names))
    when = datetime.datetime.strptime(os.path.basename(back)[:17], '%Y-%m-%d_%H%M%S')
    lines = ['Put back the version saved on %s at %s.' % (when.strftime('%Y-%m-%d'), when.strftime('%H:%M')),
             'The version that was undone is kept in %s.' % away]
    if left:
        lines.append('Files made since then stay in the folder and are not used: %s.' % ', '.join(left))
    return {'project': p.name, 'restored': back, 'undone': away, 'files': names}, lines


def cmd_standard(a):
    p = find_project(a.business, a.project)
    result, lines = {'project': p.name}, []
    old = lines_for(p.page, p.script)
    if not old:
        result.update(state='standard', changed=False)
        return result, ['%s already shows Moxley\'s standard dashboard. Nothing was written.' % p.name]
    result['settings_lines'] = old
    if not a.yes:
        ask(result, lines, 'May I take %s out of your Moxley settings file? Your page stays in the project\'s folder.'
            % ('these two lines' if len(old) == 2 else 'this line'), old, command(p, 'standard --yes'))
        return result, lines
    where = p.at(p.page)
    write_lines(p, {k: None for k in KEYS})
    forms.drop_pending(p.state, PENDING + p.name)
    result.update(state='standard', changed=True)
    lines.append('%s shows Moxley\'s standard dashboard again. The page is still there: %s' % (p.name, where))
    if where == p.at(PAGE):
        lines.append('To use it again: %s' % command(p, 'connect'))
    return result, lines


def need_starter_page(p):
    if newer_for(p) is None:
        raise Stop('The dashboard of %s did not start from Moxley\'s own page, or it is not connected, so there is '
                   'nothing to compare. Nothing was written.' % p.name)


def cmd_diff(a):
    p = find_project(a.business, a.project)
    need_starter_page(p)
    entry = read_record(p.state)['dashboards'][p.name]
    base = read_bytes(base_path(p.state, entry.get('starter_hash') or ''))
    new = starter_text().split('\n')
    mine = forms.normal_text(read_bytes(p.at(p.script)) or b'').split('\n')
    old = forms.normal_text(base).split('\n') if base is not None else None
    d = list(difflib.unified_diff(old if old is not None else mine, new,
                                  'Moxley\'s page when yours started (%s)' % entry.get('version') if old is not None else 'your page',
                                  'Moxley\'s page now (%s)' % forms.plugin_version(), lineterm=''))
    yours = list(difflib.unified_diff(old, mine, 'Moxley\'s page when yours started', 'your page', lineterm='')) if old is not None else []
    lines = ['What Moxley changed in its own page since this one started:'] + (d or ['Nothing.'])
    if old is not None:
        lines += ['', 'What was changed in the user\'s page since it started:'] + (yours or ['Nothing.'])
    lines += ['', 'Say both in plain words, never as this list. Then ask: keep yours, or take the new one with yours saved?',
              'Keep: %s' % command(p, 'keep'), 'Take the new one: %s' % command(p, 'take-new --yes')]
    return {'project': p.name, 'moxley_changed': d, 'user_changed': yours}, lines


def cmd_keep(a):
    p = find_project(a.business, a.project)
    need_starter_page(p)
    remember(p)
    return {'project': p.name, 'kept': p.at(p.script)}, \
        ['Kept the page of %s as it is. Moxley says so again only if its own page changes again.' % p.name]


def cmd_take_new(a):
    p = find_project(a.business, a.project)
    need_starter_page(p)
    result, lines = {'project': p.name}, []
    if not a.yes:
        ask(result, lines, 'Take Moxley\'s new dashboard for %s? Yours stays saved, and your changes are not in the new one.'
            % hd.shown_name(p.name), ['The page you have now: %s' % p.at(p.page)], command(p, 'take-new --yes'))
        return result, lines
    a.replace = True
    result, lines = cmd_start(a)
    return result, lines


COMMANDS = {'status': cmd_status, 'start': cmd_start, 'connect': cmd_connect, 'save': cmd_save, 'build': cmd_build,
            'undo': cmd_undo, 'standard': cmd_standard, 'diff': cmd_diff, 'keep': cmd_keep, 'take-new': cmd_take_new}


def main(argv=None):
    ap = argparse.ArgumentParser(prog='dashboard.py', description='A project\'s own dashboard page.')
    ap.add_argument('command', choices=list(COMMANDS))
    ap.add_argument('--project')
    ap.add_argument('--page')
    ap.add_argument('--build')
    ap.add_argument('--business')
    ap.add_argument('--replace', action='store_true')
    ap.add_argument('--yes', action='store_true')
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args(argv)
    try:
        result, lines = COMMANDS[a.command](a)
    except (Stop, adopt.Refusal, safe_files.FileHeld) as exc:
        print(json.dumps({'command': a.command, 'error': str(exc)}, ensure_ascii=False) if a.json else str(exc))
        return 3
    print(json.dumps(dict(result, command=a.command), indent=2, ensure_ascii=False) if a.json else '\n'.join(lines))
    return 0


if __name__ == '__main__':
    for _stream in (sys.stdout, sys.stderr):  # Windows consoles are not UTF-8
        try:
            _stream.reconfigure(encoding='utf-8', errors='replace')
        except (AttributeError, OSError, ValueError):
            pass
    sys.exit(main())
