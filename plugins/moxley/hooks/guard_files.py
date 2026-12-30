#!/usr/bin/env python3
"""guard_files.py: Moxley's PreToolUse hook. It refuses a change to a file in Moxley's installed folder.

Claude Code keeps an installed plugin in <its own folder>/plugins/cache/<list>/<plugin>/<version>/ and
puts a new folder there with every update. A change made in it is lost at the next update, and nobody
says so. So Claude is stopped before it makes one, also on the user's yes, and is sent to
moxley:dashboard, which makes a page of the user's own.

WHAT IT STOPS. An Edit, Write or NotebookEdit on a file in such a folder, and a Bash or PowerShell command
that writes there: > and >>, tee, sed -i, perl -i, cp, mv, ln, rm, touch, mkdir and their like, patch, git,
tar and unzip into it, and Python, Node, Perl or Ruby code given in the command itself. It follows cd,
plain variables, for loops, pipes into xargs, $(...), bash -c and here-documents. PowerShell has its own
reader, guard_powershell.py.

WHAT IT LETS GO. Reading there, running a script from there, `claude plugin update`, and any write
anywhere else, a plugin's source folder included. A command that hides where it writes gets past: the
rules in every session cover that. Any doubt about how to read a command, and any error, lets it go.

Reads the event on stdin. A refusal is one JSON line; anything else prints nothing. Always exits 0.
Python 3.8 or later, standard library only.
"""
import ast
import json
import ntpath
import os
import posixpath
import re
import sys
import warnings

REASON = ("This file belongs to Moxley and the next update replaces it, so the change would be lost. Do not change it, "
          "also not with the user's yes. To change a dashboard, use moxley:dashboard: it makes the project's own page, "
          "which no update touches.")

# <anything>/plugins/cache/<list>/<a Moxley plugin>, and what is in it. A * in a command counts as a match.
INSTALLED = re.compile(r'/plugins/cache/[^/]+/(?:(?:moxley|merlin)[^/]*|\*[^/]*)(?:/|\Z)')
DEEP = 6                     # how many commands inside commands are read
UNKNOWN = '\0'               # a part of a word whose value cannot be known


# ------------------------------------------------------------------ paths

class Paths:
    """Where a path in a command leads, on a Mac or on Windows."""

    def __init__(self, home, windows=False):
        self.mod = ntpath if windows else posixpath
        self.windows = windows
        self.home = home

    def whole(self, path, cwd):
        """PATH as a whole path with forward slashes, or None when it cannot be known."""
        if not path or path.startswith(UNKNOWN):
            return None
        if path == '~' or path[:2] in ('~/', '~\\'):
            path = self.home + path[1:]
        if self.windows:
            m = re.match(r'\A/([A-Za-z])(/|\Z)', path)      # Git Bash writes C:\ as /c/
            if m:
                path = m.group(1) + ':/' + path[3:]
        if not self.mod.isabs(path):
            if cwd is None:
                return None
            path = self.mod.join(cwd, path)
        return self.mod.normpath(path).replace('\\', '/')

    def installed(self, path, cwd):
        """True when PATH is, or leads into, an installed Moxley plugin's folder."""
        whole = self.whole(path, cwd)
        if whole is None:
            return False
        if INSTALLED.search(whole.lower() + '/'):
            return True
        if self.windows != (os.name == 'nt') or '*' in whole:
            return False
        try:                 # through a link that leads there
            return bool(INSTALLED.search(os.path.realpath(whole).replace('\\', '/').lower() + '/'))
        except (OSError, ValueError):
            return False


# ------------------------------------------------------------------ reading a command line

class Word(str):
    """One word of a command, its quotes gone and its known variables filled in."""


def heredocs(text):
    """(TEXT without the bodies of its here-documents, [body, ...]) in the order they are opened."""
    out, bodies, waiting = [], [], []
    for line in text.split('\n'):
        if waiting:
            end, tabs, kept = waiting[0]
            if (line.lstrip('\t') if tabs else line).rstrip('\r') == end:
                bodies.append('\n'.join(kept))
                waiting.pop(0)
            else:
                kept.append(line)
            continue
        out.append(line)
        for m in re.finditer(r'(?<!<)<<(-?)\s*(["\']?)([A-Za-z_][\w.-]*)\2(?!<)', line):
            waiting.append((m.group(3), bool(m.group(1)), []))
    bodies += ['\n'.join(kept) for _end, _tabs, kept in waiting]
    return '\n'.join(out), bodies


