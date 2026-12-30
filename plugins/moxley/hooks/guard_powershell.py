"""guard_powershell.py: reads a PowerShell command for guard_files.py, which says what is stopped and why.

On Windows Claude sends its commands to PowerShell first, and PowerShell has its own grammar, so it gets
its own reader. This one follows variables, Join-Path, Set-Location, pipes with $_, foreach, here-strings,
[IO.File] calls, cmd /c and Invoke-Expression. A program that is no cmdlet (python, node, git, sed, bash)
goes to the reader in guard_files.py. Loaded only when a PowerShell command names a plugins folder.
"""
import re

from guard_files import DEEP, UNKNOWN, Found, Walk

PATHS = ('path', 'literalpath', 'lp', 'pspath', 'filepath')
SWITCHES = ('r', 'force', 'recurse', 'nonewline', 'append', 'confirm', 'whatif', 'passthru', 'verbose', 'noclobber', 'asbytestream',
            'notypeinformation', 'container', 'usebasicparsing', 'debug', 'directory', 'file', 'hidden', 'raw', 'name', 'leaf',
            'parent', 'resolve', 'noprofile', 'noninteractive', 'nologo', 'unique', 'descending')
WRITES = {'set-content', 'sc', 'add-content', 'ac', 'clear-content', 'clc', 'out-file', 'new-item', 'ni', 'mkdir', 'md', 'remove-item',
          'ri', 'rm', 'del', 'erase', 'rd', 'rmdir', 'rename-item', 'ren', 'rni', 'tee-object', 'tee', 'export-csv', 'epcsv',
          'export-clixml', 'set-itemproperty', 'sp', 'set-acl', 'touch'}
TAKES_PIPED = {'remove-item', 'ri', 'rm', 'del', 'erase', 'rd', 'rmdir', 'rename-item', 'ren', 'rni', 'move-item', 'mv', 'move', 'mi',
               'set-itemproperty', 'sp', 'clear-content', 'clc'}
COPIES = {'copy-item', 'cp', 'copy', 'cpi', 'expand-archive', 'compress-archive', 'robocopy', 'xcopy'}
MOVES = {'move-item', 'mv', 'move', 'mi'}
LISTS = {'get-childitem', 'gci', 'ls', 'dir', 'get-item', 'gi', 'resolve-path', 'rvpa', 'convert-path', 'cvpa'}
PASSES = {'where-object', 'where', '?', 'sort-object', 'sort', 'select-object', 'select'}
KEYWORDS = {'if', 'elseif', 'else', 'while', 'for', 'switch', 'try', 'catch', 'finally', 'return', 'do', 'until', 'begin', 'process',
            'end', 'throw', 'exit', 'function', 'param'}
TWO_PLACES = {'move', 'replace'}
FILE_CALLS = re.compile(r'\A(?:writeall\w+|appendall\w+|create\w*|appendtext|openwrite|delete|set\w+)\Z')


def close_at(t, i):
    """The index just past the bracket that closes the one at I, minding quotes and here-strings."""
    pairs, depth = {'(': ')', '{': '}', '[': ']'}, []
    while i < len(t):
        c = t[i]
        if c == '`':
            i += 1
        elif c == '@' and t[i + 1:i + 2] in ('"', "'"):
            i = here_string(t, i)[1] - 1
        elif c in '"\'':
            i = quote_end(t, i) - 1
        elif c in pairs:
            depth.append(pairs[c])
        elif depth and c == depth[-1]:
            depth.pop()
            if not depth:
                return i + 1
        i += 1
    return len(t)


def quote_end(t, i):
    q, i = t[i], i + 1
    while i < len(t):
        if t[i] == '`' and q == '"':
            i += 1
        elif t[i] == q:
            if t[i + 1:i + 2] != q:
                return i + 1
            i += 1
        i += 1
    return len(t)


def here_string(t, i):
    """(text, index past it) of the here-string at I."""
    q = t[i + 1]
    m = re.compile(r'@%s[ \t]*\r?\n(.*?)\r?\n%s@' % (q, q), re.S).match(t, i)
    if m:
        return m.group(1), m.end()
    return '', len(t)


class Token:
    """One word: TEXT with its quotes gone and its known variables filled in. BARE: written without quotes or a
    variable. EXPR: a value and not a command's name. BLOCK: the code between { and }. JOINED: a comma before it."""

    def __init__(self, text, bare=False, expr=False, block=False):
        self.text, self.bare, self.expr, self.block, self.joined = text, bare, expr, block, False


