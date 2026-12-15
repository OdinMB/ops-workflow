---
id: ADR-0007
title: A plugin hook holds gh writes from an ops repo to a watched main session and a fresh approved payload
status: accepted
date: 2026-12-15
deciders: ["claude-code (AI)"]
context-repo: OdinMB/ops-workflow
themes: [ai-risk]
---

# ADR-0007 · A plugin hook holds gh writes from an ops repo to a watched main session and a fresh approved payload

## Context

ADR-0006 lets the owner's Approve on an outbox card run that item's exact content once, and lists
its residual risk: nothing but the skill's text stops a session from calling `gh` with other text,
and the rule that unattended runs and subagents act on nothing rests on the walk judging that it
runs in a watched session. The setup audit of 2026-12-15 (`~/.claude/DOCS/2026-12-15_claude-setup-audit.md`,
finding 7) proposed a plugin PreToolUse hook. Anthropic's guidance holds that a rule that must
always hold belongs in a hook or a deny rule, not in a skill's text.

`decide.mjs act` writes an approved item's payload to `<system temp>/ops-decide/<id>/`: for a GitHub
act `repo.txt`, `subject.txt` and `body.txt`, and for a curated-list pull request also `content.txt`
and `path.txt`. The walk deletes the folder once the act is recorded. The skill defines no age for a
payload. Claude Code's hook input carries `agent_id` only when the hook fires inside a subagent
(code.claude.com/docs/en/hooks, common input fields), and a hook inherits the session's environment,
so `CLAUDE_UNWATCHED` is visible to it.

## Decision

The plugin ships `hooks/hooks.json` with one PreToolUse command hook on Bash,
`node "${CLAUDE_PLUGIN_ROOT}/hooks/outbox-guard.mjs"`, filtered by `if: Bash(*gh*)` so most commands
never start it. The script finds every `gh` call in the command, nested ones in `sh -c`, `eval` and
`$( )` included, and acts only on the calls that write to GitHub: `gh issue create`,
`gh pr create` (and their `new` aliases, not `--web`), and `gh api` with a method other than GET,
with `-f`/`-F`/`--field`/`--raw-field` and no explicit GET, or with `--input`; a GraphQL call counts
only when it carries a mutation or an input file. It acts only in an ops repo, the nearest folder up
to the git root that holds `to-decide/`. There it blocks with exit 2 and a reason:

- when `CLAUDE_UNWATCHED` is set (to anything but `0`);
- when the hook input has an `agent_id`;
- when no payload folder written in the last 60 minutes matches the call: for a create, `--repo`
  must equal `repo.txt`, `--body-file` must be that folder's `body.txt`, `--body` must be absent, and
  `--title` must equal `subject.txt` or read it from that folder; for a `gh api` write, the endpoint
  must be `repos/<owner>/<name>/…` with the name of a payload's repository, so the user's fork of a
  curated list passes.

Where the command cannot be parsed, or the hook input cannot be read, it blocks only if the text
could hold a `gh` issue, pull-request or api call; everything else passes untouched. This
mechanises ADR-0006's accepted limits; ADR-0006's rule and its single home in `ops:decide` stand.

## Consequences

A subagent or an unattended run in an ops repo can no longer open an issue or pull request or write
through `gh api`, and a watched session can do so only with the title, body file and repository of a
payload `act` wrote within the hour, so the hash check of ADR-0006 now reaches the `gh` call itself
for issues and pull requests. The `gh api` check is weaker: it matches the repository's name, not
the content written, so a pull request's file change is held to the right repository but not to
`content.txt`. `gh repo fork`, browser form filling and other tools are not covered. The guard
starts only for commands containing `gh` and only where `to-decide/` exists, so other repositories
and other commands pay nothing beyond the filter, but in an ops repo every GitHub write through `gh`
outside the walk is refused, a GraphQL mutation and a watched session's own unrelated pull request
included. The payload is found in the hook's system temporary folder; a sandbox that gives the
Bash tool a different one would make every act refuse, and the walk's fallback to the act's link
applies. The 60-minute freshness window is this decision's choice, since the skill sets none.
Revisit if the walk gains a GitHub act the matching does not know, if a refusal blocks a legitimate
act, or if Claude Code changes the hook input's `agent_id`.

## Alternatives considered

- **Unwatched and subagent checks only** — simpler, but leaves the watched session's `gh` text
  unchecked, which is the residual ADR-0006 names first.
- **Run the hook on every Bash call, with no `if` filter** — one Node start per shell command in
  every session with the plugin enabled, for no gain in an ordinary command.
- **Apply the guard in every repository** — would block the owner's own pull requests in code
  repositories and any subagent's `gh` writes there, which are not the outbox's business.
- **Compare the `gh api` content with `content.txt`** — the contents API takes the file base64
  encoded in a field, often built by a command substitution the hook cannot evaluate; matching it
  reliably would need the walk to change its steps.