def matching(text, i):
    """The index just past the ) that closes the ( at I, minding quotes."""
    depth, quote = 0, None
    while i < len(text):
        c = text[i]
        if quote:
            if c == '\\' and quote == '"':
                i += 1
            elif c == quote:
                quote = None
        elif c in '"\'':
            quote = c
        elif c == '\\':
            i += 1
        elif c == '(':
            depth += 1
        elif c == ')':
            depth -= 1
            if not depth:
                return i + 1
        i += 1
    return len(text)


class Reader:
    """Splits one command text into words and operators. Variables and $(...) are filled in while reading, so
    the walk below feeds it one simple command at a time."""

    OPS = ('&&', '||', ';;', '&>>', '&>', '>>', '>|', '>&', '<<<', '<<-', '<<', '<&', '<>', '|&', ';', '&', '|', '(', ')', '<', '>', '\n')

    def __init__(self, text, vars_, inner):
        self.text, self.i, self.vars, self.inner = text, 0, vars_, inner

    def value(self, name):
        return self.vars.get(name, UNKNOWN)

    def dollar(self):
        """The value of the $... at the reader's place, which moves past it."""
        t, i = self.text, self.i
        if t.startswith('$((', i):
            self.i = matching(t, i + 1)
            return UNKNOWN
        if t.startswith('$(', i):
            end = matching(t, i + 1)
            self.i = end
            return self.inner(t[i + 2:end - 1])
        m = re.match(r'\$\{([A-Za-z_]\w*)(%/|:-[^}]*|%%?/?\*?)?\}|\$([A-Za-z_]\w*)', t[i:])
        if m:
            self.i += len(m.group(0))
            v = self.value(m.group(1) or m.group(3))
            return v.rstrip('/') if (m.group(2) or '') == '%/' else v
        if t.startswith('${', i):
            end = t.find('}', i)
            self.i = len(t) if end < 0 else end + 1
            return UNKNOWN
        self.i += 1
        return '$'

    def next(self):
        """('op', text), ('word', Word) or None at the end."""
        t = self.text
        while self.i < len(t):
            if t.startswith('\\\n', self.i):
                self.i += 2
            elif t[self.i] in ' \t\r':
                self.i += 1
            elif t[self.i] == '#':
                end = t.find('\n', self.i)
                self.i = len(t) if end < 0 else end
            else:
                break
        if self.i >= len(t):
            return None
        for op in self.OPS:
            if t.startswith(op, self.i):
                self.i += len(op)
                return 'op', op
        out = ''
        while self.i < len(t):
            c = t[self.i]
            if c in ' \t\r\n;&|()<>':
                break
            if c == "'":
                end = t.find("'", self.i + 1)
                end = len(t) if end < 0 else end
                out += t[self.i + 1:end]
                self.i = end + 1
            elif c == '"':
                self.i += 1
                while self.i < len(t) and t[self.i] != '"':
                    if t[self.i] == '\\' and t[self.i + 1:self.i + 2] in ('"', '\\', '$', '`', '\n'):
                        out += '' if t[self.i + 1] == '\n' else t[self.i + 1]
                        self.i += 2
                    elif t[self.i] == '$':
                        out += self.dollar()
                    elif t[self.i] == '`':
                        out += self.tick()
                    else:
                        out += t[self.i]
                        self.i += 1
                self.i += 1
            elif c == '\\':
                out += t[self.i + 1:self.i + 2].replace('\n', '')
                self.i += 2
            elif c == '$':
                if t[self.i + 1:self.i + 2] in ('"', "'"):
                    self.i += 1
                else:
                    out += self.dollar()
            elif c == '`':
                out += self.tick()
            else:
                out += c
                self.i += 1
        return 'word', Word(out)

    def tick(self):
        end = self.text.find('`', self.i + 1)
        end = len(self.text) if end < 0 else end
        code, self.i = self.text[self.i + 1:end], end + 1
        return self.inner(code)


class Found(Exception):
    """The command changes a file in an installed Moxley folder."""


