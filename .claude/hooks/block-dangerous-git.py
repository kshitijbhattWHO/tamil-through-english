#!/usr/bin/env python3
"""Claude Code PreToolUse hook: stops the AI agent from running git commands that publish or destroy work.

The person can always run these themselves in a terminal (in Claude Code: type  ! git push ).

Patterns are those of `git-guardrails-claude-code` by Matt Pocock (MIT, https://github.com/mattpocock/skills,
commit e4d08bb). Local change: rewritten from bash + jq to Python's standard library, because this project
already needs Python and must work in a fresh clone with nothing else installed.

Test:  echo '{"tool_input":{"command":"git push origin main"}}' | python3 .claude/hooks/block-dangerous-git.py
       -> prints BLOCKED and exits with code 2.
"""
import json, re, sys

DANGEROUS_PATTERNS = [
    r'git push',
    r'git reset --hard',
    r'git clean -fd',
    r'git clean -f',
    r'git branch -D',
    r'git checkout \.',
    r'git restore \.',
    r'push --force',
    r'reset --hard',
]

try:
    command = str((json.load(sys.stdin).get('tool_input') or {}).get('command') or '')
except (ValueError, AttributeError):
    sys.exit(0)

for pattern in DANGEROUS_PATTERNS:
    if re.search(pattern, command):
        print(f"BLOCKED: this command matches the guarded pattern '{pattern}'. The project does not let the AI agent "
              f"do this. Ask the person to run it themselves (in Claude Code: ! followed by the command).", file=sys.stderr)
        sys.exit(2)
sys.exit(0)
