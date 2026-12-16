---
id: ADR-0008
title: The approved-payload contract lives in one module that decide.mjs and the outbox guard both import
status: accepted
date: 2026-12-16
deciders: ["claude-code (AI)", "Odin Mühlenbein"]
context-repo: OdinMB/ops-workflow
themes: [ai-risk]
---

# ADR-0008 · The approved-payload contract lives in one module that decide.mjs and the outbox guard both import

## Context

`decide.mjs act` writes an approved item's payload, and the outbox guard (ADR-0007) lets a `gh`
write through only for a payload that matches it. Each side kept its own copy of the contract: the
guard had its own default payload folder (`<system temp>/ops-decide`), its own list of the acts the
walk runs through `gh`, its own map from `gh issue`/`gh pr` to an act, the literal file names and
the 60-minute window, while `acts.mjs` says the other modules read its table instead of keeping
lists of their own. Both test suites injected their own payload folder and the guard's tests built
payloads by hand, so a changed default folder or a new one-tap act passed both suites and would
first show as a refused act in a live walk. A find-all sweep on 2026-12-16 confirmed this; ADR-0007
names "a GitHub act the matching does not know" as a reason to revisit it.

The plugin ships as one folder, so the hook can reach the skill's files by a relative path, and
both sides are zero-dependency Node.

## Decision

`skills/decide/scripts/lib/payload.mjs` holds the contract: the default payload folder, the
freshness window, the payload's file names, the acts the walk runs through `gh` (the one-tap lane
of `acts.mjs`), which act each `gh <group> create` needs, and which acts also let `gh api` writes
through. The latter two come from two fields each one-tap act carries in `ACT_TABLE`, `ghCreate`
and `ghApi`. `decide.mjs`, `lib/act.mjs` and `hooks/outbox-guard.mjs` import it; the guard keeps no
constant of its own for any of these. A test in `decide.test.mjs` runs a real `act` and passes the
walk's `gh` calls, as `walk.md` writes them, through the guard, once with neither side told where
payloads go; another holds `walk.md`'s stated window to the constant. The small helper that tells a
script it was invoked directly (`lib/entry.mjs`) is shared the same way.

This does not change what the guard accepts or refuses.

## Consequences

A new one-tap act must declare how `gh` runs it, and a changed folder, file name or window changes
both sides at once; the end-to-end test catches drift that remains. The cost: the hook now depends
on files in the decide skill's folder, so moving or renaming `skills/decide/scripts/lib/` breaks
the guard, which then fails closed (`onFailure: block`) and refuses every matched `gh` call until
fixed, in every repository with the plugin enabled, not only ops repos (the hook matches any Bash
command containing `gh`); the guard's own test file and the end-to-end test both fail first. The end-to-end test that
uses the default folder writes one payload folder under the real system temporary folder and
removes it. Revisit if the plugin is ever split so that the hook ships without the skill.

## Alternatives considered

- **Keep both copies and add only the end-to-end test** — smallest change; drift is caught but not
  prevented, and the guard still keeps lists `acts.mjs` says no module keeps.
- **Let `decide.mjs` run the approved GitHub act itself** — closes the guard's unchecked `gh api`
  content, but reopens ADR-0006 and ADR-0007, needs a stand-in for `gh` in tests, and is much
  larger work.
- **Put the contract under `hooks/`** — the writer would then import from the hook's folder; the
  act table it derives from already lives in the skill.