ANY_PATH = {'rm', 'rmdir', 'unlink', 'touch', 'mkdir', 'truncate', 'tee', 'mv', 'chmod', 'chown', 'patch', 'ed', 'ex', 'shred', 'trash'}
LAST_PATH = {'cp', 'ln', 'install', 'rsync', 'ditto', 'scp', 'gcp'}
OUT_OPTION = {'curl': ('-o', '--output', '--output-dir'), 'wget': ('-O', '-P', '--output-document', '--directory-prefix'),
              'unzip': ('-d',), 'tar': ('-C', '--directory'), 'bsdtar': ('-C', '--directory'), 'sort': ('-o', '--output')}
BEFORE = {'sudo', 'command', 'exec', 'nohup', 'time', 'env', 'builtin', 'then', 'do', 'else', 'elif', 'if', 'while', 'until', '!', '{', 'nice'}
SHELLS = {'bash', 'sh', 'zsh', 'dash'}
GIT_WRITES = {'apply', 'am', 'checkout', 'restore', 'reset', 'clean', 'stash', 'rm', 'mv', 'merge', 'pull', 'commit', 'revert', 'switch', 'cherry-pick'}


# Options whose next word is not a file.
TAKES_WORD = {'truncate': ('-s', '--size'), 'touch': ('-t', '-d', '-r', '-A', '--date', '--reference'), 'mkdir': ('-m', '--mode'),
              'patch': ('-p', '-F', '-i', '-B', '-V', '-z', '-D', '--input', '--strip')}


def files_of(name, args):
    """The words of ARGS that command NAME takes as files: no options, and no mode, size or edit script."""
    edits = name in ('sed', 'gsed', 'perl', 'ruby')
    out, i, script = [], 0, edits
    while i < len(args):
        a = args[i]
        if edits and re.match(r'\A(-[A-Za-z0-9]*[ef]|--expression|--file)\Z', a) and not a.startswith('-i'):
            script, i = False, i + 1             # the script is the next word
        elif edits and re.match(r'\A(-e.|--expression=|--file=)', a):
            script = False
        elif a in TAKES_WORD.get(name, ()):
            i += 1
        elif a and (a == '-' or not a.startswith('-')):
            out.append(a)
        i += 1
    if script or name in ('chmod', 'chown') and not any(re.match(r'\A(-[rwxXst]+|--reference.*)\Z', a) for a in args):
        out = out[1:]
    return out


