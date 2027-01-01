#!/usr/bin/env bash
# Moxley PreToolUse hook (Claude Code): the app shows a card before an email goes out.
#
# Moxley's rules ask for the user's yes to every email. On 2027-01-01 a chat took the request itself as that
# yes and sent one, with the app on Auto, where nothing else asks. So the last step is not left to a rule:
# this answers "ask" before every tool that sends, answers or forwards an email, and the app waits for a click,
# also on Auto. hooks.json names the tools. Making a draft is not one of them.
#
# A scheduled or headless run has nobody to click and would stand still, so it is left alone: there the rules
# decide, and they allow only what the user approved for that routine. Bash builtins only, and it never fails.

[ "${CLAUDE_CODE_HOST_SCHEDULED_RUN:-}" = "1" ] && exit 0
[ "${CLAUDE_CODE_SESSION_ATTENDED:-}" = "0" ] && exit 0
printf '%s\n' '{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"ask","permissionDecisionReason":"Moxley stops here before every email. Check who gets it and what it says. Allow sends it now. Deny sends nothing."}}'
exit 0
