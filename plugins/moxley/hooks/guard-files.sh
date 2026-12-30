#!/usr/bin/env bash
# Moxley PreToolUse hook (Claude Code): keeps Moxley's installed files from being changed.
#
# An update replaces Moxley's plugin folder, so a change made there is lost without a word. This hook
# runs before every file edit and every command. It lets almost all of them go at once: only a call
# whose text names a plugins folder is handed to guard_files.py, through home-start.sh, which finds a
# Python and prints a refusal or nothing. Any failure lets the call go through.

EVENT=$(cat 2>/dev/null)
case "$EVENT" in
  *[Pp]lugins*|*PLUGINS*) ;;
  *) exit 0 ;;
esac
HERE="${BASH_SOURCE[0]%/*}"
[ "$HERE" = "${BASH_SOURCE[0]}" ] && HERE="."
printf '%s' "$EVENT" | bash "$HERE/home-start.sh" guard_files.py 2>/dev/null
exit 0