class Walk:
    """Goes through one command text and raises Found at the first change to an installed file."""

    def __init__(self, paths, cwd, vars_=None, depth=0):
        self.paths, self.cwd, self.depth = paths, cwd, depth
        self.vars = dict(vars_ or {'HOME': paths.home, 'PWD': cwd or ''})
        self.piped = ''          # an installed path named earlier in the same pipe, for xargs

    def hit(self, path):
        return self.paths.installed(path, self.cwd)

    def check(self, path):
        if self.hit(path):
            raise Found(path)

    def inner(self, code):
        """What $(CODE) gives, as far as it can be told: the installed path it names, else unknown. A write
        inside it counts."""
        code = code.strip()
        if self.depth < DEEP:
            Walk(self.paths, self.cwd, self.vars, self.depth + 1).run(code)
        if code == 'pwd':
            return self.cwd or UNKNOWN
        m = re.match(r'\Aprintf\s+%s\s+(\S+)\Z|\Aecho\s+(\S+)\Z', code)
        r = Reader(code, self.vars, lambda c: UNKNOWN)
        words = []
        while True:
            tok = r.next()
            if tok is None:
                break
            if tok[0] == 'word':
                words.append(tok[1])
        if m and len(words) > 1:
            return words[-1]
        named = [w for w in words if self.hit(w)]
        if not named:
            return UNKNOWN
        if words[0] == 'ls' and '*' not in named[0]:
            return UNKNOWN               # names in the folder, not the folder
        if words[0] == 'dirname':
            return self.paths.mod.dirname(self.paths.whole(named[0], self.cwd))
        return named[0].rstrip('/')

    def run(self, text):
        if self.depth > DEEP:
            return
        text, bodies = heredocs(text)
        r = Reader(text, self.vars, self.inner)
        words, stack, redirect, body = [], [], None, None
        while True:
            tok = r.next()
            kind, value = tok if tok else ('op', '')
            if kind == 'word':
                if redirect in ('<<', '<<-'):
                    body = bodies.pop(0) if bodies else None
                elif redirect == '<<<':
                    body = str(value)
                elif redirect in ('>', '>>', '>|', '&>', '&>>', '<>') or (redirect == '>&' and not re.match(r'\A(\d+|-)\Z', value)):
                    self.check(value)
                elif redirect is None:
                    words.append(value)
                    if len(words) == 1 or all(re.match(r'\A[A-Za-z_]\w*=', w) for w in words):
                        pass
                redirect = None
                continue
            if value in ('>', '>>', '>|', '&>', '&>>', '>&', '<', '<&', '<>', '<<', '<<-', '<<<'):
                redirect = value
                if words and value[0] in '<>' and re.match(r'\A\d\Z', words[-1]) and text[:r.i - len(value)].endswith(words[-1]):
                    words.pop()          # the 2 of 2>
                continue
            if words:
                self.command([str(w) for w in words], body)
                named = next((w for w in words if self.hit(w)), '')
                self.piped = (named or self.piped) if value in ('|', '|&') else ''
            elif value not in ('|', '|&'):
                self.piped = ''
            words, body, redirect = [], None, None
            if value == '(':
                stack.append((self.cwd, dict(self.vars)))
            elif value == ')' and stack:
                self.cwd, saved = stack.pop()
                self.vars.clear()
                self.vars.update(saved)
            if tok is None:
                return

    def command(self, words, body):
        while words:
            m = re.match(r'\A([A-Za-z_]\w*)=(.*)\Z', words[0], re.S)
            if m:
                self.vars[m.group(1)] = m.group(2)
                words = words[1:]
            elif words[0] in ('export', 'local', 'declare', 'readonly') or words[0] in BEFORE:
                words = words[1:]
                while words and words[0].startswith('-'):
                    words = words[1:]
            else:
                break
        if not words:
            return
        if words[0] == 'for' and len(words) > 3 and words[2] == 'in':
            self.vars[words[1]] = next((w for w in words[3:] if self.hit(w)), words[3])
            return
        name, args = re.split(r'[\\/]', words[0])[-1].lower(), words[1:]
        name = name[:-4] if name.endswith('.exe') else name
        plain = [a for a in args if not a.startswith('-') or a == '-']
        if name in ('cd', 'pushd'):
            to = plain[0] if plain else self.paths.home
            self.cwd = None if to == '-' else self.paths.whole(to, self.cwd)
            self.vars['PWD'] = self.cwd or UNKNOWN
        elif name in SHELLS:
            code = next((args[i + 1] for i, a in enumerate(args[:-1]) if re.match(r'\A-[a-z]*c\Z', a)), None)
            if code is None and (not plain or plain[0] == '-'):
                code = body
            if code:
                Walk(self.paths, self.cwd, self.vars, self.depth + 1).run(code)
        elif name in ('powershell', 'pwsh'):
            at = next((i for i, a in enumerate(args) if re.match(r'(?i)\A[-/](c|command)\Z', a)), None)
            if at is not None:
                power_walk(self.paths, self.cwd, self.depth + 1).run(' '.join(args[at + 1:]))
            elif args and not any(re.match(r'(?i)\A[-/](f|file|e|ec|enc\w*)\Z', a) for a in args):
                power_walk(self.paths, self.cwd, self.depth + 1).run(' '.join(plain[-1:]) or body or '')
        elif name == 'eval':
            Walk(self.paths, self.cwd, self.vars, self.depth + 1).run(' '.join(args))
        elif name == 'xargs':
            rest = args[:]
            while rest and rest[0].startswith('-'):
                rest = rest[2:] if rest[0] in ('-I', '-n', '-P', '-L', '-J', '-s', '-d', '-E') else rest[1:]
            if rest:
                self.command(rest + ([self.piped] if self.piped else []), None)
        elif name == 'find':
            self.find(args)
        elif name in ANY_PATH:
            for a in files_of(name, args):
                self.check(a)
            if name == 'patch' and not any(a.startswith(('-d', '--directory')) for a in args) and self.hit('.'):
                raise Found('.')
        elif name in LAST_PATH:
            into = next((args[i + 1] for i, a in enumerate(args[:-1]) if a in ('-t', '--target-directory')), None)
            into = into or next((a.partition('=')[2] for a in args if a.startswith('--target-directory=')), None)
            if into or len(plain) > 1:
                self.check(into or plain[-1])
        elif name in ('sed', 'gsed', 'perl', 'ruby'):
            if any(re.match(r'\A(-[A-Za-z0-9]*i.*|--in-place.*)\Z', a) and not (name != 'sed' and a.startswith('-I')) for a in args):
                for a in files_of(name, args):
                    self.check(a)
            elif name in ('perl', 'ruby'):
                self.code(name, args, plain, body)
        elif name in OUT_OPTION:
            for i, a in enumerate(args):
                for o in OUT_OPTION[name]:
                    if a == o and i + 1 < len(args):
                        self.check(args[i + 1])
                    elif a.startswith(o + '=') or (len(o) == 2 and a.startswith(o) and len(a) > 2):
                        self.check(a[len(o):].lstrip('='))
            if self.hit('.') and (name == 'unzip' and not {'-l', '-p', '-t'} & set(args) or
                                  'tar' in name and args and 'x' in args[0] and not any(a in ('-C', '--directory') for a in args)):
                raise Found('.')
        elif name == 'dd':
            for a in args:
                if a.startswith('of='):
                    self.check(a[3:])
        elif name == 'git':
            at = next((args[i + 1] for i, a in enumerate(args[:-1]) if a == '-C'), '.')
            verb = next((a for a in plain if a != at), '')
            if verb in GIT_WRITES:
                self.check(at)
        elif re.match(r'\A(python[\d.]*|py|node|deno|bun)\Z', name):
            self.code(name, args, plain, body)

    def find(self, args):
        roots = []
        for a in args:
            if a.startswith(('-', '(', '!')):
                break
            roots.append(a)
        root = next((r for r in roots or ['.'] if self.hit(r)), None)
        if root is None:
            return
        if '-delete' in args:
            raise Found(root)
        for i, a in enumerate(args):
            if a in ('-exec', '-execdir', '-ok'):
                rest = args[i + 1:]
                stop = next((n for n, w in enumerate(rest) if w in (';', '+')), len(rest))
                self.command([w.replace('{}', root) for w in rest[:stop]], None)

    # -------------------------------------------------------------- code given in the command itself

    def code(self, name, args, plain, body):
        """Code after -c or -e, or in a here-document. A script file is only run, so it is let go."""
        flags = ('-c',) if name.startswith('py') else ('-e', '-p', '--eval', '--print')
        text, given = None, []
        for i, a in enumerate(args):
            if a in flags or (name.startswith('py') and re.match(r'\A-[A-Za-z]*c\Z', a)):
                text, given = args[i + 1] if i + 1 < len(args) else '', args[i + 2:]
                break
        if text is None and body is not None and (not plain or plain[0] == '-'):
            text, given = body, args[args.index('-') + 1:] if '-' in args else []
        if not text:
            return
        if name.startswith('py'):
            targets = python_writes(text, given, self.vars, self.paths)
        else:
            targets = script_writes(text, given, self.vars)
        for t in targets:
            if t is not None:
                self.check(t)
        if None in targets:
            # A write whose place the code does not say. It counts when the code works on installed files
            # and names no other place.
            named = [s for s in re.findall(r"""["']([^"'\n]+)["']""", text) + [str(g) for g in given] if re.match(r'[/~]|[A-Za-z]:[\\/]', s)]
            if (self.hit('.') or any(self.hit(s) for s in named)) and all(self.hit(s) for s in named):
                raise Found('code')


