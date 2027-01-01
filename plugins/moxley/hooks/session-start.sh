#!/usr/bin/env bash
# Moxley SessionStart hook (Claude Code and Codex).
#
# Prints one JSON line whose additionalContext is a short status header plus the
# rules digest (rules/digest.md). The business folder comes from the plugin
# option "Your business folder" when it is set, otherwise from the pointer file
# ~/.merlin/instance.json, which moxley:setup writes when the user chooses a folder
# in chat. A desktop-app install often cannot set the option at all, so the
# pointer is the normal source there.
#
#   - option set, folder exists and is writable: write the pointer when it is
#     missing or names a different folder; leave it byte for byte when it matches.
#   - folder missing, not a folder, or not writable: leave the pointer alone and
#     report read-only with the reason.
#   - option unset: never write; use the folder the pointer names, if any. With
#     no pointer either, no folder is chosen yet: that is not read-only, and the
#     status tells the user to run /moxley:setup.
#
# Only the hook may read plugin variables; skills and their scripts never get them.
# Honours a HOME override. Needs bash only: no python3, no node. One step uses Python when it is
# there, and is left for the next start when it is not: moving old settings copies (below).

set -u

# --- Which core speaks. Two cores can sit on one computer while the product changes its name: the old
# one and the new one. Only one may print this note, run the home and write in ~/.merlin. The old core
# never goes quiet. The new one is quiet while the old one is installed and switched on for this folder,
# or sits in a watched folder (CLAUDE_CODE_PLUGIN_DIRS). When Claude's list of installed plugins is there
# but cannot be read, the new core prints its note and writes nothing shared: two notes are better than
# none. A list that is not there names no old core.
#
# home-start.sh reads this file for these functions, and stops at the line marked below. The same rule is
# in lib/which_core.py and in the connect plugin. One table of cases holds the copies together
# (build/tests/merlin-home/which-core-cases.json): a change here is a change there too.
# Bash builtins only, and no program is started: it runs before every hook, also with no Python.
#
# The two names, in a form the rename script leaves alone: both cores have to know both.
NEW_CORE="moxley"
OLD_CORE="merlin"
OLD_WORD="Mer""lin"

