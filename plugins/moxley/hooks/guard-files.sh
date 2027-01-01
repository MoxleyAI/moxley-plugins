#!/usr/bin/env bash
# Moxley PreToolUse hook (Claude Code): keeps Moxley's installed files from being changed.
#
# An update replaces Moxley's plugin folder, so a change made there is lost without a word. This hook
# runs before every file edit and every command. It lets almost all of them go at once: only a call
# whose text names a plugins folder is handed to guard_files.py, through home-start.sh, which finds a
# Python and prints a refusal or nothing. Any failure lets the call go through.
#
# It also keeps a front desk chat where it is. After a `cd` the app tells Claude that its primary working
# directory is now the other folder, and twice on 2027-01-01 a Chief of Staff chat then did a project's
# work itself. So in a chat opened on ChiefOfStaff or on the business folder, a command that would move the
# chat goes back with the way to run it. A `cd` in parentheses moves nothing and goes through.

EVENT=$(cat 2>/dev/null)

front_desk() { # true when this chat was opened on ChiefOfStaff or on the business folder
  local d=${CLAUDE_PROJECT_DIR:-} f
  d=${d//\\//}; d=${d%/}
  [ -n "$d" ] || return 1
  [ "${d##*/}" = "ChiefOfStaff" ] && return 0
  for f in "$d"/*-HQ/manifest.yaml; do [ -f "$f" ] && return 0; done
  return 1
}
moves() { # true when the command in EVENT changes the chat's folder: a cd at its start, or after another step
  local cmd start='"command"[[:space:]]*:[[:space:]]*"(.*)$'
  local to='([Cc][Dd]|[Pp][Uu][Ss][Hh][Dd]|[Cc][Hh][Dd][Ii][Rr]|[Ss][Ee][Tt]-[Ll][Oo][Cc][Aa][Tt][Ii][Oo][Nn])[[:space:]]'
  [[ $EVENT =~ $start ]] || return 1
  cmd=${BASH_REMATCH[1]}
  while [ "${cmd# }" != "$cmd" ]; do cmd=${cmd# }; done
  [[ $cmd =~ ^$to ]] && return 0
  case "$cmd" in '('*|*'<<'*) return 1 ;; esac
  [[ $cmd =~ ^[A-Za-z0-9_]+=[^\;\&]*(\;|\&\&|\\n)[[:space:]]*$to ]] && return 0
  [[ $cmd =~ (\&\&|\;)[[:space:]]*$to ]]
}
if front_desk && moves; then
  printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"This chat stays on the folder it was opened on, so a cd does not run here. Run the same command with full paths, or put it in parentheses: (cd \"folder\" && ls). This was only the look-up: the work itself still starts in a chat on its project, by the front desk steps."}}'
  exit 0
fi
case "$EVENT" in
  *[Pp]lugins*|*PLUGINS*) ;;
  *) exit 0 ;;
esac
HERE="${BASH_SOURCE[0]%/*}"
[ "$HERE" = "${BASH_SOURCE[0]}" ] && HERE="."
printf '%s' "$EVENT" | bash "$HERE/home-start.sh" guard_files.py 2>/dev/null
exit 0