def power_walk(paths, cwd, depth=0):
    """The reader for PowerShell, a file of its own beside this one."""
    sys.modules.setdefault('guard_files', sys.modules[__name__])
    here = os.path.split(os.path.abspath(__file__))[0]
    if here not in sys.path:
        sys.path.insert(0, here)
    from guard_powershell import PowerWalk
    return PowerWalk(paths, cwd, depth=depth)


def python_writes(text, given, env, paths):
    """The paths Python code writes, moves or deletes, None for each one that cannot be told."""
    try:
        tree = ast.parse(text)
    except (SyntaxError, ValueError, RecursionError):
        return script_writes(text, given, env)
    known, out = {}, []

    def value(n):
        """The text of expression N, or None."""
        if isinstance(n, ast.Constant):
            return n.value if isinstance(n.value, str) else None
        if isinstance(n, ast.Name):
            return known.get(n.id)
        if isinstance(n, ast.JoinedStr):
            parts = [value(v.value if isinstance(v, ast.FormattedValue) else v) for v in n.values]
            return None if None in parts else ''.join(parts)
        if isinstance(n, ast.BinOp) and isinstance(n.op, (ast.Add, ast.Div)):
            a, b = value(n.left), value(n.right)
            if a is None or b is None:       # a known start is enough to tell the folder
                return a if a is not None and isinstance(n.op, ast.Div) else None
            return a + b if isinstance(n.op, ast.Add) else posixpath.join(a, b)
        if isinstance(n, ast.Subscript):
            what = ast.unparse(n) if hasattr(ast, 'unparse') else ''
            m = re.match(r"\A(?:sys\.)?argv\[(\d+)\]\Z", what)
            if m:
                i = int(m.group(1)) - 1
                return str(given[i]) if 0 <= i < len(given) else None
            m = re.match(r"\Aos\.environ\[['\"](\w+)['\"]\]\Z", what)
            return env.get(m.group(1)) if m else None
        if isinstance(n, ast.Call):
            f = n.func.attr if isinstance(n.func, ast.Attribute) else getattr(n.func, 'id', '')
            if f == 'join' and isinstance(n.func, ast.Attribute) and not isinstance(n.func.value, ast.Constant):
                parts = [value(a) for a in n.args]
                got = []
                for p in parts:
                    if p is None:
                        break
                    got.append(p)
                return posixpath.join(*got) if got else None
            if f in ('Path', 'PurePath', 'PosixPath', 'str', 'abspath', 'realpath', 'fspath', 'normpath', 'expanduser', 'expandvars', 'resolve', 'absolute', 'joinpath'):
                parts = [value(a) for a in n.args]
                if isinstance(n.func, ast.Attribute) and f in ('expanduser', 'resolve', 'absolute', 'joinpath') and \
                        not (isinstance(n.func.value, ast.Attribute) or getattr(n.func.value, 'id', '') == 'os'):
                    parts.insert(0, value(n.func.value))
                if not parts or parts[0] is None:
                    return None
                return posixpath.join(*[p for p in parts if p is not None])
            if f == 'home':
                return paths.home
        return None

    def mode(call, at):
        m = call.args[at] if len(call.args) > at else next((k.value for k in call.keywords if k.arg == 'mode'), None)
        return m.value if isinstance(m, ast.Constant) and isinstance(m.value, str) else 'r' if m is None else 'w'

    def look(call):
        f = call.func.attr if isinstance(call.func, ast.Attribute) else getattr(call.func, 'id', '')
        owner = call.func.value if isinstance(call.func, ast.Attribute) else None
        root = getattr(owner, 'id', '')
        if f == 'open' and (owner is None or root in ('io', 'codecs', 'os')):
            if call.args and set(mode(call, 1)) & set('wax+'):
                out.append(value(call.args[0]))
        elif f == 'open' and owner is not None:
            if set(mode(call, 0)) & set('wax+'):
                out.append(value(owner))
        elif f in ('write_text', 'write_bytes', 'touch', 'unlink', 'rmdir', 'mkdir') and root != 'os':
            out.append(value(owner))
        elif root == 'os' and f in ('remove', 'unlink', 'rmdir', 'mkdir', 'makedirs', 'truncate', 'chmod') or root == 'shutil' and f == 'rmtree':
            out.append(value(call.args[0]) if call.args else None)
        elif root == 'os' and f in ('rename', 'replace') or root == 'shutil' and f == 'move':
            out.extend(value(a) for a in call.args[:2])
        elif root == 'shutil' and f.startswith('copy') or root == 'os' and f in ('symlink', 'link'):
            out.append(value(call.args[1]) if len(call.args) > 1 else None)
        elif f in ('rename', 'replace') and owner is not None and len(call.args) == 1:      # Path.replace; a text's replace has two
            out.extend((value(owner), value(call.args[0])))

    def visit(n):
        if isinstance(n, ast.Assign) and len(n.targets) == 1 and isinstance(n.targets[0], ast.Name):
            visit(n.value)
            known[n.targets[0].id] = value(n.value)
            return
        if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Tuple) and isinstance(n.value, ast.Tuple):
            for t, v in zip(n.targets[0].elts, n.value.elts):
                if isinstance(t, ast.Name):
                    known[t.id] = value(v)
        if isinstance(n, ast.For) and isinstance(n.target, ast.Name) and isinstance(n.iter, (ast.List, ast.Tuple)):
            for v in n.iter.elts:
                known[n.target.id] = value(v)
                for c in n.body:
                    visit(c)
            return
        if isinstance(n, ast.Call):
            look(n)
        for c in ast.iter_child_nodes(n):
            visit(c)

    visit(tree)
    return out