TEXT=""
slurp() { # $1 file: its text goes into TEXT. False when it is not there or cannot be read.
  TEXT=""
  [ -f "$1" ] && [ -r "$1" ] || return 1
  IFS= read -r -d '' TEXT 2>/dev/null < "$1" || true
  TEXT=${TEXT#$'\xef\xbb\xbf'}
  return 0
}

CORE=""        # this plugin's own name, from its manifest. The source folder has none: that is the old core.
SPEAKS="yes"   # yes, no (quiet), or unsure (prints, writes nothing shared)
OLD_HERE=""    # set when the old core is installed or watched, switched on or not
OLD_SYNCED=""  # set when a claude.ai account's copy of it is on record, which does not say that it loads
which_core() { # $1 this plugin's folder, $2 the event JSON ("" for a command)
  local LC_ALL=C project on for_user t d dirs src found rest entry local_set="" project_set="" user_set="" s='[[:space:]]*' sep=":"
  local name_re="\"name\"$s:$s\"([^\"]*)\"" cwd_re="\"cwd\"$s:$s\"(([^\"\\]|\\\\.)*)\"" list_re="^$s\\{.*\"plugins\"$s:$s\\{.*\\}$s\$"
  local dirs_re="\"CLAUDE_CODE_PLUGIN_DIRS\"$s:$s\"(([^\"\\]|\\\\.)*)\"" old_re="\"$OLD_CORE@(praxis-[^\"]*)\"$s:$s\\[$s\\{"
  local part="[^\"{}]|\"([^\"\\]|\\\\.)*\""; local copy_re="^($part|\\{($part)*\\})*\\}" next_re="^$s,$s\\{" path_re="\"installPath\"$s:$s\"(([^\"\\]|\\\\.)*)\""
  local scope_re="\"scope\"$s:$s\"(user|managed)\"" synced_re="\"name\"$s:$s\"$OLD_CORE\""
  CORE=""; SPEAKS="yes"; OLD_HERE=""; OLD_SYNCED=""
  slurp "$1/.claude-plugin/plugin.json" && [[ $TEXT =~ $name_re ]] && CORE=${BASH_REMATCH[1]}
  [ "$CORE" = "$NEW_CORE" ] || return 0

  project=${CLAUDE_PROJECT_DIR:-}
  if [ -z "$project" ] && [[ $2 =~ $cwd_re ]]; then project=${BASH_REMATCH[1]//\\\\/\\}; fi
  [ -n "$project" ] || project=${PWD:-}
  slurp "$project/.claude/settings.local.json" && local_set=$TEXT
  slurp "$project/.claude/settings.json" && project_set=$TEXT
  slurp "$HOME/.claude/settings.json" && user_set=$TEXT

  # A watched folder is a plugin folder itself. Claude loads it over any installed copy.
  case "${OSTYPE:-}" in msys*|cygwin*|win32*|mingw*) sep=";" ;; esac
  dirs=${CLAUDE_CODE_PLUGIN_DIRS:-}
  for t in "$local_set" "$project_set" "$user_set"; do
    [[ $t =~ $dirs_re ]] && dirs="$dirs$sep${BASH_REMATCH[1]//\\\\/\\}"
  done
  while [ -n "$dirs" ]; do
    d=${dirs%%"$sep"*}
    case "$dirs" in *"$sep"*) dirs=${dirs#*"$sep"} ;; *) dirs="" ;; esac
    if [ -n "$d" ] && slurp "$d/.claude-plugin/plugin.json" && [[ $TEXT =~ $name_re ]] && [ "${BASH_REMATCH[1]}" = "$OLD_CORE" ]; then
      OLD_HERE=1; SPEAKS="no"
    fi
  done

  # Claude's own list: each source the old core is installed from, and whether that one is on here. The
  # nearest settings file that names it decides, and with no line at all an install for the user is on.
  # A copy whose folder is gone does not load, so it does not count. One that names no folder does.
  if [ -e "$HOME/.claude/plugins/installed_plugins.json" ]; then
    if slurp "$HOME/.claude/plugins/installed_plugins.json" && [[ $TEXT =~ $list_re ]]; then
      rest=$TEXT
      while [[ $rest =~ $old_re ]]; do
        found=${BASH_REMATCH[0]}; src=${BASH_REMATCH[1]}
        rest=${rest#*"$found"}
        found=""; for_user=""
        while [[ $rest =~ $copy_re ]]; do      # one copy at a time
          entry=${BASH_REMATCH[0]}; rest=${rest#"$entry"}; d=""
          [[ $entry =~ $path_re ]] && d=${BASH_REMATCH[1]//\\\\/\\}
          if [ -z "$d" ] || [ -f "$d/.claude-plugin/plugin.json" ]; then
            found=1
            if [[ $entry =~ $scope_re ]] || [[ $entry != *'"scope"'* ]]; then for_user=1; fi
          fi
          [[ $rest =~ $next_re ]] || break
          rest=${rest#"${BASH_REMATCH[0]}"}
        done
        [ -n "$found" ] || continue
        OLD_HERE=1; on=""
        for t in "$local_set" "$project_set" "$user_set"; do
          if [[ $t =~ \"$OLD_CORE@$src\"$s:$s(true|false) ]]; then on=${BASH_REMATCH[1]}; break; fi
        done
        [ -z "$on" ] && [ -n "$for_user" ] && on="true"
        [ "$on" = "true" ] && SPEAKS="no"
      done
    elif [ "$SPEAKS" = "yes" ]; then
      SPEAKS="unsure"
    fi
  fi
  for d in "$HOME"/.claude/plugins/synced/*/manifest.json; do
    slurp "$d" && [[ $TEXT =~ $synced_re ]] && OLD_SYNCED=1
  done
  # In Codex, Claude's list says nothing about which core Codex runs.
  case "$1" in "$HOME"/.codex/*) [ "$SPEAKS" = "no" ] && SPEAKS="unsure" ;; esac
  return 0
}

# The new core's proof that it loaded, or that its rules skill answered, in one chat. The old core reads it
# before it says that it may be removed. Written only while an old core is on this computer, and also by a
# quiet new core: until the old one is gone it is always quiet, and the file is its own, not a shared one.
prove() { # $1 loaded or answered, $2 the chat's session id
  local id=$2 file="$HOME/.merlin/moxley-proof"
  case "$id" in ""|*[!A-Za-z0-9_-]*) return 0 ;; esac
  [ "$SPEAKS" != "unsure" ] && [ -n "$OLD_HERE$OLD_SYNCED" ] && mkdir -p "$HOME/.merlin" 2>/dev/null || return 0
  if slurp "$file" && [ "${#TEXT}" -gt 4000 ]; then printf '%s' "${TEXT: -2000}" 2>/dev/null > "$file"; fi
  { printf '%s %s %s\n' "$1" "$id" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$file"; } 2>/dev/null
  return 0
}

# home-start.sh wants only what stands above.
[ "${BASH_SOURCE[0]}" = "$0" ] || return 0

# From here on a step that only handles text is done by the shell itself and leaves its result in REPLY. On
# Windows every $(...) and every small program (sed, tr, cat) is a new process, and dozens of them took this
# script 4 to 13 seconds on a small computer (2027-01-01), until a chat started without the rules. So: no
# $(...) and no program on the way every start takes. A test counts the programs.
START_DIR=${PWD:-}
REPLY=""
canon() { # $1 a folder: its real path, or nothing. This script stays where it is.
  REPLY=""
  cd -P -- "$1" >/dev/null 2>&1 || return 1
  REPLY=$PWD
  cd -- "$START_DIR" >/dev/null 2>&1
  return 0
}

OWN=${0%/*}
[ "$OWN" = "$0" ] && OWN="."
if cd -- "$OWN/.." >/dev/null 2>&1; then OWN=$PWD; cd -- "$START_DIR" >/dev/null 2>&1; fi
# Two commands for the skills. "which": the one line a quiet core answers with, else nothing.
# "answered": the rules skill ran in this chat.
case "${1:-}" in
  which) which_core "$OWN" ""; [ "$SPEAKS" = "no" ] && echo "$OLD_WORD still runs this computer."; exit 0 ;;
  answered) which_core "$OWN" ""; [ "$CORE" = "$NEW_CORE" ] && prove answered "${CLAUDE_CODE_SESSION_ID:-}"; exit 0 ;;
esac

ROOT="${CLAUDE_PLUGIN_ROOT:-${PLUGIN_ROOT:-}}"
if [ -z "$ROOT" ]; then
  ROOT=$OWN
fi
OPTION="${CLAUDE_PLUGIN_OPTION_DATA_DIR:-}"
POINTER_DIR="${HOME}/.merlin"
POINTER="${POINTER_DIR}/instance.json"
BUILD_MARKER='<!-- Generated by the plugin build.'

# Read the event JSON up to its end, so the caller never blocks on a full pipe, but for two
# seconds at most, so a caller that never closes the pipe never holds the hook up. Only its "cwd"
# and "source" are used, for the open-on line: which folder the session was opened on. With no input, no cwd in
# it, or a read that ran out of time, $PWD stands in; with neither, that line is left out.
INPUT=""
if [ ! -t 0 ]; then IFS= read -r -d '' -t 2 INPUT 2>/dev/null || true; fi

# Before anything else: is this the core that speaks?
which_core "$OWN" "$INPUT"
if [ "$CORE" = "$NEW_CORE" ]; then
  SESSION_RE='"session_id"[[:space:]]*:[[:space:]]*"([^"]*)"'
  [[ $INPUT =~ $SESSION_RE ]] && prove loaded "${BASH_REMATCH[1]}"
  [ "$SPEAKS" = "no" ] && exit 0
fi

json_escape() {
  local s=$1
  s=${s//\\/\\\\}
  s=${s//\"/\\\"}
  s=${s//$'\n'/\\n}
  s=${s//$'\r'/\\r}
  s=${s//$'\t'/\\t}
  REPLY=$s
}

json_unescape() {
  local s=$1
  s=${s//\\\"/\"}
  s=${s//\\\//\/}
  s=${s//\\\\/\\}
  REPLY=$s
}

expand_home() {
  case "$1" in
    "~") REPLY=$HOME ;;
    "~/"*) REPLY="$HOME/${1#\~/}" ;;
    *) REPLY=$1 ;;
  esac
}

trim() { # strips leading and trailing whitespace
  local s=$1
  s=${s#"${s%%[![:space:]]*}"}
  s=${s%"${s##*[![:space:]]}"}
  REPLY=$s
}

# A Windows path (G:\My Drive\Acme or G:/My Drive/Acme) becomes the form bash on Windows
# reads (/g/My Drive/Acme): through cygpath when Git Bash has it, by hand otherwise. Any other
# value comes back as it was.
to_posix() {
  local p=$1 d rest
  case "$p" in
    [A-Za-z]:[\\/]*|[A-Za-z]:)
      if command -v cygpath >/dev/null 2>&1 && REPLY=$(cygpath -u "$p" 2>/dev/null); then return 0; fi
      d=$(printf '%s' "${p%%:*}" | tr 'A-Z' 'a-z')
      rest=${p#?:}
      rest=${rest//\\//}
      REPLY="/$d$rest" ;;
    *) REPLY=$p ;;
  esac
}

# The pointer is read by Python too, which on Windows needs G:/My Drive, not /g/My Drive. With no
# cygpath (Mac, Linux) the path is written as it is.
to_native() {
  if command -v cygpath >/dev/null 2>&1 && REPLY=$(cygpath -m "$1" 2>/dev/null); then return 0; fi
  REPLY=$1
}

# On a Mac, /usr/bin/python3 is there even when nothing is installed. It stands in for Apple's
# developer tools, and running it without those tools opens Apple's install window. So a program in
# /usr/bin is looked up in the tools folder first, and never run to find out. `xcode-select -p` only
# prints that folder and opens nothing. The same check as stand_in in skills/setup/scripts/setup.sh;
# this copy sits in both start-up hooks and a test holds the two the same. It starts no program
# unless the name leads to /usr/bin on a Mac.
stand_in() { # $1: a program name. True when the name leads only to Apple's stand-in.
  local p tools
  case "${OSTYPE:-}" in darwin*) ;; *) return 1 ;; esac
  p=$(command -v "$1" 2>/dev/null)
  case "$p" in /usr/bin/*) ;; *) return 1 ;; esac
  tools=$(xcode-select -p 2>/dev/null) || return 0
  [ -n "$tools" ] && [ -x "$tools/usr/bin/$1" ] && return 1
  return 0
}

json_field() { # $1 JSON text, $2 key: that key's string value, or nothing. The last one counts.
  # Reads pretty-printed and one-line JSON alike: a hand-written or compact pointer
  # must never read as "no folder".
  local LC_ALL=C val re='^[[:space:]]*:[[:space:]]*"(([^"\]|\\.)*)"' rest=$1 key="\"$2\""
  REPLY=""
  while :; do      # from the last place the key stands to the first
    case "$rest" in *"$key"*) ;; *) return 0 ;; esac
    val=${rest##*"$key"}
    if [[ $val =~ $re ]]; then val=${BASH_REMATCH[1]}; break; fi
    rest=${rest%"$key"*}
  done
  case "$val" in
    *'\u'*)
      # A \uXXXX escape (another tool's JSON writer): decode it with python3 when it is
      # there; without python3 the value is used as written.
      if command -v python3 >/dev/null 2>&1 && ! stand_in python3; then
        local dec
        if dec=$(python3 -c 'import json,sys; sys.stdout.write(json.loads("\"" + sys.argv[1] + "\""))' "$val" 2>/dev/null); then
          REPLY=$dec; return 0
        fi
      fi ;;
  esac
  json_unescape "$val"
}

pointer_value() { # $1 key: the string value from the pointer, or nothing
  REPLY=""
  slurp "$POINTER" || return 0
  json_field "$TEXT" "$1"
}

# The HQ rule: where Moxley's own files sit for a folder. The same rule is written in setup.py
# and in the task engine's tasklists.py; the plugin's tests hold the three together with one
# fixture matrix, so a change here is a change in both of them.
#   1  the folder is an HQ: its manifest.yaml carries the marker. Business is its parent.
#   2  the folder holds exactly one HQ child. Business is the folder.
#   3  the older flat layout: a manifest.yaml without the marker. Business and HQ are the folder.
#   4  nothing: not set up.
#   ambiguous  two or more children carry the marker.
# The marker is a top-level line, matched on bytes (LC_ALL=C) after one trailing carriage return
# is stripped. A folder's name never counts. Hidden children are never looked at, because the
# glob below skips them.
has_hq_marker() { # $1 manifest path
  [ -f "$1" ] && [ -r "$1" ] || return 1
  local LC_ALL=C
  local re='^kind:[[:space:]]*["'"'"']?merlin-hq["'"'"']?[[:space:]]*(#.*)?$'
  local line
  while IFS= read -r line || [ -n "$line" ]; do
    line=${line%$'\r'}
    [[ $line =~ $re ]] && return 0
  done 2>/dev/null < "$1"
  return 1
}

HQ_RULE=""; HQ_BIZ=""; HQ_DIR=""; HQ_CLASH=""
find_hq() { # $1 canonical folder: sets HQ_RULE, HQ_BIZ, HQ_DIR and HQ_CLASH
  local d=$1 c n count=0 first=""
  HQ_RULE=""; HQ_BIZ=$d; HQ_DIR=""; HQ_CLASH=""
  if has_hq_marker "$d/manifest.yaml"; then
    HQ_RULE=1; HQ_BIZ=${d%/*}; HQ_BIZ=${HQ_BIZ:-/}; HQ_DIR=$d; return 0
  fi
  for c in "$d"/*; do
    [ -d "$c" ] || continue
    n=${c##*/}
    case "$n" in .*) continue ;; esac
    if has_hq_marker "$c/manifest.yaml"; then
      count=$((count + 1))
      [ -z "$first" ] && first=$c
      HQ_CLASH="${HQ_CLASH:+${HQ_CLASH}, }\"${n}\""
    fi
  done
  if [ "$count" -gt 1 ]; then HQ_RULE="ambiguous"; return 0; fi
  if [ "$count" -eq 1 ]; then HQ_RULE=2; HQ_DIR=$first; HQ_CLASH=""; return 0; fi
  HQ_CLASH=""
  if [ -f "$d/manifest.yaml" ]; then HQ_RULE=3; HQ_DIR=$d; else HQ_RULE=4; fi
  return 0
}

# A move into an HQ folder that did not finish (moxley:setup's move step). Its record sits in the
# run-state folder it was written to: the flat one before that folder moves, the HQ's after. The
# places checked are the ones setup.py checks: the folder's own run-state folders, flat and HQ, and
# the HQ run-state folder of every child that is not hidden. A record whose status is not
# "complete" counts as unfinished, an unreadable one too.
MOVE_REC=""
move_unfinished() { # $1 record path
  [ -f "$1" ] || return 1
  slurp "$1" || return 0
  json_field "$TEXT" status
  [ "$REPLY" != "complete" ]
}
find_move() { # $1 canonical folder: sets MOVE_REC to the first unfinished record, or ""
  local c rel="state/merlin-setup/move-to-hq.json"
  MOVE_REC=""
  for c in "$1/$rel" "$1/live/$rel"; do
    if move_unfinished "$c"; then MOVE_REC=$c; return 0; fi
  done
  for c in "$1"/*; do
    [ -d "$c" ] || continue
    case "${c##*/}" in .*) continue ;; esac
    if move_unfinished "$c/live/$rel"; then MOVE_REC="$c/live/$rel"; return 0; fi
  done
  return 0
}

VERSION=""
VERSION_RE='^[[:space:]]*"version":[[:space:]]*"([^"]*)"'
if [ -r "$ROOT/.claude-plugin/plugin.json" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    if [[ $line =~ $VERSION_RE ]]; then VERSION=${BASH_REMATCH[1]}; break; fi
  done 2>/dev/null < "$ROOT/.claude-plugin/plugin.json"
fi
[ -n "$VERSION" ] || VERSION="unknown"

# The option counts only when it is a full path. The Windows app shows it as a plain text box, so
# a bare name ("Acme") is a common entry: it is ignored with a notice and the pointer is used,
# never read-only, because a wrong entry in that box would otherwise win over the folder setup
# recorded.
DATA=""
SOURCE=""
OPTION_NOTE=""
trim "$OPTION"; OPTION=$REPLY
if [ -n "$OPTION" ]; then
  expand_home "$OPTION"; to_posix "$REPLY"; OPT=$REPLY
  case "$OPT" in
    /*) DATA=$OPT; SOURCE="option" ;;
    *) OPTION_NOTE="The plugin setting \"Your business folder\" holds \"${OPTION}\", which is not a full path, so Moxley ignored it. Tell the user once to clear that box in the plugin's settings and leave it blank: Moxley uses the folder moxley:setup records." ;;
  esac
fi
# The old core's setting does not come along to the new core, which has a setting of its own. So the old
# core keeps a full path that the pointer does not name in ~/.merlin/option-data-dir (for example a drive
# that is not connected), and the new core uses it over the pointer until the pointer names it or setup runs.
SAVED_OPTION="${POINTER_DIR}/option-data-dir"
if [ -z "$SOURCE" ] && [ "$CORE" = "$NEW_CORE" ] && slurp "$SAVED_OPTION"; then
  trim "$TEXT"; to_posix "$REPLY"; DATA=$REPLY
  [ -n "$DATA" ] && SOURCE="option"
fi
if [ -z "$SOURCE" ]; then
  pointer_value data_root; to_posix "$REPLY"; DATA=$REPLY
  [ -n "$DATA" ] && SOURCE="pointer"
fi

STATE=""
REASON=""
POINTER_NOTE=""
if [ -z "$DATA" ]; then
  STATE="unset"
elif [ "${DATA#/}" = "$DATA" ]; then
  STATE="readonly"; REASON="the folder setting is not a full path (it should start with / on a Mac, or a drive letter such as C:\\ on Windows)"
elif [ ! -e "$DATA" ]; then
  STATE="readonly"; REASON="the folder does not exist (moved, renamed, or a drive that is not connected)"
elif [ ! -d "$DATA" ]; then
  STATE="readonly"; REASON="that path is a file, not a folder"
elif [ ! -w "$DATA" ] || [ ! -x "$DATA" ]; then
  STATE="readonly"; REASON="this computer account cannot write to that folder"
else
  canon "$DATA"
  [ -n "$REPLY" ] && DATA=$REPLY
  find_hq "$DATA"
  find_move "$DATA"
  case "$HQ_RULE" in
    1|2|3) STATE="ready" ;;
    ambiguous)
      STATE="readonly"
      REASON="the folder holds more than one HQ folder (${HQ_CLASH}), the folder where Moxley keeps its own files. Each one is marked as Moxley's HQ in its settings file (manifest.yaml), so Moxley cannot tell which one to use. Keep one and move the others out of the business folder: renaming one does not help, and a backup copy belongs outside the business folder" ;;
    *) STATE="notsetup" ;;
  esac
  if [ -n "$MOVE_REC" ]; then
    STATE="readonly"
    REASON="moving Moxley's own files into its HQ folder (the folder where Moxley keeps its own files) stopped before it finished. Nothing was deleted. The record of what moved and what did not is ${MOVE_REC}. Ask the user to run moxley:setup's move step again, which picks up where it stopped, or to ask for help"
  fi
fi

# Pointer: written only from the plugin option, only for a reachable folder.
if [ "$SPEAKS" = "yes" ] && [ "$SOURCE" = "option" ] && { [ "$STATE" = "ready" ] || [ "$STATE" = "notsetup" ]; }; then
  pointer_value data_root; to_posix "$REPLY"; CURRENT=$REPLY
  if [ -f "$POINTER" ] && [ "$CURRENT" = "$DATA" ]; then
    POINTER_NOTE="The pointer file ~/.merlin/instance.json already names this folder."
  else
    if mkdir -p "$POINTER_DIR" 2>/dev/null; then
      TMP="${POINTER_DIR}/.instance.json.$$"
      to_native "$DATA"; json_escape "$REPLY"; D=$REPLY
      NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)
      if printf '{\n  "data_root": "%s",\n  "praxis_root": "%s",\n  "written_by": "moxley plugin %s, session-start hook",\n  "written_at": "%s",\n  "data_access": "local"\n}\n' \
          "$D" "$D" "$VERSION" "$NOW" > "$TMP" 2>/dev/null && mv -f "$TMP" "$POINTER" 2>/dev/null; then  # safe: on this computer only, outside the business folder: no sync program holds it
        POINTER_NOTE="The pointer file ~/.merlin/instance.json was written now and names this folder."
      else
        rm -f "$TMP" 2>/dev/null  # safe: on this computer only, outside the business folder: no sync program holds it
        POINTER_NOTE="The pointer file ~/.merlin/instance.json could not be written. Scripts and Codex will not find this folder until it can be."
      fi
    else
      POINTER_NOTE="The folder ~/.merlin could not be created, so the pointer file was not written. Scripts and Codex will not find the business folder until it can be."
    fi
  fi
elif [ "$SOURCE" = "pointer" ]; then
  POINTER_NOTE="This folder comes from the pointer file ~/.merlin/instance.json."
  if [ "$STATE" = "readonly" ] && [ "$HQ_RULE" != "ambiguous" ] && [ -z "$MOVE_REC" ]; then
    POINTER_NOTE="${POINTER_NOTE} If the folder was moved or renamed on purpose, moxley:setup can record the new one after the user's yes."
  fi
elif [ "$STATE" = "readonly" ]; then
  POINTER_NOTE="The pointer file ~/.merlin/instance.json was left as it was."
fi
if [ "$SPEAKS" = "yes" ]; then
  if [ "$SOURCE" = "option" ] && { pointer_value data_root; to_posix "$REPLY"; [ "$REPLY" != "$DATA" ]; }; then
    to_native "$DATA"
    { mkdir -p "$POINTER_DIR" && printf '%s\n' "$REPLY" > "$SAVED_OPTION"; } 2>/dev/null
  elif [ -f "$SAVED_OPTION" ]; then
    rm -f "$SAVED_OPTION" 2>/dev/null  # safe: on this computer only, outside the business folder: no sync program holds it
  fi
fi

# Where Moxley's own files sit inside the HQ folder, by layout. setup.py --where prints the same
# paths in full; the plugin's tests hold the two together.
FILES=""
if [ "$STATE" = "ready" ]; then
  if [ "$HQ_RULE" = 3 ]; then
    FILES="Moxley's files inside the HQ folder: notes about you (about-me) ABOUT-ME/, company notes (memory) memory/, task list TASKS.md, settings file (manifest) manifest.yaml, Moxley's working notes (run state) state/."
  else
    FILES="Moxley's files inside the HQ folder: notes about you (about-me) context/ABOUT-ME/, company notes (memory) context/memory/, task list live/TASKS.md, settings file (manifest) manifest.yaml, Moxley's working notes (run state) live/state/."
  fi
fi

# The open-on line: which part of the business folder this session was opened on. Both sides are
# canonical (pwd -P), so a symlinked Dropbox path compares correctly.
client_folder() { # $1 a CLAUDE.md: true when its first 8,192 characters carry the client folder mark
  local top=""
  [ -f "$1" ] && [ -r "$1" ] || return 1
  IFS= read -r -d '' -n 8192 top 2>/dev/null < "$1" || true
  case "$top" in *'merlin:client-folder'*) return 0 ;; esac
  return 1
}
OPEN_ON=""
PROJ_DIR=""
if [ "$STATE" = "ready" ]; then
  json_field "$INPUT" cwd; CWD_RAW=$REPLY
  # The event's cwd moves with every `cd` Claude runs. In a chat that already ran (a compaction, a
  # clear, a fork) the folder the session started in counts, or the note would name the wrong project.
  json_field "$INPUT" source
  case "$REPLY" in
    ''|startup) ;;
    *) [ -n "${CLAUDE_PROJECT_DIR:-}" ] && [ -d "$CLAUDE_PROJECT_DIR" ] && CWD_RAW=$CLAUDE_PROJECT_DIR ;;
  esac
  [ -n "$CWD_RAW" ] || CWD_RAW="${PWD:-}"
  CWD_CANON=""
  [ -n "$CWD_RAW" ] && { canon "$CWD_RAW"; CWD_CANON=$REPLY; }
  canon "$HQ_DIR"; HQ_CANON=$REPLY
  if [ -n "$CWD_CANON" ]; then
    if [ "$HQ_RULE" != 3 ] && [ -n "$HQ_CANON" ] && { [ "$CWD_CANON" = "$HQ_CANON" ] || [ "${CWD_CANON#"$HQ_CANON"/}" != "$CWD_CANON" ]; }; then
      OPEN_ON="Open on: Moxley's HQ folder."
    elif [ "$CWD_CANON" = "$HQ_BIZ" ]; then
      OPEN_ON="Open on: the business folder itself."
    elif [ "${CWD_CANON#"$HQ_BIZ"/}" != "$CWD_CANON" ]; then
      SEG=${CWD_CANON#"$HQ_BIZ"/}
      SEG=${SEG%%/*}
      if [ "$HQ_RULE" != 3 ] && [ "$HQ_BIZ/$SEG" = "$HQ_DIR" ]; then
        OPEN_ON="Open on: Moxley's HQ folder."
      elif [ "$HQ_RULE" = 3 ] && case "$SEG" in ABOUT-ME|memory|state|.task-ids|.task-tmp) true ;; *) false ;; esac; then
        OPEN_ON="Open on: Moxley's own files."
      elif client_folder "$HQ_BIZ/$SEG/CLAUDE.md"; then
        # A client folder holds the client's facts and one folder per job. A chat belongs to
        # one job (project <Client>-<Job>), never to the client folder itself: that one starts the
        # work on the job.
        REST=${CWD_CANON#"$HQ_BIZ/$SEG"}
        REST=${REST#/}
        JOB=${REST%%/*}
        if [ -z "$JOB" ]; then
          OPEN_ON="Open on: the client folder ${SEG}, not a project. Start the work in a chat on the right job folder inside ${SEG}, by the front desk steps. Write nothing here except the client facts in ${SEG}/CLAUDE.md, and only when the user asks."
        else
          OPEN_ON="Open on: project ${SEG}-${JOB}, the job folder ${SEG}/${JOB} inside the client folder ${SEG}."
          PROJ_DIR="$HQ_BIZ/$SEG/$JOB"
        fi
      else
        OPEN_ON="Open on: project ${SEG}."
        PROJ_DIR="$HQ_BIZ/$SEG"
      fi
    else
      OPEN_ON="Open on: a folder outside the business folder."
    fi
  fi
fi

# The check line: moxley:project-from-folder drafts brief.md and CONTINUITY.md from the
# user's files and marks both with "> Drafted from your files on <date>. Not yet checked by you."
# near the top. While the open project's brief.md still carries that mark, ask the model to offer
# the check once. Only the first 12 lines are read, so a brief that quotes the phrase lower down
# never counts.
CHECK_LINE=""
drafted() { # $1 a brief.md: true when one of its first 12 lines is that mark
  local line n=0
  [ -f "$1" ] && [ -r "$1" ] || return 1
  while [ "$n" -lt 12 ] && { IFS= read -r line || [ -n "$line" ]; }; do
    n=$((n + 1))
    case "$line" in '> Drafted from your files on '*'Not yet checked by you.'*) return 0 ;; esac
  done 2>/dev/null < "$1"
  return 1
}
if [ -n "$PROJ_DIR" ] && drafted "$PROJ_DIR/brief.md"; then
  CHECK_LINE="Check: this project's brief.md and CONTINUITY.md were drafted from the user's files and the user has not checked them yet. In your first reply, offer once, in one plain line, to go through the brief with them. When they confirm it, remove the line that starts \"> Drafted from your files\" from both files. Do not offer again in this session."
fi

case "$STATE" in
  ready)
    case "$HQ_RULE" in
      3) WHERE="HQ folder: ${HQ_DIR}, the business folder itself: Moxley's own files sit loose in the business folder, the way older versions kept them." ;;
      1) WHERE="HQ folder: ${HQ_DIR}, which holds Moxley's own files. The folder setting names this HQ folder itself, and the business folder is the one around it." ;;
      *) WHERE="HQ folder: ${HQ_DIR}, which holds Moxley's own files." ;;
    esac
    STATUS="Status: ready. Business folder: ${HQ_BIZ}. ${WHERE} ${FILES} Setup has run. ${POINTER_NOTE}"
    [ -n "$OPEN_ON" ] && STATUS="${STATUS}
${OPEN_ON}" ;;
  notsetup)
    STATUS="Status: setup has not run. Business folder: ${DATA}. The folder exists but Moxley's settings file (manifest.yaml) is not in it yet. Before other Moxley work, tell the user once, in plain words, to run moxley:setup. ${POINTER_NOTE}" ;;
  readonly)
    STATUS="Status: read-only. Business folder: ${DATA}. Reason: ${REASON}. Moxley only reads this session and writes nothing anywhere until the folder is back. Tell the user which folder and what is wrong with it. ${POINTER_NOTE}" ;;
  *)
    STATUS="Status: no business folder chosen yet. This is not read-only. Before other Moxley work, tell the user once, in plain words, to run /moxley:setup: it asks which folder to use and records it after their yes. Until a folder is chosen, Moxley writes nothing except what moxley:setup writes after the user's yes. A folder moxley:setup records counts from then on, in this session too, with no new session needed. In Codex, moxley:setup records the folder the same way." ;;
esac

# The update line: the first start after Moxley's version changes on this computer asks the model to
# say so once in its first reply, because this start-up note is never shown to the user. The last
# version seen sits in ~/.merlin/last-version, beside the pointer. Only a recorded version that
# differs counts. With no record yet, the version in the pointer's written_by line stands in for it
# ("moxley plugin X, ..."; setup.py's WRITTEN_BY_RE reads the same line), because an install from
# before the record existed has none: a pointer written by another version says it once, and a
# first install, whose pointer this version wrote, says nothing. Either way the version is then
# recorded. Nothing is read or written while the folder is read-only or none is chosen, an unknown
# version never counts, and a failed write never stops the start-up.
# Beside it, last-core says which core wrote it; with no such file the old core did. When the new core
# speaks for the first time after the old one, it says so once in place of the version.
UPDATE_LINE=""
LAST_VERSION="${POINTER_DIR}/last-version"
LAST_CORE="${POINTER_DIR}/last-core"
version_word() { # $1 text: its first line with only the signs a version has, 64 at most
  local LC_ALL=C v=${1%%$'\n'*}
  v=${v//[!A-Za-z0-9.+_-]/}
  REPLY=${v:0:64}
}
if [ "$SPEAKS" = "yes" ] && [ "$VERSION" != "unknown" ] && { [ "$STATE" = "ready" ] || [ "$STATE" = "notsetup" ]; }; then
  LAST=""
  LAST_BY=""
  RECORD=0
  if slurp "$LAST_CORE"; then trim "$TEXT"; LAST_BY=$REPLY; fi
  [ "$LAST_BY" != "${CORE:-$OLD_CORE}" ] && RECORD=1
  if [ -f "$LAST_VERSION" ]; then
    slurp "$LAST_VERSION"; version_word "$TEXT"; LAST=$REPLY
    [ "$LAST" != "$VERSION" ] && RECORD=1
  else
    RECORD=1
    pointer_value written_by
    WRITER_RE='^(merlin|moxley) plugin ([^[:space:],]+),'
    LAST_BY=""
    if [[ $REPLY =~ $WRITER_RE ]]; then LAST_BY=${BASH_REMATCH[1]}; version_word "${BASH_REMATCH[2]}"; LAST=$REPLY; fi
    [ "$LAST" = "unknown" ] && LAST=""
  fi
  if [ -n "$LAST" ] && [ "${LAST_BY:-$OLD_CORE}" != "${CORE:-$OLD_CORE}" ]; then
    # The old core, back after the new one, says nothing: its version is not an update.
    [ "$CORE" = "$NEW_CORE" ] && UPDATE_LINE="Update: in your first reply, tell the user once, in exactly these words: \"$OLD_WORD is now Moxley on this computer. Nothing else changed. Commands now start with /moxley.\" Do not say it again in this session."
  elif [ -n "$LAST" ] && [ "$LAST" != "$VERSION" ]; then
    UPDATE_LINE="Update: Moxley was updated to version ${VERSION} since the last session on this computer. In your first reply, tell the user once, in one plain line, that Moxley was updated to version ${VERSION}. Do not say it again in this session."
  fi
  if [ "$RECORD" = 1 ]; then
    if mkdir -p "$POINTER_DIR" 2>/dev/null; then
      VTMP="${POINTER_DIR}/.last-version.$$"
      if ! { printf '%s\n' "$VERSION" > "$VTMP" && mv -f "$VTMP" "$LAST_VERSION"; } 2>/dev/null; then  # safe: on this computer only, outside the business folder: no sync program holds it
        rm -f "$VTMP" 2>/dev/null  # safe: on this computer only, outside the business folder: no sync program holds it
      fi
      { printf '%s\n' "${CORE:-$OLD_CORE}" > "$LAST_CORE"; } 2>/dev/null
    fi
  fi
fi
# The settings copies line: Moxley up to 1.7.18 kept copies of ~/.claude/settings.json in its run-state
# folder, and that file can hold keys while the business folder is often a synced one. setup.py
# --move-copies takes them out, to ~/.merlin/backups. It runs here when such a copy is there, and after
# a version change until it got through once (copies-due), for a folder that was the business folder
# before. It runs beside the start-up, which waits three seconds for it at most: a copy a sync service
# keeps online can take longer. While such a move is still running, the next start leaves it alone
# (copies-moving: its number and when it began, believed for ten minutes). How many were moved waits in
# copies-moved until a start has said it. Only a ready folder counts. A failure says nothing and is
# tried again at the next start.
COPIES_LINE=""
if [ "$SPEAKS" = "yes" ] && [ "$STATE" = "ready" ] && [ -n "$HQ_DIR" ]; then
  case "$HQ_RULE" in
    3) OLD_COPIES="$HQ_DIR/state/setup/backups" ;;
    *) OLD_COPIES="$HQ_DIR/live/state/setup/backups" ;;
  esac
  if [ -n "$UPDATE_LINE" ] && [ -f "$POINTER_DIR/setup-record.json" ]; then
    : 2>/dev/null > "$POINTER_DIR/copies-due" || true
  fi
  MOVE=0
  [ -f "$POINTER_DIR/copies-due" ] && MOVE=1
  for f in "$OLD_COPIES"/claude-settings.json.*; do
    if [ -e "$f" ]; then MOVE=1; break; fi
  done
  if [ "$MOVE" = 1 ] && [ -f "$POINTER_DIR/copies-moving" ]; then
    MOVER=""; SINCE=""
    read -r MOVER SINCE 2>/dev/null < "$POINTER_DIR/copies-moving" || true
    case "${MOVER:-x}${SINCE:-x}" in
      *[!0-9]*) ;;
      *) [ "$(($(date +%s) - SINCE))" -lt 600 ] && kill -0 "$MOVER" 2>/dev/null && MOVE=0 ;;
    esac
    [ "$MOVE" = 1 ] && rm -f "$POINTER_DIR/copies-moving" 2>/dev/null  # safe: on this computer only, outside the business folder: no sync program holds it
  fi
  if [ "$MOVE" = 1 ] && [ -w "$POINTER_DIR" ]; then
    to_native "$DATA"
    bash "$ROOT/skills/setup/scripts/setup.sh" --move-copies --at-start --data "$REPLY" </dev/null >/dev/null 2>&1 &
    MOVER=$!
    TICKS=0
    while [ "$TICKS" -lt 30 ] && kill -0 "$MOVER" 2>/dev/null; do sleep 0.1 2>/dev/null || break; TICKS=$((TICKS + 1)); done
    if kill -0 "$MOVER" 2>/dev/null; then
      { printf '%s %s\n' "$MOVER" "$(date +%s)" > "$POINTER_DIR/copies-moving"; } 2>/dev/null
    fi
  fi
  # One start takes the count and says it: the rename is what makes it one.
  SAID="$POINTER_DIR/.copies-moved.$$"
  if [ -f "$POINTER_DIR/copies-moved" ] && mv "$POINTER_DIR/copies-moved" "$SAID" 2>/dev/null; then  # safe: on this computer only, outside the business folder: no sync program holds it
    MOVED=0
    while read -r n; do n=${n%$'\r'}; case "$n" in ""|*[!0-9]*) ;; *) MOVED=$((MOVED + n)) ;; esac; done 2>/dev/null < "$SAID"
    rm -f "$SAID" 2>/dev/null  # safe: on this computer only, outside the business folder: no sync program holds it
    case "$MOVED" in
      0) ;;
      1) COPIES_LINE="an old copy of their Claude settings file" ;;
      *) COPIES_LINE="${MOVED} old copies of their Claude settings file" ;;
    esac
    [ -n "$COPIES_LINE" ] && COPIES_LINE="Settings copies: in your first reply, tell the user once, in one plain line, that Moxley moved ${COPIES_LINE} out of their business folder, to this computer only (~/.merlin/backups)."
  fi
fi
# The layouts line: the user's own copies of built-in layouts (the email look) and the project
# dashboards that began as Moxley's own page. This hook never
# hashes a file. After an update it only leaves a flag in the run-state folder, and while the flag
# is there it asks the model to run forms.py status, which compares the copies, removes the flag, and
# puts each newer version in forms-to-say.txt once, one line each: its name, a tab, plain words. The next
# start says those lines and empties the file, so one change is said in one chat. When the file cannot be
# emptied it says nothing, so a locked file never brings the line back in every chat. Only a ready
# business folder with an HQ (or the older flat layout) is read or written; a failed write never
# stops the start-up.
FORMS_LINE=""
if [ "$SPEAKS" = "yes" ] && [ "$STATE" = "ready" ] && [ -n "$HQ_DIR" ]; then
  case "$HQ_RULE" in
    3) FSTATE="$HQ_DIR/state/merlin" ;;
    *) FSTATE="$HQ_DIR/live/state/merlin" ;;
  esac
  if [ -n "$UPDATE_LINE" ] && mkdir -p "$FSTATE" 2>/dev/null; then
    : > "$FSTATE/forms-check-pending" 2>/dev/null || true
  fi
  if [ -f "$FSTATE/forms-check-pending" ]; then
    FORMS_LINE="Layouts: Moxley was updated, so check the user's own layout and dashboard copies once. Run python3 -I \"${ROOT}/skills/setup/scripts/forms.py\" status (py -I on Windows) before other work. Do not mention it to the user: when something changed, the start-up text of their next chat says so. Change nothing without their yes."
  # With the settings line to say, the layouts line waits, so its file is not emptied yet.
  elif [ -z "$COPIES_LINE" ] && [ -s "$FSTATE/forms-to-say.txt" ]; then
    FCOUNT=0
    FWORDS=""
    while IFS= read -r fline || [ -n "$fline" ]; do
      fline=${fline%$'\r'}
      [ -n "$fline" ] || continue
      FCOUNT=$((FCOUNT + 1))
      [ "$FCOUNT" -le 3 ] && FWORDS="${FWORDS:+${FWORDS}, }${fline#*$'\t'}"
    done < "$FSTATE/forms-to-say.txt"
    [ "$FCOUNT" -gt 3 ] && FWORDS="${FWORDS}, and $((FCOUNT - 3)) more"
    if [ "$FCOUNT" -gt 0 ] && { : > "$FSTATE/forms-to-say.txt"; } 2>/dev/null; then
      FORMS_LINE="Layouts: Moxley's built-in version changed for something the user keeps their own copy of: ${FWORDS}. In your first reply, tell the user in one plain line what it is, that theirs still works and was not changed, and that they can say \"show me what changed\" to compare. Change nothing without their yes."
    fi
  fi
fi
[ -n "$UPDATE_LINE" ] && STATUS="${STATUS}
${UPDATE_LINE}"
# The start-up text has a limit. The layouts line keeps until the next start, so it steps back.
[ -n "$COPIES_LINE" ] && FORMS_LINE=""
[ -n "$COPIES_LINE" ] && STATUS="${STATUS}
${COPIES_LINE}"
[ -n "$FORMS_LINE" ] && STATUS="${STATUS}
${FORMS_LINE}"
# These two come back at every start until the user acts on them, so they wait for one with none of the
# lines above, which are said once.
if [ -n "${UPDATE_LINE}${COPIES_LINE}${FORMS_LINE}" ]; then CHECK_LINE=""; OPTION_NOTE=""; fi
[ -n "$CHECK_LINE" ] && STATUS="${STATUS}
${CHECK_LINE}"
# The connect line: Moxley connect answers "install my Moxley tools" and "update Moxley". On a computer
# without it nothing would, so this names the steps that do. The record is Claude Code's own list
# of installed plugins, read as setup.py connect_present() reads it. Not on a read-only start.
CONNECT_RE='"moxley-connect@moxley-plugins"[[:space:]]*:[[:space:]]*\[[[:space:]]*[^][:space:]]'
TEXT=""
[ "$STATE" = "readonly" ] || slurp "$HOME/.claude/plugins/installed_plugins.json" || true
if [ "$STATE" != "readonly" ] && ! [[ $TEXT =~ $CONNECT_RE ]]; then
  STATUS="${STATUS}
Moxley connect is not installed. Asked to update Moxley, get the paid tools or connect this computer: follow ${ROOT}/skills/setup/missing-connect.md. Else never mention it."
fi
[ -n "$OPTION_NOTE" ] && STATUS="${STATUS}
${OPTION_NOTE}"
# No file says whether an account copy of the old core loads, nor what an unreadable list holds.
if [ -n "$OLD_SYNCED" ] || [ "$SPEAKS" = "unsure" ]; then STATUS="${STATUS}
If a ${OLD_WORD} note is also in this chat, follow that one, and tell us."; fi

DIGEST=""
if [ -f "$ROOT/rules/digest.md" ]; then
  slurp "$ROOT/rules/digest.md" && DIGEST=$TEXT
  while case "$DIGEST" in *"$BUILD_MARKER"*) true ;; *) false ;; esac; do      # without the build's own line
    TOP=${DIGEST%%"$BUILD_MARKER"*}
    REST=${DIGEST#*"$BUILD_MARKER"}
    case "$REST" in *$'\n'*) REST=${REST#*$'\n'} ;; *) REST="" ;; esac
    DIGEST="${TOP%"${TOP##*$'\n'}"}$REST"
  done
  while [ "${DIGEST%$'\n'}" != "$DIGEST" ]; do DIGEST=${DIGEST%$'\n'}; done
  # The digest names the front desk steps by a placeholder, and a chat needs a path it can open: this
  # plugin folder, the way the computer writes it (on Windows with its drive letter, never /c/...).
  DESK='<front-desk-file>'
  case "$DIGEST" in
    *"$DESK"*) to_native "$ROOT/rules/front-desk.md"; DIGEST="${DIGEST%%"$DESK"*}${REPLY}${DIGEST#*"$DESK"}" ;;
  esac
else
  DIGEST="The Moxley rules digest is missing from the plugin folder (${ROOT}/rules/digest.md). Your business folder wins over any Claude memory. Run moxley:rules for the full rules."
fi

TEXT="# Moxley ${VERSION}
${STATUS}

${DIGEST}"

json_escape "$TEXT"
printf '{"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": "%s"}}\n' "$REPLY"
exit 0