class PowerWalk(Walk):
    def __init__(self, paths, cwd, vars_=None, depth=0):
        Walk.__init__(self, paths, cwd, {}, depth)
        self.vars = vars_ if vars_ is not None else {'home': paths.home, 'env:userprofile': paths.home, 'env:home': paths.home}
        self.back = []

    def hit(self, path):
        return self.paths.installed(path.replace('\\', '/') if path else path, self.cwd)

    def nested(self, code):
        """What CODE gives, as far as it can be told. A write in it counts."""
        if self.depth >= DEEP:
            return UNKNOWN
        w = PowerWalk(self.paths, self.cwd, self.vars, self.depth + 1)
        got = w.run(code)
        self.cwd = w.cwd
        return got

    # -------------------------------------------------------------- words

    def variable(self, t, i):
        """(value, index past it) of the $... at I."""
        if t.startswith('$(', i):
            end = close_at(t, i + 1)
            return self.nested(t[i + 2:end - 1]), end
        m = re.compile(r'\$\{([^}]*)\}|\$((?:env|script|global|local):\w+|\w+|\?|\$)').match(t, i)
        if not m:
            return '$', i + 1
        name = re.sub(r'\A(?:script|global|local):', '', (m.group(1) or m.group(2) or '').lower())
        if name == 'pwd':
            return self.cwd or UNKNOWN, m.end()
        return self.vars.get(name, UNKNOWN), m.end()

    def in_quotes(self, s):
        """The text of a double-quoted string or here-string S."""
        out, i = '', 0
        while i < len(s):
            if s[i] == '`':
                out += {'n': '\n', 't': '\t', 'r': '\r'}.get(s[i + 1:i + 2], s[i + 1:i + 2])
                i += 2
            elif s[i] == '$':
                v, i = self.variable(s, i)
                out += v
            else:
                out += s[i]
                i += 2 if s.startswith('""', i) else 1
        return out

    def members(self, t, i, value):
        """(value, index) after the .Name, .Name(...) and [0] that follow a value."""
        while True:
            m = re.compile(r'\.(\w+)(\()?').match(t, i)
            if m:
                name, i, given = m.group(1).lower(), m.end(), []
                if m.group(2):
                    end = close_at(t, i - 1)
                    given, i = self.given(t[i:end - 1]), end
                    if name in ('delete', 'moveto'):
                        self.check(value)
                    if name in ('moveto', 'copyto') and given:
                        self.check(given[0])
                if name in ('directoryname', 'directory', 'parent'):
                    whole = self.paths.whole(value, self.cwd)
                    value = self.paths.mod.dirname(whole) if whole else UNKNOWN
                elif name not in ('fullname', 'path', 'providerpath', 'pspath', 'tostring', 'trim', 'trimend', 'source', 'target'):
                    value = UNKNOWN
            elif t.startswith('[', i):
                i = close_at(t, i)
            else:
                return value, i

    def given(self, s):
        """The values between the brackets of a call, one for each argument."""
        out, start, i = [], 0, 0
        while i <= len(s):
            if i == len(s) or s[i] == ',':
                out.append(self.nested(s[start:i]) if s[start:i].strip() else '')
                start = i = i + 1
            elif s[i] in '([{':
                i = close_at(s, i)
            elif s[i] == '@' and s[i + 1:i + 2] in ('"', "'"):
                i = here_string(s, i)[1]
            elif s[i] in '"\'':
                i = quote_end(s, i)
            else:
                i += 2 if s[i] == '`' else 1
        return out

    def dotnet(self, t, i):
        """(value, index) of a [Type] at I, with the ::Name(...) after it."""
        end = close_at(t, i)
        kind = t[i + 1:end - 1].lower().split('.')[-1]
        m = re.compile(r'::(\w+)(\()?').match(t, end)
        if not m:
            return '', end                       # a cast, as in [string]$x
        name, end, given = m.group(1).lower(), m.end(), []
        if m.group(2):
            stop = close_at(t, end - 1)
            given, end = self.given(t[end:stop - 1]), stop
        if kind == 'path' and name == 'combine':
            return self.joined(given), end
        if kind == 'path' and name == 'getfullpath' and given:
            return given[0], end
        if kind in ('file', 'directory', 'streamwriter') and given:
            if name in TWO_PLACES:
                for g in given[:2]:
                    self.check(g)
            elif name == 'copy':
                self.check(given[1] if len(given) > 1 else None)
            elif kind == 'streamwriter' or FILE_CALLS.match(name):
                self.check(given[0])
        return UNKNOWN, end

    @staticmethod
    def joined(parts):
        if not parts or not parts[0] or parts[0].startswith(UNKNOWN):
            return UNKNOWN
        return '/'.join([parts[0].rstrip('/\\')] + [p.strip('/\\') for p in parts[1:]])

    def word(self, t, i):
        """(Token, index) of the word at I."""
        out, bare, expr, start = '', True, t[i] in '$"\'([@', i
        while i < len(t) and t[i] not in ' \t\r\n;|&,)}<>':
            c = t[i]
            if c == '@' and t[i + 1:i + 2] in ('"', "'"):
                text, end = here_string(t, i)
                out += self.in_quotes(text) if t[i + 1] == '"' else text
                bare, i = False, end
            elif c == '@' and t[i + 1:i + 2] in ('(', '{') and i == start:
                end = close_at(t, i + 1)
                out, i = (self.nested(t[i + 2:end - 1]) if t[i + 1] == '(' else UNKNOWN), end
                bare = False
            elif c == "'":
                end = quote_end(t, i)
                out += t[i + 1:end - 1].replace("''", "'")
                bare, i = False, end
            elif c == '"':
                end = quote_end(t, i)
                out += self.in_quotes(t[i + 1:end - 1])
                bare, i = False, end
            elif c == '$':
                v, i = self.variable(t, i)
                v, i = self.members(t, i, v)
                out += v
                bare = False
            elif c == '(':
                end = close_at(t, i)
                v, i = self.members(t, end, self.nested(t[i + 1:end - 1]))
                out += v
                bare = False
            elif c == '[' and i == start:
                v, i = self.dotnet(t, i)
                out += v
                bare = False
            elif c == '{':
                break
            elif c == '`':
                out += t[i + 1:i + 2].replace('\n', '')
                i += 2
            else:
                out += c
                i += 1
        return Token(out, bare, expr), max(i, start + 1)

    # -------------------------------------------------------------- statements

    def run(self, t):
        """Goes through T and returns what its last pipeline gives."""
        if self.depth > DEEP:
            return UNKNOWN
        i, words, comma, called, piped, pipe, last, target = 0, [], False, False, None, False, UNKNOWN, None
        while True:
            while i < len(t) and (t[i] in ' \t\r' or t.startswith('`\n', i) or t.startswith('`\r\n', i)):
                i += 1 if t[i] != '`' else 2
            c = t[i:i + 1]
            if c == '#' or t.startswith('<#', i):
                end = t.find('\n' if c == '#' else '#>', i)
                i = len(t) if end < 0 else end + (0 if c == '#' else 2)
                continue
            if not words and not called:
                m = re.compile(r'(?:\[[\w.\[\]]+\]\s*)?\$((?:(?:script|global|local|env):)?\w+)\s*(\+?)=(?!=)\s*').match(t, i)
                if m:
                    target, i = re.sub(r'\A(?:script|global|local):', '', m.group(1).lower()), m.end()
                    continue
            m = re.compile(r'(?:\d|\*)?>>?\s*(&\d)?').match(t, i)
            if m:
                i = m.end()
                if not m.group(1) and i < len(t):
                    tok, i = self.word(t, i)
                    self.check(tok.text)
                continue
            if c and c not in '\n;|&)}':
                if c == ',':
                    comma, i = True, i + 1
                    while t[i:i + 1] in (' ', '\n', '\r', '\t'):
                        i += 1
                    continue
                if c == '{':
                    end = close_at(t, i)
                    tok, i = Token(t[i + 1:end - 1], block=True), end
                elif c == '(' and words and words[-1].bare and words[-1].text.lower() == 'foreach':
                    end = close_at(t, i)
                    m = re.match(r'\s*\$(\w+)\s+in\s+(.*)\Z', t[i + 1:end - 1], re.S | re.I)
                    if m:
                        self.vars[m.group(1).lower()] = self.nested(m.group(2))
                    words, i = [], end
                    continue
                else:
                    tok, i = self.word(t, i)
                tok.joined, comma = comma, False
                words.append(tok)
                continue
            # the end of one command
            if c == '\n' and pipe and not words:
                i += 1
                continue
            if c == '&' and not words and not t.startswith('&&', i):
                called, i = True, i + 1
                continue
            if words:
                last = self.one(words, piped, called)
            is_pipe = c == '|' and not t.startswith('||', i)
            piped, pipe = (last, True) if is_pipe else (None, False)
            if target is not None and not is_pipe:
                self.vars[target], target = last, None
            words, called = [], False
            if not c:
                return last
            i += 2 if t[i:i + 2] in ('&&', '||') else 1

    def one(self, words, piped, called):
        """One command or value. Returns what it gives to the next one."""
        while words and words[0].bare and not called and words[0].text.lower() in KEYWORDS:
            words = words[1:]
        if not words:
            return UNKNOWN
        if words[0].block or words[0].expr and not called:
            got = UNKNOWN
            for w in words:
                if w.block:
                    got = self.nested(w.text)
            if words[0].block:
                return got
            if all(w.bare and w.text == '+' for w in words[1::2]) and len(words) % 2:
                return ''.join(w.text for w in words[::2])
            return UNKNOWN
        name = re.split(r'[\\/]', words[0].text)[-1].lower()
        name = name[:-4] if name.endswith('.exe') else name
        args, blocks = [w for w in words[1:] if not w.block], [w for w in words[1:] if w.block]
        if name in ('%', 'foreach-object', 'foreach') or name in PASSES or blocks:
            saved = self.vars.get('_')
            self.vars['_'] = piped if piped is not None else UNKNOWN
            got = UNKNOWN
            for b in blocks:
                got = self.nested(b.text)
            self.vars['_'] = saved if saved is not None else UNKNOWN
            if name in PASSES:
                return piped or UNKNOWN
            if name in ('%', 'foreach-object', 'foreach'):
                return got if blocks else piped or UNKNOWN
        return self.cmdlet(name, words[0].text, args, piped)

    def cmdlet(self, name, full, args, piped):
        named, plain, key = {}, [], None
        for a in args:
            m = re.match(r'\A-([A-Za-z]\w*)(:(.*))?\Z', a.text, re.S) if a.bare or a.text[:1] == '-' and not a.expr else None
            if m and not a.joined:
                key, short = None, m.group(1).lower()
                known = next((p for p in PATHS + ('destination', 'destinationpath', 'outfile', 'childpath', 'command') if p.startswith(short)), None)
                if short in SWITCHES or known is None and len(short) > 1 and any(s.startswith(short) for s in SWITCHES):
                    named[short] = []
                elif m.group(2):
                    named.setdefault(known or short, []).append(m.group(3))
                else:
                    key = known or short
                    named.setdefault(key, [])
            elif key and (not named[key] or a.joined):
                named[key].append(a.text)
            else:
                key = None
                if a.joined and plain:
                    plain[-1].append(a.text)
                else:
                    plain.append([a.text])
        here = [v for p in PATHS for v in named.get(p, [])]
        first = here or (plain[0] if plain else [])
        rest = plain if here else plain[1:]

        if name in WRITES:
            for p in first:
                self.check(p)
                for n in named.get('name', []) + (rest[0] if rest and 'name' in named else []):
                    self.check(self.joined([p, n]))
        if name in TAKES_PIPED and not first and piped:
            self.check(piped)
        if name in COPIES or name in MOVES:
            for p in first if name in MOVES else []:
                self.check(p)
            to = named.get('destination', []) + named.get('destinationpath', []) or (rest[0] if rest else [])
            for p in to:
                self.check(p)
            if name == 'expand-archive' and not to:
                self.check('.')
        if name in WRITES or name in COPIES or name in MOVES:
            return UNKNOWN
        if 'outfile' in named and name in ('invoke-webrequest', 'iwr', 'invoke-restmethod', 'irm', 'curl', 'wget'):
            for p in named['outfile']:
                self.check(p)
        elif name in ('set-location', 'sl', 'cd', 'chdir', 'push-location', 'pushd'):
            if name.startswith('push'):
                self.back.append(self.cwd)
            to = first[0] if first else self.paths.home
            self.cwd = self.paths.whole(to.replace('\\', '/'), self.cwd) if to != '-' else None
        elif name in ('pop-location', 'popd'):
            self.cwd = self.back.pop() if self.back else None
        elif name in LISTS:
            return UNKNOWN if 'name' in named else first[0] if first else piped or self.cwd or UNKNOWN
        elif name == 'join-path':
            return self.joined(first[:1] + named.get('childpath', []) + [v for p in rest for v in p])
        elif name == 'split-path':
            whole = self.paths.whole((first[0] if first else piped or '').replace('\\', '/'), self.cwd)
            return self.paths.mod.dirname(whole) if whole and 'leaf' not in named else UNKNOWN
        elif name in ('get-location', 'gl', 'pwd'):
            return self.cwd or UNKNOWN
        elif name in ('write-output', 'echo', 'write'):
            return plain[0][0] if plain else UNKNOWN
        elif name in ('invoke-expression', 'iex'):
            return self.nested(named.get('command', [''])[0] if 'command' in named else plain[0][0] if plain else piped or '')
        elif name == 'new-object' and plain and plain[0][0].lower().split('.')[-1] == 'streamwriter' and rest:
            self.check(rest[0][0])
        elif name == 'cmd':
            code = ' '.join(a.text for a in args)
            code = re.sub(r'(?i)\A(?:/[a-z:]+\s+)*', '', code)
            self.nested(re.sub(r'(?i)%(?:userprofile|homedrive%%homepath)%', lambda m: self.paths.home, code).replace('&&', ';'))
        else:
            self.command([full] + [a.text for a in args], piped)
        return UNKNOWN