def script_writes(text, given, env):
    """The same for Node, Perl and Ruby code, and Python that does not parse, read by pattern."""
    known = dict(re.findall(r"""(?:^|[\s;(])\$?([A-Za-z_]\w*)\s*=\s*["'`]([^"'`\n]*)["'`]""", text))
    out = []

    def value(s):
        s = s.strip()
        m = re.match(r"""\A["'`]([^"'`]*)["'`]\Z""", s)
        if m:
            return m.group(1)
        m = re.match(r'\Aprocess\.argv\[(\d+)\]\Z', s)
        if m:
            i = int(m.group(1)) - 1
            return str(given[i]) if 0 <= i < len(given) else None
        m = re.match(r'\Aprocess\.env\.(\w+)\Z', s)
        return env.get(m.group(1)) if m else known.get(s.lstrip('$'))
    arg = r"""\(\s*(["'`][^"'`]*["'`]|[$\w.\[\]]+)"""
    for m in re.finditer(r'\b(?:writeFile|appendFile|unlink|rm|rmdir|mkdir|truncate|createWriteStream)(?:Sync)?\s*' + arg, text):
        out.append(value(m.group(1)))
    for m in re.finditer(r"""\b(?:copyFile|rename|cp)(?:Sync)?\s*\(\s*[^,()]+,\s*(["'`][^"'`]*["'`]|[$\w.\[\]]+)""", text):
        out.append(value(m.group(1)))
    for m in re.finditer(r"""\b(?:File\.write|IO\.write|File\.delete)\s*""" + arg, text):
        out.append(value(m.group(1)))
    for m in re.finditer(r"""\bopen\s*\(?\s*(?:my\s+)?[$\w]+\s*,\s*["']\+?>{1,2}[^"']*["']\s*,\s*(["'][^"']*["']|\$\w+)""", text):
        out.append(value(m.group(1)))
    for m in re.finditer(r"""\bopen\s*""" + arg + r"""\s*,\s*["'][rb]*[wax]""", text):
        out.append(value(m.group(1)))
    return out


# ------------------------------------------------------------------ the hook

def refused(event, home=None, windows=None):
    """True when the tool call in EVENT changes a file in an installed Moxley folder."""
    tool, given = event.get('tool_name'), event.get('tool_input') or {}
    paths = Paths(home or os.path.expanduser('~'), os.name == 'nt' if windows is None else windows)
    cwd = event.get('cwd') or None
    if tool in ('Edit', 'Write', 'NotebookEdit'):
        path = given.get('file_path') or given.get('notebook_path')
        return isinstance(path, str) and paths.installed(path, cwd)
    if tool not in ('Bash', 'PowerShell') or not isinstance(given.get('command'), str):
        return False
    try:
        (Walk(paths, cwd) if tool == 'Bash' else power_walk(paths, cwd)).run(given['command'])
    except Found:
        return True
    return False


def main():
    warnings.simplefilter('ignore')      # Python's notes on the code it reads here
    try:
        event = json.loads(sys.stdin.buffer.read().decode('utf-8', 'replace'))
        if refused(event):
            print(json.dumps({'hookSpecificOutput': {'hookEventName': 'PreToolUse', 'permissionDecision': 'deny',
                                                     'permissionDecisionReason': REASON}}))
    except Exception:        # never stand in the way of work this cannot read
        pass
    return 0


if __name__ == '__main__':
    sys.exit(main())
